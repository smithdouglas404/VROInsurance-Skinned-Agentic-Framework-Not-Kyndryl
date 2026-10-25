import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../server/db";
import { businessCases, businessCaseLifecycles, whiteLabelConfigs } from "../shared/schema";
import { businessCaseIntakeSchema, newBusinessCaseLifecycle } from "../shared/businessCaseLifecycle";
import { ensureAsanaOpportunitySchema, existingAsanaOpportunityTx, saveAsanaOpportunityLinkTx,
  type AsanaIntakeSource } from "../server/asanaOpportunityIntake";

test("concurrent intake imports link one opportunity, preserve evidence, and stay tenant-scoped", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const configIds = [randomUUID(), randomUUID()];
  const taskGid = "89012345678901", actorId = "verification:asana-intake";
  const source: AsanaIntakeSource = {
    taskGid, name: "Verification opportunity", url: "https://app.asana.com/verification",
    modifiedAt: "2026-10-25", fingerprint: "a".repeat(64), fields: null, issues: [], isTemplate: false,
    sourceNotes: "Verification evidence, not an actual external submission.",
    createdBy: { gid: "89012345678902" },
    attachments: [{ gid: "89012345678903", name: "Evidence.xlsx", view_url: "https://app.asana.com/evidence" }],
    discussion: [{ gid: "89012345678904", type: "comment", text: "Please validate the baseline." }],
  };
  const intake = businessCaseIntakeSchema.parse({
    name: source.name, problem: "Assess a service handoff before requesting funding.",
    intendedOutcome: "", sponsor: "", businessOwner: "", divisionId: "verification",
    portfolioId: null, valueStreamId: null, scope: "", alternatives: "", dependencies: "",
    risksAndMitigations: "", accountingType: "undecided", currency: "EUR", documents: [],
    criteria: [
      { id: "fit", name: "Fit", weight: 50, score: null, evidence: "" },
      { id: "value", name: "Value", weight: 50, score: null, evidence: "" },
    ],
    measures: [{ id: "measure", objective: "", keyResult: "", kpi: "", category: "capacity",
      improvementDirection: "lower", baseline: 0, current: 0, target: 0, unit: "",
      period: "", targetDate: "", owner: "", cadence: "monthly", formula: "" }],
    financials: null, skillBundle: [{ skillId: "opportunity-discovery", version: "1.0",
      trigger: "Review", dependsOn: [], responsibility: "Opportunity planning" }],
    existingProjectId: null, existingBenefitId: null,
  });
  try {
    await ensureAsanaOpportunitySchema();
    for (const configId of configIds) await db.insert(whiteLabelConfigs).values({
      id: configId, companyName: `wl-int-asana-${configId}`, industry: "Verification",
    });
    async function importOnce(configId: string) {
      const who = { configId, userId: actorId };
      return db.transaction(async tx => {
        const existing = await existingAsanaOpportunityTx(tx, who, source);
        if (existing) return existing.businessCase.id;
        const caseId = randomUUID();
        await tx.insert(businessCases).values({ id: caseId, configId, name: intake.name, source: "verification" });
        const state = newBusinessCaseLifecycle({ caseId, configId, actorId, intake });
        await tx.insert(businessCaseLifecycles).values({ configId, businessCaseId: caseId, state });
        await saveAsanaOpportunityLinkTx(tx, who, source, state);
        return caseId;
      });
    }
    const ids = await Promise.all(Array.from({ length: 4 }, () => importOnce(configIds[0])));
    assert.equal(new Set(ids).size, 1);
    const otherTenantCase = await importOnce(configIds[1]);
    assert.notEqual(ids[0], otherTenantCase);
    const links = await db.execute(sql`SELECT business_case_id, source_snapshot, imported_by
      FROM allianz_asana_opportunity_links WHERE config_id = ${configIds[0]}`);
    assert.equal(links.rows.length, 1);
    assert.deepEqual(links.rows[0].source_snapshot, source);
    assert.equal(links.rows[0].imported_by, actorId);
    const [stateRow] = await db.select().from(businessCaseLifecycles).where(and(
      eq(businessCaseLifecycles.configId, configIds[0]), eq(businessCaseLifecycles.businessCaseId, ids[0])));
    const state = stateRow.state as ReturnType<typeof newBusinessCaseLifecycle>;
    assert.equal(state.stage, "draft");
    assert.equal(state.projectId, null);
    assert.deepEqual(state.decisions, []);
    assert.deepEqual(state.contributions, []);
  } finally {
    for (const configId of configIds) {
      await db.delete(businessCaseLifecycles).where(eq(businessCaseLifecycles.configId, configId));
      await db.delete(businessCases).where(eq(businessCases.configId, configId));
      await db.delete(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
    }
    await pool.end();
  }
});
