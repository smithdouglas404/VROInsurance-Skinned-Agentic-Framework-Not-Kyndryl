import assert from "node:assert/strict";
import test from "node:test";
import { ALLIANZ_STREAMS, ALLIANZ_WORK_PACKAGES, modeledAllianzStream } from "../server/allianzPortfolioCatalog";
import { protectedProjectContent, expandAllianzPortfolio } from "../server/allianzPortfolioExpansion";
import { computeStreamDrivers } from "../server/valueStreamDrivers";
import { summarizeProjectStatuses } from "../shared/projectStatus";

test("Allianz work packages are distinct, contextual and deliberately mapped without a division quota", () => {
  assert.equal(ALLIANZ_WORK_PACKAGES.length, 22);
  assert.equal(new Set(ALLIANZ_WORK_PACKAGES.map(p => p.slug)).size, 22);
  assert.equal(new Set(ALLIANZ_WORK_PACKAGES.map(p => p.name)).size, 22);
  const counts = new Map<string, number>();
  for (const p of ALLIANZ_WORK_PACKAGES) {
    assert.ok(ALLIANZ_STREAMS[p.stream]);
    assert.ok(p.anchor.length > 5);
    assert.ok(p.purpose.startsWith("Propose "));
    assert.equal(new Set(p.features).size, 3);
    assert.ok(p.features.every(f => f.length > 15));
    assert.ok(p.measure && p.unit);
    counts.set(p.division, (counts.get(p.division) ?? 0) + 1);
  }
  assert.ok(new Set(counts.values()).size > 1, "No fixed per-division project floor");
});

test("proposed prerequisite graph contains only known work packages and no cycles", () => {
  const bySlug = new Map(ALLIANZ_WORK_PACKAGES.map(p => [p.slug, p]));
  const visit = (slug: string, ancestors: string[]) => {
    assert.ok(!ancestors.includes(slug), `Dependency cycle: ${slug}`);
    const p = bySlug.get(slug);
    assert.ok(p, `Unknown work package ${slug}`);
    for (const dep of p.dependsOn) visit(dep, [...ancestors, slug]);
  };
  for (const p of ALLIANZ_WORK_PACKAGES) visit(p.slug, []);
});

test("capability mapping repairs only explicit legacy models, not owner-created projects", () => {
  const legacy = { id: "tenant-DIV-LH-USA-segproj-0", name: "USA Cloud Modernization",
    description: "Modeled portfolio initiative; planning telemetry.", divisionId: "tenant-DIV-LH-USA" };
  assert.equal(modeledAllianzStream(legacy), "operations");
  assert.equal(modeledAllianzStream({ ...legacy, name: "USA Customer Experience Reinvention" }), "digital");
  assert.equal(modeledAllianzStream({ ...legacy, name: "USA Cybersecurity & Resilience Uplift" }), "risk");
  assert.equal(modeledAllianzStream({ ...legacy, name: "USA Process Automation Initiative" }), "lifeService");
  assert.equal(modeledAllianzStream({ ...legacy, id: "owner-project" }), null);
  assert.equal(modeledAllianzStream({ ...legacy, description: "Owner-edited project description" }), null);
});

test("link repair protects original budgets, evidence, dates, status and all non-link fields", () => {
  const original = { id: "one", name: "Original", description: "Source evidence", budgetTotal: "20",
    budgetSpent: "5", status: "at-risk", predictability: "71.3%", divisionId: "division", configId: "tenant",
    valueStreamId: "old", portfolioId: "old-pf", artId: "old-art", artName: "old", teamId: "old-team" };
  assert.equal(protectedProjectContent(original), protectedProjectContent({
    ...original, valueStreamId: "new", portfolioId: "new-pf", artId: "new-art", artName: "new", teamId: "new-team",
  }));
  assert.notEqual(protectedProjectContent(original), protectedProjectContent({ ...original, budgetTotal: "999" }));
  assert.notEqual(protectedProjectContent(original), protectedProjectContent({ ...original, divisionId: "foreign" }));
});

test("development enrichment rejects production before opening a transaction", async () => {
  const old = process.env.REPLIT_DEPLOYMENT;
  process.env.REPLIT_DEPLOYMENT = "1";
  try { await assert.rejects(expandAllianzPortfolio("any"), /development-only/); }
  finally {
    if (old === undefined) delete process.env.REPLIT_DEPLOYMENT;
    else process.env.REPLIT_DEPLOYMENT = old;
  }
});

test("modeled lead-time input is the median per-scope cycle time, not full project duration", () => {
  const project = {
    status: "active",
    startDate: "2026-10-01",
    endDate: "2026-10-21",
    scopeTotal: 5,
  };
  const { rollup } = computeStreamDrivers("operational", [project]);
  assert.equal(rollup.leadTimeDays, 20);
  assert.equal(rollup.cycleTimeDays, 4);
});

test("new planning scope cannot manufacture zero delivery results or dilute operational health", () => {
  const assessed = { status: "active", predictability: "78%", deliverablesDone: 8, deliverablesTotal: 10 };
  const proposal = { status: "planning", scopeTotal: 9, deliverablesTotal: 3,
    startDate: "2026-10-20", endDate: "2027-05-20" };
  assert.deepEqual(computeStreamDrivers("operational", [proposal]), {
    vro: [], pmo: [], rollup: { leadTimeDays: null, cycleTimeDays: null, throughputPerPI: null, flowEfficiency: null },
  });
  assert.deepEqual(computeStreamDrivers("operational", [assessed, proposal]),
    computeStreamDrivers("operational", [assessed]));
  const summary = summarizeProjectStatuses([assessed, proposal]);
  assert.equal(summary.total, 2);
  assert.equal(summary.planning, 1);
  assert.equal(summary.assessed, 1);
  assert.equal(summary.healthScore, 100);
});