import { db } from "./db";
import { researchJobs, whiteLabelConfigs } from "@shared/schema";
import { eq, sql, and, or } from "drizzle-orm";
import { researchCompany, applyWhiteLabel, deleteWhiteLabelConfig } from "./whiteLabelWizard";

let isProcessing = false;
let pollTimer: ReturnType<typeof setInterval> | null = null;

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

  console.log(`[JobQueue] Processing job ${jobId}: "${companyName}" (attempt ${attempt}/${job.maxAttempts || 3})`);

  await db.update(researchJobs).set({
    status: "processing",
    attempt,
    startedAt: new Date(),
    errorMessage: null,
    updatedAt: new Date(),
  }).where(eq(researchJobs.id, jobId));

  try {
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
      status: "researched",
    }).returning();

    console.log(`[JobQueue] Config saved: ${config.id}. Applying...`);
    await updateJobProgress(jobId, "Applying data to dashboard...", 92);

    const result = await applyWhiteLabel(config.id);

    console.log(`[JobQueue] DONE for "${companyName}": ${JSON.stringify(result)}`);

    await db.update(researchJobs).set({
      status: "completed",
      progress: "Complete!",
      progressPercent: 100,
      configId: config.id,
      resultSummary: result.summary,
      completedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(researchJobs.id, jobId));

  } catch (err: any) {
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
}

export async function enqueueResearchJob(companyName: string): Promise<{ jobId: string; status: string }> {
  const trimmed = companyName.trim();

  const existingPending = await db.select({ id: researchJobs.id, status: researchJobs.status })
    .from(researchJobs)
    .where(and(
      sql`LOWER(${researchJobs.companyName}) = LOWER(${trimmed})`,
      or(eq(researchJobs.status, "pending"), eq(researchJobs.status, "processing"))
    ));

  if (existingPending.length > 0) {
    return { jobId: existingPending[0].id, status: existingPending[0].status!, alreadyInProgress: true };
  }

  const existingConfig = await db.select({ id: whiteLabelConfigs.id })
    .from(whiteLabelConfigs)
    .where(sql`LOWER(${whiteLabelConfigs.companyName}) = LOWER(${trimmed})`);

  if (existingConfig.length > 0) {
    const err: any = new Error(`Company "${trimmed}" already has a dashboard configuration. Delete it first to re-research.`);
    err.existingConfigId = existingConfig[0].id;
    err.existingName = trimmed;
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
    console.log("[JobQueue] Job processor stopped");
  }
}
