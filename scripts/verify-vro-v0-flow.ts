import assert from "node:assert/strict";
import express from "express";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../server/db";
import { businessCases, businessCaseLifecycles, projects, whiteLabelConfigs } from "../shared/schema";
import { businessCaseIntakeSchema, newBusinessCaseLifecycle } from "../shared/businessCaseLifecycle";
import { registerProjectAppGenerationRoutes } from "../server/projectAppGenerationRoutes";

// Opt-in real-provider rehearsal. Never edits an owner's tenant or source records.
// The temporary company is never applied/activated and is removed in finally.
const configId = randomUUID(), caseId = randomUUID(), projectId = randomUUID();
const requestId = randomUUID(), actorId = "verification:project-app-generation";
const report: Record<string, unknown> = { provider: "v0", published: false, sourceData: "invented verification fixture" };
const intake = businessCaseIntakeSchema.parse({
  name: "Service efficiency calculator verification", problem: "Calculate service effort from an entered volume and handling time.",
  intendedOutcome: "A working local calculator with volume and minutes inputs, showing total hours.",
  sponsor: "Verification", businessOwner: "Verification", divisionId: "verification-segment",
  portfolioId: null, valueStreamId: null, scope: "One-page calculator only. Defaults: 100 requests and 10 minutes. No integrations.",
  alternatives: "", dependencies: "", risksAndMitigations: "", accountingType: "undecided", currency: "EUR",
  documents: [], criteria: [
    { id: "fit", name: "Fit", weight: 50, score: null, evidence: "" },
    { id: "quality", name: "Quality", weight: 50, score: null, evidence: "" },
  ],
  measures: [{ id: "hours", objective: "Understand service effort", keyResult: "Calculate total hours",
    kpi: "Service effort", category: "capacity", improvementDirection: "lower",
    baseline: 16.67, current: 16.67, target: 10, unit: "hours", period: "illustrative period",
    targetDate: "", owner: "Verification", cadence: "monthly", formula: "volume * minutes / 60" }],
  financials: null, skillBundle: [{ skillId: "opportunity-discovery", version: "1.0",
    trigger: "Verification", dependsOn: [], responsibility: "Verification" }],
  existingProjectId: null, existingBenefitId: null,
});
const state = newBusinessCaseLifecycle({ caseId, configId, actorId, intake, now: new Date().toISOString() });
state.stage = "converted";
state.projectId = projectId;
state.projectApproval = { status: "draft", divisionId: intake.divisionId, projectType: "use-case",
  bmadDraft: null, submittedAt: null, decisions: [] };
const app = express();
app.use(express.json());
registerProjectAppGenerationRoutes(app, {
  editor: (_req, _res, next) => next(),
  actor: async () => ({ configId, userId: actorId }),
  reader: async () => ({ configId, userId: actorId }),
});
const server = app.listen(0, "127.0.0.1");
try {
  await db.transaction(async tx => {
    await tx.insert(whiteLabelConfigs).values({ id: configId, companyName: `wl-int-v0-${configId}`, industry: "Verification" });
    await tx.insert(projects).values({ id: projectId, configId, name: intake.name, status: "draft", projectType: "use-case" });
    await tx.insert(businessCases).values({ id: caseId, configId, name: intake.name, source: "verification" });
    await tx.insert(businessCaseLifecycles).values({ configId, businessCaseId: caseId, state });
  });
  if (!server.listening) await new Promise(resolve => server.once("listening", resolve));
  const address = server.address() as { port: number };
  const endpoint = `http://127.0.0.1:${address.port}/api/business-case-lifecycle/${caseId}/application`;
  async function request(url: string, body?: unknown) {
    const response = await fetch(url, { method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60_000) });
    return { status: response.status, body: await response.json() };
  }
  const disclosure = await request(endpoint);
  assert.equal(disclosure.status, 200);
  assert.equal(disclosure.body.eligibility, null);
  assert.equal(disclosure.body.configured, true);
  const body = { requestId, expectedVersion: state.version, requirementsHash: disclosure.body.requirementsHash, sharingConfirmed: true };
  const [created, duplicate] = await Promise.all([request(endpoint, body), request(endpoint, body)]);
  assert.ok([200, 202].includes(created.status));
  assert.ok([200, 202].includes(duplicate.status));
  const accepted = (await request(endpoint)).body.runs;
  assert.equal(accepted.length, 1, "concurrent duplicate clicks must persist exactly one request");
  assert.equal(accepted[0].requirementsSnapshot, disclosure.body.brief);
  assert.equal(accepted[0].projectId, projectId);
  assert.equal(accepted[0].status, "generating", accepted[0].error || "Provider request not accepted");
  assert.ok(accepted[0].chatId && accepted[0].messageId);
  Object.assign(report, { requestId, chatId: accepted[0].chatId, messageId: accepted[0].messageId,
    disclosureConfirmed: true, persistentReceipt: true, duplicateRequestProtected: true });
  for (let attempt = 0; attempt < 60; attempt++) {
    const refreshed = await request(`${endpoint}/${requestId}/refresh`, {});
    assert.equal(refreshed.status, 200);
    const run = refreshed.body.run;
    console.log(JSON.stringify({ attempt: attempt + 1, status: run.status }));
    assert.notEqual(run.status, "failed", run.error || "Generation failed");
    if (run.status === "ready") {
      assert.ok(run.previewUrl?.startsWith("https://"));
      Object.assign(report, { status: "ready", previewUrl: run.previewUrl });
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 10_000));
  }
  assert.equal(report.status, "ready", "No completed preview received before the rehearsal deadline");
  const [unchanged] = await db.select().from(businessCaseLifecycles).where(and(
    eq(businessCaseLifecycles.configId, configId), eq(businessCaseLifecycles.businessCaseId, caseId)));
  assert.deepEqual(unchanged.state, state, "generation must not change approvals, source data, or the case");
  report.approvalsAndCaseUnchanged = true;
} finally {
  await new Promise<void>(resolve => server.close(() => resolve()));
  await db.transaction(async tx => {
    await tx.delete(businessCaseLifecycles).where(and(eq(businessCaseLifecycles.configId, configId), eq(businessCaseLifecycles.businessCaseId, caseId)));
    await tx.delete(businessCases).where(and(eq(businessCases.configId, configId), eq(businessCases.id, caseId)));
    await tx.delete(projects).where(and(eq(projects.configId, configId), eq(projects.id, projectId)));
    await tx.delete(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  });
  report.temporaryRecordsRemoved = true;
  await writeFile("/tmp/vro-v0-route-verification.json", JSON.stringify(report, null, 2));
  await pool.end();
  console.log(JSON.stringify(report));
}
