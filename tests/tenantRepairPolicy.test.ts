import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { fillMissingFields, criterionScore, resolveTenantProject, selectStablePrimaryTeam } from "../shared/tenantRepairPolicy";
import { completeProjectMetrics } from "../server/whiteLabelDensity";
import { buildPlanningProjectService } from "../server/allianzAiopsModel";
import { projectHealth } from "../shared/projectHealth";
import { withProjectHealth } from "../server/projectHealth";
import { db } from "../server/db";

test("repairs preserve zero, negative finances, authored names and measured values", () => {
  const stored = { name: "Owner's plan", npv: "-42", irr: "-8%", spent: 0, missing: "", unknown: null };
  assert.deepEqual(fillMissingFields(stored, { name: "New plan", npv: "42", irr: "8%", spent: 22, missing: "recorded", unknown: 0 }), { missing: "recorded", unknown: 0 });
});

test("generic generation preserves loss forecasts without fabricating realized returns", () => {
  const model = completeProjectMetrics({ id: "unrelated-tenant-project", status: "completed", expectedRoi: "-18%" });
  assert.equal(model.expectedRoi, -18);
  assert.equal(model.realizedRoi, 0);
});

test("modeled AIOps coverage is company-independent and disclosed as unobserved", () => {
  for (const configId of ["tenant-alpha", "tenant-beta"]) {
    const service = buildPlanningProjectService(configId, { id: `${configId}-project`, name: "Platform controls", status: "critical" });
    assert.equal(service.configId, configId);
    assert.equal(service.status, "down");
    assert.equal(service.slo.observed, false);
    assert.equal(service.slo.source, "simulated");
    assert.ok(!service.slug.includes("allianz"));
  }
});

test("explicit reference repair rejects foreign tenants and ambiguous names", () => {
  const rows = [
    { id: "a-1", configId: "a", name: "Own plan" },
    { id: "b-1", configId: "b", name: "Foreign plan" },
  ];
  assert.equal(resolveTenantProject("a", "b-1", "Foreign plan", rows), undefined);
  assert.equal(resolveTenantProject("a", "stale-id", "Own plan", rows)?.id, "a-1");
  assert.equal(resolveTenantProject("a", null, "Own plan", [...rows, { id: "a-2", configId: "a", name: "Own plan" }]), undefined);
});

test("stable team selection retains valid ownership and converges regardless of query order", () => {
  const rows = [{ id: "b", artId: "art" }, { id: "a", artId: "art" }, { id: "foreign", artId: "other" }];
  assert.equal(selectStablePrimaryTeam("art", rows, "b")?.id, "b");
  assert.equal(selectStablePrimaryTeam("art", rows)?.id, "a");
  assert.equal(selectStablePrimaryTeam("art", [...rows].reverse())?.id, "a");
});

test("go/no-go score follows stored evidence without inventing approvals", () => {
  assert.equal(criterionScore([{ status: "met" }, { status: "partial" }, { status: "not-met" }]), "1/3");
  for (const missing of [null, [], {}, [{ score: 99 }]]) assert.equal(criterionScore(missing), null);
});

test("the same linked health rule works independently of company names and IDs", async () => {
  for (const configId of ["unrelated-tenant-alpha", "unrelated-tenant-beta"]) {
    let queries = 0;
    const scopedParams: string[] = [];
    const samples = [
      [{ id: "service", configId, projectId: "project", status: "down" }],
      [],
      [],
    ];
    const mocked = mock.method(db, "select", () => ({
      from: () => ({ where: (condition: any) => {
        for (const chunk of condition.queryChunks) if (typeof chunk.value === "string") scopedParams.push(chunk.value);
        return Promise.resolve(samples[queries++]);
      } }),
    }));
    try {
      const rows = await withProjectHealth([{ id: "project", configId, status: "active" }], configId);
      assert.equal(rows[0].status, "critical");
      assert.equal(queries, 3);
      assert.deepEqual(scopedParams, [configId, configId, configId]);
    } finally { mocked.mock.restore(); }
  }
});

test("mixed tenants fail before any evidence is queried", async () => {
  await assert.rejects(withProjectHealth([{ id: "foreign", configId: "tenant-b", status: "active" }], "tenant-a"), /one explicit tenant/);
});

test("foreign service links, resolved incidents and superseded gates cannot make a project red", () => {
  const result = projectHealth({ id: "local", status: "completed" },
    [{ id: "foreign-service", projectId: "foreign", status: "down" }],
    [{ id: "resolved", serviceId: "foreign-service", severity: "sev1", status: "resolved" }],
    [{ id: "old", projectId: "local", decision: "block", riskScore: 90, createdAt: "2026-01-01" },
     { id: "latest", projectId: "local", decision: "proceed", riskScore: 10, createdAt: "2026-02-01" }]);
  assert.equal(result.status, "completed");
  assert.equal(result.safeStage, "done");
  assert.equal(result.healthTrace.reasons.length, 0);
});
