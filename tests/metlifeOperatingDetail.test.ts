import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCase, caseFinancials, METLIFE_CASES, METLIFE_PROJECT_KPIS, METLIFE_SERVICES, METLIFE_SERVICE_DEPS } from "../server/metlifeOperatingDetail";
import { isFocusedAiopsCatalog } from "../server/tenantAiopsCoverage";
import { METLIFE_PROJECTS } from "../shared/metlifeProfile";

const project = (overrides: Record<string, unknown> = {}) => ({
  id: "c-x", name: "Program", status: "active", budget_total: "40", budget_spent: "12", start_date: new Date("2026-01-01"),
  end_date: new Date("2027-12-31"), predictability: "78", scope_delivered: 30, scope_total: 100, description: "Summary.\nBasis: modeled", ...overrides,
}) as any;

test("MetLife keeps nine cases, one KPI per project and a focused service set tied to real projects", () => {
  const slugs = new Set(METLIFE_PROJECTS.map(p => p.slug));
  assert.equal(METLIFE_CASES.length, 9);
  assert.ok(METLIFE_CASES.every(c => slugs.has(c.slug)));
  assert.deepEqual(new Set(METLIFE_PROJECT_KPIS.map(k => k.slug)), slugs);
  assert.ok(METLIFE_SERVICES.length <= 8 && METLIFE_SERVICES.every(s => slugs.has(s.project)));
  const serviceSlugs = new Set(METLIFE_SERVICES.map(s => s.slug));
  assert.ok(METLIFE_SERVICE_DEPS.every(([u, d]) => serviceSlugs.has(u) && serviceSlugs.has(d) && u !== d));
});

test("case financials are internally consistent", () => {
  const f = caseFinancials(40, 15);
  assert.ok(f.npv > 0 && f.irr > 0.09, "positive NPV implies IRR above the discount rate");
  const weak = caseFinancials(40, 3);
  assert.ok(weak.npv < 0 && weak.payback === null);
});

test("go/no-go score and status are derived from the criteria", () => {
  const bc = buildCase("c", { ...METLIFE_CASES[0], slug: "x" }, project(), [], "reported", "RIS");
  const met = bc.goNoGoCriteria.filter(c => c.status === "met").length;
  assert.equal(bc.goNoGoScore, `${met}/${bc.goNoGoCriteria.length}`);
  assert.equal(bc.stakeholderFeedback.length, 4);
  assert.equal(bc.pipelineSchedule.length, 4);
  assert.ok(bc.healthFlags[0].includes("Modeled"));
  const weak = buildCase("c", { ...METLIFE_CASES[0], slug: "x", annualBenefit: 2 }, project({ status: "at-risk", predictability: "45" }), [], "modeled", "RIS");
  assert.equal(weak.status, "deferred");
});

test("focused AIOps catalog flag parses grounded facts safely", () => {
  assert.equal(isFocusedAiopsCatalog(JSON.stringify({ aiopsCatalogScope: "focused" })), true);
  assert.equal(isFocusedAiopsCatalog("{}"), false);
  assert.equal(isFocusedAiopsCatalog("not json"), false);
  assert.equal(isFocusedAiopsCatalog(null), false);
});
