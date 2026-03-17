import { db } from "./db";
import { researchJobs, whiteLabelConfigs } from "@shared/schema";
import { eq, sql, and, or, lte } from "drizzle-orm";
import { researchCompany, applyWhiteLabel, deleteWhiteLabelConfig, validateResearchDataPreApply } from "./whiteLabelWizard";
import { QuotaExhaustedError, checkQuotaAvailability, resetQuotaFlag } from "./perplexityClient";

let isProcessing = false;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let quotaCheckTimer: ReturnType<typeof setInterval> | null = null;

const QUOTA_RETRY_INTERVAL_MS = 5 * 60 * 1000;
const QUOTA_CHECK_POLL_MS = 60 * 1000;
const MAX_QUOTA_CHECKS = 60;

function updateJobProgress(jobId: string, progress: string, progressPercent: number, findings?: string) {
  const updates: any = { progress, updatedAt: new Date() };
  if (progressPercent >= 0) updates.progressPercent = progressPercent;
  if (findings !== undefined) updates.findings = findings;
  return db.update(researchJobs)
    .set(updates)
    .where(eq(researchJobs.id, jobId));
}

async function processJob(job: typeof researchJobs.$inferSelect) {
  const jobId = job.id;
  const companyName = job.companyName;
  const attempt = (job.attempt || 0) + 1;
  const JOB_TIMEOUT_MS = 7 * 60 * 1000;

  console.log(`[JobQueue] Processing job ${jobId}: "${companyName}" (attempt ${attempt}/${job.maxAttempts || 3})`);

  await db.update(researchJobs).set({
    status: "processing",
    attempt,
    startedAt: new Date(),
    errorMessage: null,
    quotaRetryAt: null,
    quotaCheckCount: 0,
    updatedAt: new Date(),
  }).where(eq(researchJobs.id, jobId));

  const jobTimeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error(`Job timed out after ${JOB_TIMEOUT_MS / 1000}s`)), JOB_TIMEOUT_MS)
  );
  const doWork = (async () => {
    await updateJobProgress(jobId, "Checking for existing configs...", 5);

    const existingConfig = await db.select({ id: whiteLabelConfigs.id, companyName: whiteLabelConfigs.companyName })
      .from(whiteLabelConfigs)
      .where(sql`LOWER(${whiteLabelConfigs.companyName}) = LOWER(${companyName.trim()})`);
    if (existingConfig.length > 0) {
      const msg = `"${existingConfig[0].companyName}" already has a config (${existingConfig[0].id.slice(0,8)}). Skipping duplicate research.`;
      console.log(`[JobQueue] ${msg}`);
      await db.update(researchJobs).set({
        status: "completed",
        progress: msg,
        progressPercent: 100,
        configId: existingConfig[0].id,
        completedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(researchJobs.id, jobId));
      return;
    }

    await updateJobProgress(jobId, "Researching company data sources...", 10);

    const findingsList: Array<{ category: string; label: string; value: string; icon: string; timestamp: number }> = [];

    const research = await researchCompany(companyName, async (step: string, percent: number) => {
      await updateJobProgress(jobId, step, Math.min(percent, 85), JSON.stringify(findingsList));
    }, async (f: { category: string; label: string; value: string; icon: string }) => {
      findingsList.push({ ...f, timestamp: Date.now() });
      await updateJobProgress(jobId, `Found: ${f.label}`, -1, JSON.stringify(findingsList));
    });

    console.log(`[JobQueue] Research complete for "${companyName}". Divisions: ${(research.divisions || []).length}, Projects: ${(research.projects || []).length}`);

    await updateJobProgress(jobId, "Validating research data quality...", 86);
    const validation = validateResearchDataPreApply(research);
    console.log(`[JobQueue] Pre-apply validation: canApply=${validation.canApply}, score=${validation.score}%, criticalIssues=${validation.criticalIssues.length}`);

    await updateJobProgress(jobId, "Saving configuration...", 88);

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

    console.log(`[JobQueue] Config saved: ${config.id}. Status: ${validation.canApply ? "researched" : "needs-review"}`);

    let result: { success: boolean; summary: string };
    if (validation.canApply) {
      await updateJobProgress(jobId, "Applying data to dashboard...", 92);
      result = await applyWhiteLabel(config.id);
      console.log(`[JobQueue] DONE for "${companyName}": ${JSON.stringify(result)}`);
    } else {
      result = {
        success: false,
        summary: `Research saved but needs review: ${validation.criticalIssues.length} critical issue(s). ${validation.summary}`,
      };
      console.log(`[JobQueue] "${companyName}" saved but NOT applied — ${validation.criticalIssues.length} critical issues need review`);
      for (const issue of validation.criticalIssues) {
        console.log(`  → [CRITICAL] ${issue.field}: ${issue.reason} (current: "${issue.currentValue}")`);
      }
    }

    await db.update(researchJobs).set({
      status: "completed",
      progress: "Complete!",
      progressPercent: 100,
      configId: config.id,
      resultSummary: result.summary,
      completedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(researchJobs.id, jobId));

  })();

  try {
    await Promise.race([doWork, jobTimeout]);
  } catch (err: any) {
    if (err instanceof QuotaExhaustedError || err.name === "QuotaExhaustedError") {
      const retryAt = new Date(Date.now() + QUOTA_RETRY_INTERVAL_MS);
      console.log(`[JobQueue] ⏸ Job ${jobId} paused — Perplexity quota exhausted. Will retry at ${retryAt.toISOString()}`);
      await db.update(researchJobs).set({
        status: "quota-wait",
        progress: `API quota exhausted — waiting for reset. Auto-retry at ${retryAt.toLocaleTimeString()}.`,
        progressPercent: 0,
        errorMessage: "Perplexity API quota exhausted — auto-retry scheduled",
        quotaRetryAt: retryAt,
        quotaCheckCount: 0,
        updatedAt: new Date(),
      }).where(eq(researchJobs.id, jobId));
      ensureQuotaCheckRunning();
      return;
    }

    console.error(`[JobQueue] Job ${jobId} failed (attempt ${attempt}):`, err.message);
    const maxAttempts = job.maxAttempts || 3;
    const shouldRetry = attempt < maxAttempts;

    await db.update(researchJobs).set({
      status: shouldRetry ? "pending" : "failed",
      progress: shouldRetry ? `Retrying (attempt ${attempt + 1}/${maxAttempts})...` : "Failed after all retries",
      progressPercent: 0,
      errorMessage: err.message,
      updatedAt: new Date(),
    }).where(eq(researchJobs.id, jobId));

    if (shouldRetry) {
      console.log(`[JobQueue] Job ${jobId} will retry (attempt ${attempt + 1}/${maxAttempts})`);
    } else {
      console.error(`[JobQueue] Job ${jobId} permanently failed after ${maxAttempts} attempts`);
    }
  }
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

    if (readyJobs.length === 0) {
      const next = waitingJobs.reduce((min, j) => {
        const t = j.quotaRetryAt ? new Date(j.quotaRetryAt).getTime() : Infinity;
        return t < min ? t : min;
      }, Infinity);
      const secsLeft = Math.max(0, Math.ceil((next - Date.now()) / 1000));
      if (secsLeft > 0 && secsLeft % 30 === 0) {
        console.log(`[JobQueue] Quota wait: ${waitingJobs.length} job(s) waiting, next check in ${secsLeft}s`);
      }
      return;
    }

    console.log(`[JobQueue] Quota retry time reached for ${readyJobs.length} job(s) — checking API availability...`);
    const available = await checkQuotaAvailability();

    if (available) {
      console.log(`[JobQueue] ✅ Perplexity quota restored — resuming all ${waitingJobs.length} waiting job(s)`);
      resetQuotaFlag();
      for (const job of waitingJobs) {
        const existingConfig = await db.select({ id: whiteLabelConfigs.id })
          .from(whiteLabelConfigs)
          .where(sql`LOWER(${whiteLabelConfigs.companyName}) = LOWER(${job.companyName.trim()})`);
        if (existingConfig.length > 0) {
          console.log(`[JobQueue] Deleting stale config before re-research: ${existingConfig[0].id}`);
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
        console.log(`[JobQueue] ▶ Job ${job.id} ("${job.companyName}") re-queued for processing`);
      }
      stopQuotaCheck();
    } else {
      for (const job of readyJobs) {
        const checkCount = (job.quotaCheckCount || 0) + 1;
        if (checkCount >= MAX_QUOTA_CHECKS) {
          console.log(`[JobQueue] ❌ Job ${job.id} ("${job.companyName}") exceeded max quota checks (${MAX_QUOTA_CHECKS}). Marking failed.`);
          await db.update(researchJobs).set({
            status: "failed",
            progress: "Failed — API quota not restored after maximum wait time",
            errorMessage: "Perplexity API quota not restored after extended wait",
            quotaRetryAt: null,
            updatedAt: new Date(),
          }).where(eq(researchJobs.id, job.id));
        } else {
          const nextRetry = new Date(Date.now() + QUOTA_RETRY_INTERVAL_MS);
          await db.update(researchJobs).set({
            progress: `API quota still exhausted — check ${checkCount}/${MAX_QUOTA_CHECKS}. Next check at ${nextRetry.toLocaleTimeString()}.`,
            quotaRetryAt: nextRetry,
            quotaCheckCount: checkCount,
            updatedAt: new Date(),
          }).where(eq(researchJobs.id, job.id));
          console.log(`[JobQueue] ⏸ Quota still exhausted for "${job.companyName}". Check ${checkCount}/${MAX_QUOTA_CHECKS}. Next retry at ${nextRetry.toISOString()}`);
        }
      }
    }
  } catch (err: any) {
    console.error("[JobQueue] Quota check error:", err.message);
  }
}

function ensureQuotaCheckRunning() {
  if (quotaCheckTimer) return;
  console.log(`[JobQueue] Starting quota availability monitor (checking every ${QUOTA_CHECK_POLL_MS / 1000}s)`);
  quotaCheckTimer = setInterval(checkQuotaAndResumeJobs, QUOTA_CHECK_POLL_MS);
}

function stopQuotaCheck() {
  if (quotaCheckTimer) {
    clearInterval(quotaCheckTimer);
    quotaCheckTimer = null;
    console.log("[JobQueue] Quota monitor stopped — no more waiting jobs");
  }
}

async function pollForJobs() {
  if (isProcessing) return;
  isProcessing = true;

  try {
    const pendingJobs = await db.select()
      .from(researchJobs)
      .where(eq(researchJobs.status, "pending"))
      .orderBy(researchJobs.createdAt)
      .limit(1);

    if (pendingJobs.length > 0) {
      await processJob(pendingJobs[0]);
    }
  } catch (err: any) {
    console.error("[JobQueue] Poll error:", err.message);
  } finally {
    isProcessing = false;
  }
}

async function recoverStalledJobs() {
  const stalled = await db.update(researchJobs)
    .set({
      status: "pending",
      progress: "Recovering from interruption...",
      progressPercent: 0,
      updatedAt: new Date(),
    })
    .where(eq(researchJobs.status, "processing"))
    .returning();

  if (stalled.length > 0) {
    console.log(`[JobQueue] Recovered ${stalled.length} stalled job(s): ${stalled.map(j => j.companyName).join(", ")}`);
  }

  const quotaWaiting = await db.select()
    .from(researchJobs)
    .where(eq(researchJobs.status, "quota-wait"));

  if (quotaWaiting.length > 0) {
    console.log(`[JobQueue] Found ${quotaWaiting.length} job(s) waiting for quota: ${quotaWaiting.map(j => j.companyName).join(", ")}`);
    ensureQuotaCheckRunning();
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

  console.log(`[JobQueue] Enqueued job ${job.id} for "${trimmed}"`);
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
  console.log("[JobQueue] Starting research job processor (poll every 5s)");
  recoverStalledJobs().then(() => {
    pollForJobs();
    pollTimer = setInterval(pollForJobs, 5000);
  });
}

export function stopJobProcessor() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  stopQuotaCheck();
  console.log("[JobQueue] Job processor stopped");
}
