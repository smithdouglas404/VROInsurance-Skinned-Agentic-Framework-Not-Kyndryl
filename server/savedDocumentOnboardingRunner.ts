import { db } from "./db";
import { eq } from "drizzle-orm";
import { whiteLabelConfigs, uploadedDocumentFiles } from "@shared/schema";
import { mkdir, writeFile } from "node:fs/promises";
import { extractGroundedFacts, saveGroundedFacts, getGroundedFacts, overrideConfigWithGroundedFacts } from "./documentGrounding";
import { buildGroundedPlanningCompanyOkrs } from "./companyPlanningOkrs";

// Operator recovery path, not the public wizard job queue. Runs inside the
// existing server, with explicit tenant identity and paid-output checkpoints.
import { applyWhiteLabel, completeDocumentResearch } from "./whiteLabelWizard";
import { submitDocumentAnalysis, retryDocumentAnalysis, getDocumentAnalysisJob } from "./documentAnalysisJobs";
let state: {
  status: "idle" | "running" | "completed" | "failed";
  configId?: string; company?: string; stage?: string;
  startedAt?: string; finishedAt?: string; error?: string; summary?: string;
} = { status: "idle" };
export function getSavedDocumentOnboardingState() { return { ...state }; }

export async function runSavedDocumentOnboarding(configId: string, expectedCompany: string, repairPopulation = false, completeFieldsOnly = false) {
  if (state.status === "running") throw new Error("An onboarding run is already in progress");
  state = { status: "running", configId, company: expectedCompany, stage: "checking-saved-report", startedAt: new Date().toISOString() };
  const stage = (value: string) => {
    state.stage = value;
    console.log(`[SavedDocumentOnboarding] ${configId}: ${value}`);
  };
  try {
    const [config] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
    if (!config || config.companyName.trim().toLowerCase() !== expectedCompany.trim().toLowerCase()) {
      throw new Error("Company identity mismatch; refusing to onboard another tenant");
    }
    if (completeFieldsOnly) {
      if (!config.appliedAt) throw new Error("Field completion requires an already applied customer");
      stage("completing-saved-customer-fields");
      const { enrichWhiteLabelData } = await import("./whiteLabelEnrichment");
      const result = await enrichWhiteLabelData(configId, { skipAi: true });
      const { assertTenantOnboardingComplete } = await import("./onboardingCompleteness");
      const quality = await assertTenantOnboardingComplete(configId);
      state.summary = JSON.stringify({ enrichment: result.inserted, ...quality });
      stage(quality.fullOnboardingComplete ? "completed" : "activated-with-full-onboarding-gaps");
      state.status = "completed";
      return;
    }
    if (config.appliedAt && !repairPopulation) throw new Error("This customer is already applied; refusing to rebuild its data");
    const files = await db.select().from(uploadedDocumentFiles).where(eq(uploadedDocumentFiles.configId, configId));
    if (!files.length || files.some(f => !f.text.trim())) throw new Error("No readable saved report");
    // Local backup survives both a failed process and the legacy apply purge.
    await mkdir(".local/onboarding-backups", { recursive: true });
    await writeFile(`.local/onboarding-backups/${configId}.json`, JSON.stringify({ config, files }), { mode: 0o600 });
    const docs = files.map(f => ({ filename: f.filename, text: f.text }));
    let research = JSON.parse(config.aiResearchData || "{}");
    if (!research.divisions?.length || !research.projects?.length) {
      stage("analyzing-saved-report");
      // Use the durable queue even for explicit operator recovery; a separate
      // direct model call would bypass raw-response retention and job locks.
      let job = await submitDocumentAnalysis(configId);
      if (job.status === "failed") job = await retryDocumentAnalysis(configId);
      const deadline = Date.now() + 30 * 60 * 1000;
      while (job.status === "queued" || job.status === "running") {
        if (Date.now() >= deadline) throw new Error("Document analysis is still running. Reconnect to its saved job; no new analysis was started.");
        await new Promise(resolve => setTimeout(resolve, 1000));
        const latest = await getDocumentAnalysisJob(configId);
        if (!latest || latest.id !== job.id) throw new Error("Document analysis job changed; inspect the saved job before continuing.");
        job = latest;
      }
      if (job.status !== "completed") throw new Error(job.errorMessage || "Document analysis failed. Explicit retry is required.");
      const [analyzedConfig] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
      research = JSON.parse(analyzedConfig?.aiResearchData || "{}");
      if (!research.divisions?.length || !research.projects?.length) throw new Error("Report analysis returned no divisions or projects");
      research.companyName = config.companyName;
      await db.update(whiteLabelConfigs).set({
        aiResearchData: JSON.stringify(research),
        divisionsData: JSON.stringify(research.divisions), projectsData: JSON.stringify(research.projects),
        strategicPlan: JSON.stringify(research.strategicPlan || {}),
        sustainabilityData: JSON.stringify(research.sustainabilityData || {}),
        industry: research.industry || null, currency: research.currency || "USD",
        locale: research.locale || "en-US", ceo: research.ceo || null, cfo: research.cfo || null,
        headquarters: research.headquarters || null, revenue: research.revenue || null,
        employees: Number.isFinite(research.employees) ? research.employees : null,
        primaryColor: research.brandColors?.primary || null,
        secondaryColor: research.brandColors?.secondary || null,
        accentColor: research.brandColors?.accent || null,
        uploadedDocuments: JSON.stringify(files.map(f => f.filename)),
        status: "researched", updatedAt: new Date(),
      }).where(eq(whiteLabelConfigs.id, configId));
    }
    if (!(await getGroundedFacts(configId))) {
      stage("extracting-report-facts");
      const facts = await extractGroundedFacts(config.companyName, docs);
      await saveGroundedFacts(configId, facts);
    }
    await overrideConfigWithGroundedFacts(configId);
    const [current] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
    research = completeDocumentResearch(JSON.parse(current.aiResearchData || "{}"));
    const grounded = await getGroundedFacts(configId);
    if (!research.companyOkrs?.length && grounded?.strategicObjectives?.length) {
      research.companyOkrs = buildGroundedPlanningCompanyOkrs(
        grounded.strategicObjectives,
        research.fiscalYear || "",
      );
    }
    await db.update(whiteLabelConfigs).set({ aiResearchData: JSON.stringify(research), updatedAt: new Date() })
      .where(eq(whiteLabelConfigs.id, configId));
    stage("building-isolated-customer-dashboard");
    try {
      const result = await applyWhiteLabel(configId);
      if (!result.success) throw new Error(result.summary);
      state.summary = JSON.stringify({
        applySummary: result.summary,
        fullOnboardingComplete: result.fullOnboardingComplete,
        fullOnboardingFindings: result.fullOnboardingFindings,
      });
        if (!result.fullOnboardingComplete) stage("activated-with-full-onboarding-gaps");
    } finally {
      // Preserve this run's source documents even on failed apply. A separate
      // general source-retention change can remove this legacy recovery guard.
      await db.insert(uploadedDocumentFiles).values(files).onConflictDoNothing();
    }
    if (state.stage !== "activated-with-full-onboarding-gaps") stage("completed");
    state.status = "completed";
  } catch (error: any) {
    state.status = "failed";
    state.error = error.message;
    console.error(`[SavedDocumentOnboarding] ${configId}: ${error.message}`);
  } finally {
    state.finishedAt = new Date().toISOString();
  }
}
