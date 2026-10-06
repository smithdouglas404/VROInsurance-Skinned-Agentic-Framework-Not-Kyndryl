import { Queue, Worker, Job, QueueEvents } from "bullmq";
import { getRedisConnection } from "./redis";
import { db } from "./db";
import { researchJobs, whiteLabelConfigs } from "@shared/schema";
import { eq, sql, and, or, desc } from "drizzle-orm";
import { researchCompany, applyWhiteLabel, deleteWhiteLabelConfig, validateResearchDataPreApply } from "./whiteLabelWizard";
import { researchCompanyNamesMatch } from "./researchCompanyIdentity";
import { QuotaExhaustedError, checkQuotaAvailability, resetQuotaFlag } from "./perplexityClient";

const QUEUE_NAME = "research-jobs";
const JOB_TIMEOUT_MS = 7 * 60 * 1000;
const QUOTA_CHECK_POLL_MS = 60 * 1000;
export const MAX_QUOTA_CHECKS = 60;

let researchQueue: Queue | null = null;
let researchWorker: Worker | null = null;
let queueEvents: QueueEvents | null = null;
let quotaCheckTimer: ReturnType<typeof setInterval> | null = null;

// Tracks an in-flight quota pause so we only log one "auto-paused" notification
// per pause cycle (and so we can compute pause duration when it resumes).
let pauseLogged = false;
let pauseStartedAt: number | null = null;

function formatPauseDuration(ms: number): string {
  if (ms <= 0) return "less than a second";
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))}s`;
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return `${minutes}m ${seconds.toString().padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins.toString().padStart(2, "0")}m`;
}

async function logQuotaPauseEvent(waitingJobsCount: number, startedAtOverride?: number): Promise<void> {
  if (pauseLogged) return;
  pauseLogged = true;
  pauseStartedAt = startedAtOverride ?? Date.now();
  try {
    const { storage } = await import("./storage");
    const { broadcastNotification } = await import("./websocket");
    const jobsLabel = waitingJobsCount === 1 ? "1 job is" : `${waitingJobsCount} jobs are`;
    const created = await storage.createNotification({
      type: "warning",
      title: "AI research auto-paused",
      message: `Perplexity API quota exhausted. ${jobsLabel} waiting; the system will auto-resume once quota is restored.`,
      severity: "warning",
      source: "research-quota",
      sourceId: `pause-${pauseStartedAt}`,
    });
    broadcastNotification({
      id: created.id,
      type: created.type,
      title: created.title,
      message: created.message,
      severity: created.severity ?? undefined,
      source: created.source ?? undefined,
      sourceId: created.sourceId ?? undefined,
      createdAt: created.createdAt ? created.createdAt.toISOString() : undefined,
    });
    console.log(`[Redis Queue] Logged quota pause notification (waiting=${waitingJobsCount})`);
  } catch (err: any) {
    pauseLogged = false;
    pauseStartedAt = null;
    console.error("[Redis Queue] Failed to log quota pause notification:", err?.message);
  }
}

async function logQuotaResumeEvent(resumedJobsCount: number): Promise<void> {
  if (!pauseLogged) return;
  const startedAt = pauseStartedAt;
  const durationMs = startedAt ? Date.now() - startedAt : 0;
  pauseLogged = false;
  pauseStartedAt = null;
  try {
    const { storage } = await import("./storage");
    const { broadcastNotification } = await import("./websocket");
    const jobsLabel = resumedJobsCount === 1 ? "1 job is" : `${resumedJobsCount} jobs are`;
    const durationLabel = startedAt ? ` after ${formatPauseDuration(durationMs)}` : "";
    const created = await storage.createNotification({
      type: "success",
      title: "AI research resumed",
      message: `Perplexity quota restored${durationLabel}. ${jobsLabel} running again.`,
      severity: "info",
      source: "research-quota",
      sourceId: startedAt ? `pause-${startedAt}` : undefined,
    });
    broadcastNotification({
      id: created.id,
      type: created.type,
      title: created.title,
      message: created.message,
      severity: created.severity ?? undefined,
      source: created.source ?? undefined,
      sourceId: created.sourceId ?? undefined,
      createdAt: created.createdAt ? created.createdAt.toISOString() : undefined,
    });
    console.log(`[Redis Queue] Logged quota resume notification (resumed=${resumedJobsCount}, duration=${formatPauseDuration(durationMs)})`);
  } catch (err: any) {
    console.error("[Redis Queue] Failed to log quota resume notification:", err?.message);
  }
}

function updateJobProgress(jobId: string, progress: string, progressPercent: number, findings?: string) {
  const updates: any = { progress, updatedAt: new Date() };
  if (progressPercent >= 0) updates.progressPercent = progressPercent;
  if (findings !== undefined) updates.findings = findings;
  return db.update(researchJobs)
    .set(updates)
    .where(eq(researchJobs.id, jobId));
}

async function processResearchJob(bullJob: Job<{ dbJobId: string; companyName: string }>) {
  const { dbJobId, companyName } = bullJob.data;
  const attemptsMade = bullJob.attemptsMade + 1;
  const maxAttempts = 3;

  console.log(`[Redis Queue] Processing "${companyName}" (attempt ${attemptsMade}/${maxAttempts}), Bull job ${bullJob.id}`);

  await db.update(researchJobs).set({
    status: "processing",
    attempt: attemptsMade,
    startedAt: new Date(),
    errorMessage: null,
    quotaRetryAt: null,
    quotaCheckCount: 0,
    updatedAt: new Date(),
  }).where(eq(researchJobs.id, dbJobId));

  const existingConfigs = await db.select({
    id: whiteLabelConfigs.id,
    companyName: whiteLabelConfigs.companyName,
    status: whiteLabelConfigs.status,
  }).from(whiteLabelConfigs);
  const exactMatch = existingConfigs.find(config =>
    config.companyName.trim().toLowerCase() === companyName.trim().toLowerCase()
  );
  const existingConfig = exactMatch ?? existingConfigs.find(config =>
    researchCompanyNamesMatch(config.companyName, companyName)
  );

  if (existingConfig) {
    let resultSummary = `"${existingConfig.companyName}" already has a config (${existingConfig.id.slice(0, 8)}). Skipping duplicate research.`;
    let progressMessage = resultSummary;

    if (["incomplete", "researched", "enriching"].includes(existingConfig.status || "")) {
      const savedConfigs = await db.select({ aiResearchData: whiteLabelConfigs.aiResearchData })
        .from(whiteLabelConfigs)
        .where(eq(whiteLabelConfigs.id, existingConfig.id))
        .limit(1);
      const savedResearch = savedConfigs[0]?.aiResearchData
        ? JSON.parse(savedConfigs[0].aiResearchData)
        : null;

      if (savedResearch) {
        const validation = validateResearchDataPreApply(savedResearch);
        if (validation.canApply) {
          await updateJobProgress(dbJobId, `Resuming apply for "${existingConfig.companyName}"...`, 92);
          const result = await applyWhiteLabel(existingConfig.id, { mode: "overlay", skipAi: true });
          resultSummary = result.summary;
          progressMessage = result.fullOnboardingComplete
            ? "Complete — full-onboarding checks passed."
            : `Applied; ${result.fullOnboardingFindings.length} full-onboarding gap(s) need review.`;
          console.log(`[Redis Queue] Resumed apply for "${existingConfig.companyName}" (${existingConfig.id})`);
        } else {
          resultSummary = `Existing configuration needs review: ${validation.summary}`;
          progressMessage = "Existing configuration needs review; skipping duplicate research.";
        }
      } else {
        resultSummary = `Existing configuration "${existingConfig.companyName}" has no saved research data and needs review.`;
        progressMessage = "Existing configuration needs review; skipping duplicate research.";
      }
    }

    console.log(`[Redis Queue] ${resultSummary}`);
    await db.update(researchJobs).set({
      status: "completed",
      progress: progressMessage,
      progressPercent: 100,
      configId: existingConfig.id,
      resultSummary,
      errorMessage: null,
      completedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(researchJobs.id, dbJobId));
    return;
  }

  await updateJobProgress(dbJobId, "Researching company data sources...", 10);

  const findingsList: Array<{ category: string; label: string; value: string; icon: string; timestamp: number }> = [];

  const research = await researchCompany(companyName, async (step: string, percent: number) => {
    await updateJobProgress(dbJobId, step, Math.min(percent, 85), JSON.stringify(findingsList));
    await bullJob.updateProgress(Math.min(percent, 85));
  }, async (f: { category: string; label: string; value: string; icon: string }) => {
    findingsList.push({ ...f, timestamp: Date.now() });
    await updateJobProgress(dbJobId, `Found: ${f.label}`, -1, JSON.stringify(findingsList));
  });

  console.log(`[Redis Queue] Research complete for "${companyName}". Divisions: ${(research.divisions || []).length}, Projects: ${(research.projects || []).length}`);

  await updateJobProgress(dbJobId, "Validating research data quality...", 86);
  const validation = validateResearchDataPreApply(research);
  console.log(`[Redis Queue] Pre-apply validation: canApply=${validation.canApply}, score=${validation.score}%, criticalIssues=${validation.criticalIssues.length}`);

  await updateJobProgress(dbJobId, "Saving configuration...", 88);

  const [config] = await db.insert(whiteLabelConfigs).values({
    companyName: research.companyName,
    industry: research.industry,
    ticker: research.ticker || null,
    primaryColor: research.brandColors?.primary || "#183A56",
    secondaryColor: research.brandColors?.secondary || "#2E7D32",
    accentColor: research.brandColors?.accent || "#C8102E",
    ceo: research.ceo,
    cfo: research.cfo,
    cro: research.cro || null,
    employees: research.employees,
    revenue: research.revenue,
    currency: research.currency || "USD",
    locale: research.locale || "en-US",
    headquarters: research.headquarters,
    fiscalYear: research.fiscalYear,
    aiResearchData: JSON.stringify(research),
    divisionsData: JSON.stringify(research.divisions),
    projectsData: JSON.stringify(research.projects),
    strategicPlan: JSON.stringify(research.strategicPlan),
    sustainabilityData: JSON.stringify(research.sustainabilityData),
    aiQuestions: JSON.stringify(research.questions),
    status: validation.canApply ? "researched" : "needs-review",
  }).returning();

  console.log(`[Redis Queue] Config saved: ${config.id}. Status: ${validation.canApply ? "researched" : "needs-review"}`);

  let result: {
    success: boolean;
    summary: string;
    fullOnboardingComplete?: boolean;
    fullOnboardingFindings?: string[];
  };
  if (validation.canApply) {
    await updateJobProgress(dbJobId, "Applying data to dashboard...", 92);
    result = await applyWhiteLabel(config.id);
    console.log(`[Redis Queue] DONE for "${companyName}": ${JSON.stringify(result)}`);
  } else {
    result = {
      success: false,
      summary: `Research saved but needs review: ${validation.criticalIssues.length} critical issue(s). ${validation.summary}`,
      fullOnboardingComplete: false,
      fullOnboardingFindings: validation.criticalIssues.map(issue =>
        `${issue.entity}.${issue.field}: ${issue.reason} (current: ${issue.currentValue})`
      ),
    };
    console.log(`[Redis Queue] "${companyName}" saved but NOT applied — ${validation.criticalIssues.length} critical issues need review`);
  }

  await db.update(researchJobs).set({
    status: "completed",
    progress: result.success
      ? result.fullOnboardingComplete
        ? "Complete — full-onboarding checks passed."
        : `Applied; ${(result.fullOnboardingFindings || []).length} full-onboarding gap(s) need review.`
      : "Research needs review; not applied.",
    progressPercent: 100,
    configId: config.id,
    resultSummary: result.summary,
    completedAt: new Date(),
    updatedAt: new Date(),
  }).where(eq(researchJobs.id, dbJobId));
}

async function checkQuotaAndResumeJobs() {
  try {
    const waitingJobs = await db.select()
      .from(researchJobs)
      .where(eq(researchJobs.status, "quota-wait"));

    if (waitingJobs.length === 0) {
      stopQuotaCheck();
      return;
    }

    const readyJobs = waitingJobs.filter(j => j.quotaRetryAt && new Date(j.quotaRetryAt) <= new Date());
    if (readyJobs.length === 0) return;

    console.log(`[Redis Queue] Quota retry time reached for ${readyJobs.length} job(s) — checking API availability...`);
    const available = await checkQuotaAvailability();

    if (available) {
      console.log(`[Redis Queue] Perplexity quota restored — resuming all ${waitingJobs.length} waiting job(s)`);
      resetQuotaFlag();
      await logQuotaResumeEvent(waitingJobs.length);
      for (const job of waitingJobs) {
        const existingConfig = await db.select({ id: whiteLabelConfigs.id })
          .from(whiteLabelConfigs)
          .where(sql`LOWER(${whiteLabelConfigs.companyName}) = LOWER(${job.companyName.trim()})`);
        if (existingConfig.length > 0) {
          console.log(`[Redis Queue] Deleting stale config before re-research: ${existingConfig[0].id}`);
          await deleteWhiteLabelConfig(existingConfig[0].id);
        }
        await db.update(researchJobs).set({
          status: "pending",
          progress: "API quota restored — resuming research...",
          progressPercent: 0,
          attempt: 0,
          errorMessage: null,
          quotaRetryAt: null,
          quotaCheckCount: 0,
          updatedAt: new Date(),
        }).where(eq(researchJobs.id, job.id));

        await addToRedisQueue(job.id, job.companyName);
        console.log(`[Redis Queue] Job ${job.id} ("${job.companyName}") re-queued via Redis`);
      }
      stopQuotaCheck();
    } else {
      for (const job of readyJobs) {
        const checkCount = (job.quotaCheckCount || 0) + 1;
        if (checkCount >= MAX_QUOTA_CHECKS) {
          console.log(`[Redis Queue] Job ${job.id} ("${job.companyName}") exceeded max quota checks (${MAX_QUOTA_CHECKS}). Marking failed.`);
          await db.update(researchJobs).set({
            status: "failed",
            progress: "Failed — API quota not restored after maximum wait time",
            errorMessage: "Perplexity API quota not restored after extended wait",
            quotaRetryAt: null,
            updatedAt: new Date(),
          }).where(eq(researchJobs.id, job.id));
        } else {
          const nextRetry = new Date(Date.now() + 5 * 60 * 1000);
          await db.update(researchJobs).set({
            progress: `API quota still exhausted — check ${checkCount}/${MAX_QUOTA_CHECKS}. Next check at ${nextRetry.toLocaleTimeString()}.`,
            quotaRetryAt: nextRetry,
            quotaCheckCount: checkCount,
            updatedAt: new Date(),
          }).where(eq(researchJobs.id, job.id));
        }
      }
    }
  } catch (err: any) {
    console.error("[Redis Queue] Quota check error:", err.message);
  }
}

function ensureQuotaCheckRunning() {
  if (quotaCheckTimer) return;
  console.log(`[Redis Queue] Starting quota availability monitor (every ${QUOTA_CHECK_POLL_MS / 1000}s)`);
  quotaCheckTimer = setInterval(checkQuotaAndResumeJobs, QUOTA_CHECK_POLL_MS);
}

function stopQuotaCheck() {
  if (quotaCheckTimer) {
    clearInterval(quotaCheckTimer);
    quotaCheckTimer = null;
    console.log("[Redis Queue] Quota monitor stopped");
  }
}

async function addToRedisQueue(dbJobId: string, companyName: string) {
  if (!researchQueue) throw new Error("Research queue not initialized");
  let attempts = 1;
  try {
    const { getAiCostSettings } = await import("./aiCostSettings");
    const s = await getAiCostSettings();
    attempts = s.researchJobMaxAttempts;
  } catch {}
  await researchQueue.add("research", { dbJobId, companyName }, {
    jobId: `research-${dbJobId}`,
    attempts,
    backoff: {
      type: "exponential",
      delay: 10000,
    },
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 50 },
  });
}

async function recoverStalledJobs() {
  const stalled = await db.select()
    .from(researchJobs)
    .where(eq(researchJobs.status, "processing"));

  if (stalled.length > 0) {
    console.log(`[Redis Queue] Recovering ${stalled.length} stalled job(s): ${stalled.map(j => j.companyName).join(", ")}`);
    for (const job of stalled) {
      await db.update(researchJobs).set({
        status: "pending",
        progress: "Recovering from interruption...",
        progressPercent: 0,
        updatedAt: new Date(),
      }).where(eq(researchJobs.id, job.id));
      await addToRedisQueue(job.id, job.companyName);
    }
  }

  const pending = await db.select()
    .from(researchJobs)
    .where(eq(researchJobs.status, "pending"));

  if (pending.length > 0) {
    console.log(`[Redis Queue] Re-queuing ${pending.length} pending job(s) to Redis: ${pending.map(j => j.companyName).join(", ")}`);
    for (const job of pending) {
      await addToRedisQueue(job.id, job.companyName);
    }
  }

  const quotaWaiting = await db.select()
    .from(researchJobs)
    .where(eq(researchJobs.status, "quota-wait"));

  if (quotaWaiting.length > 0) {
    console.log(`[Redis Queue] Found ${quotaWaiting.length} job(s) waiting for quota: ${quotaWaiting.map(j => j.companyName).join(", ")}`);
    // Server restarted while a pause was in progress. Reconstruct the active
    // pause from persisted state instead of blindly suppressing pause logging,
    // so we still record a pause event if the previous process died before it
    // managed to log one (or if quota-wait jobs predate this feature).
    await reconstructActivePauseFromDb(quotaWaiting);
    ensureQuotaCheckRunning();
  }
}

async function reconstructActivePauseFromDb(quotaWaiting: Array<{ updatedAt: Date | null }>): Promise<void> {
  try {
    const { notifications } = await import("@shared/schema");

    const recentPause = await db.select({
      createdAt: notifications.createdAt,
    })
      .from(notifications)
      .where(and(
        eq(notifications.source, "research-quota"),
        eq(notifications.title, "AI research auto-paused"),
      ))
      .orderBy(desc(notifications.createdAt))
      .limit(1);

    const earliestQuotaWait = quotaWaiting
      .map(j => (j.updatedAt ? new Date(j.updatedAt).getTime() : null))
      .filter((t): t is number => typeof t === "number")
      .sort((a, b) => a - b)[0] ?? null;

    if (recentPause.length > 0 && recentPause[0].createdAt) {
      const noteCreatedAt = new Date(recentPause[0].createdAt).getTime();
      // Treat the latest pause notification as covering this in-flight pause
      // when it was created on or after the oldest quota-wait job. Otherwise
      // it belongs to a prior pause cycle and we need to log a fresh one.
      if (earliestQuotaWait === null || noteCreatedAt >= earliestQuotaWait - 1000) {
        pauseLogged = true;
        pauseStartedAt = noteCreatedAt;
        console.log(`[Redis Queue] Recovered active pause notification (started ${new Date(noteCreatedAt).toISOString()})`);
        return;
      }
    }

    // No covering pause notification exists — log one now using the oldest
    // quota-wait job's updatedAt as the inferred pause start time. This
    // guarantees every pause is recorded, even across crashes/deploys.
    pauseLogged = false;
    pauseStartedAt = null;
    await logQuotaPauseEvent(quotaWaiting.length, earliestQuotaWait ?? undefined);
  } catch (err: any) {
    console.error("[Redis Queue] Failed to reconstruct active pause state:", err?.message);
    pauseLogged = true;
    pauseStartedAt = null;
  }
}

export async function enqueueResearchJob(companyName: string): Promise<{ jobId: string; status: string; alreadyInProgress?: boolean }> {
  const trimmed = companyName.trim();
  const namePrefix = trimmed.substring(0, Math.min(trimmed.length, 15)).toLowerCase();

  const existingActive = await db.select({ id: researchJobs.id, status: researchJobs.status })
    .from(researchJobs)
    .where(and(
      sql`LOWER(${researchJobs.companyName}) LIKE ${namePrefix + '%'}`,
      or(
        eq(researchJobs.status, "pending"),
        eq(researchJobs.status, "processing"),
        eq(researchJobs.status, "quota-wait")
      )
    ));

  if (existingActive.length > 0) {
    return { jobId: existingActive[0].id, status: existingActive[0].status!, alreadyInProgress: true };
  }

  const existingConfig = await db.select({ id: whiteLabelConfigs.id, companyName: whiteLabelConfigs.companyName })
    .from(whiteLabelConfigs)
    .where(sql`LOWER(${whiteLabelConfigs.companyName}) LIKE ${namePrefix + '%'}`);

  if (existingConfig.length > 0) {
    const err: any = new Error(`Company "${existingConfig[0].companyName}" already has a dashboard configuration. Delete it first to re-research.`);
    err.existingConfigId = existingConfig[0].id;
    err.existingName = existingConfig[0].companyName;
    err.isDuplicate = true;
    throw err;
  }

  const [job] = await db.insert(researchJobs).values({
    companyName: trimmed,
    status: "pending",
    progress: "Queued — waiting to start...",
    progressPercent: 0,
    maxAttempts: 3,
  }).returning();

  await addToRedisQueue(job.id, trimmed);
  console.log(`[Redis Queue] Enqueued job ${job.id} for "${trimmed}" — added to Redis queue`);
  return { jobId: job.id, status: "pending" };
}

export async function getJobStatus(jobId: string) {
  const jobs = await db.select().from(researchJobs).where(eq(researchJobs.id, jobId));
  return jobs[0] || null;
}

export async function getAllJobs() {
  return db.select().from(researchJobs).orderBy(researchJobs.createdAt);
}

export function startJobProcessor() {
  const redis = getRedisConnection() as any;

  researchQueue = new Queue(QUEUE_NAME, { connection: redis });

  researchWorker = new Worker(QUEUE_NAME, async (job) => {
    try {
      await processResearchJob(job);
    } catch (err: any) {
      const { dbJobId, companyName } = job.data;

      if (err instanceof QuotaExhaustedError || err.name === "QuotaExhaustedError") {
        const retryAt = new Date(Date.now() + 5 * 60 * 1000);
        console.log(`[Redis Queue] Job ${dbJobId} paused — Perplexity quota exhausted. Will retry at ${retryAt.toISOString()}`);
        await db.update(researchJobs).set({
          status: "quota-wait",
          progress: `API quota exhausted — waiting for reset. Auto-retry at ${retryAt.toLocaleTimeString()}.`,
          progressPercent: 0,
          errorMessage: "Perplexity API quota exhausted — auto-retry scheduled",
          quotaRetryAt: retryAt,
          quotaCheckCount: 0,
          updatedAt: new Date(),
        }).where(eq(researchJobs.id, dbJobId));
        const waitingCount = await db.select({ id: researchJobs.id })
          .from(researchJobs)
          .where(eq(researchJobs.status, "quota-wait"));
        await logQuotaPauseEvent(waitingCount.length);
        ensureQuotaCheckRunning();
        return;
      }

      const attempt = job.attemptsMade + 1;
      const maxAttempts = 3;
      const shouldRetry = attempt < maxAttempts;

      console.error(`[Redis Queue] Job ${dbJobId} failed (attempt ${attempt}/${maxAttempts}):`, err.message);

      await db.update(researchJobs).set({
        status: shouldRetry ? "pending" : "failed",
        progress: shouldRetry ? `Retrying (attempt ${attempt + 1}/${maxAttempts})...` : "Failed after all retries",
        progressPercent: 0,
        errorMessage: err.message,
        updatedAt: new Date(),
      }).where(eq(researchJobs.id, dbJobId));

      if (shouldRetry) {
        throw err;
      }
    }
  }, {
    connection: redis,
    concurrency: 1,
    lockDuration: JOB_TIMEOUT_MS + 30000,
    stalledInterval: 60000,
    maxStalledCount: 2,
  });

  researchWorker.on("completed", (job) => {
    console.log(`[Redis Queue] Bull job ${job?.id} completed successfully`);
  });

  researchWorker.on("failed", (job, err) => {
    console.error(`[Redis Queue] Bull job ${job?.id} failed:`, err.message);
  });

  researchWorker.on("stalled", (jobId) => {
    console.warn(`[Redis Queue] Bull job ${jobId} stalled — worker will retry`);
  });

  researchWorker.on("error", (err) => {
    console.error("[Redis Queue] Worker error:", err.message);
  });

  console.log("[Redis Queue] BullMQ worker started — processing research jobs via Redis");

  recoverStalledJobs().catch(err => {
    console.error("[Redis Queue] Recovery error:", err.message);
  });
}

export function stopJobProcessor() {
  if (researchWorker) {
    researchWorker.close();
    researchWorker = null;
  }
  if (researchQueue) {
    researchQueue.close();
    researchQueue = null;
  }
  if (queueEvents) {
    queueEvents.close();
    queueEvents = null;
  }
  stopQuotaCheck();
  console.log("[Redis Queue] Job processor stopped");
}
