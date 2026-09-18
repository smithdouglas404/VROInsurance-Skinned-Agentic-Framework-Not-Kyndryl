import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildPacificLifeReGroundedPlan,
  isPacificLifeReTarget,
  PACIFIC_LIFE_RE_COMPANY,
  PACIFIC_LIFE_RE_CONFIG_ID,
  PACIFIC_LIFE_RE_PROJECT_PLAN,
  PACIFIC_LIFE_RE_SOURCE_REGISTRY,
} from "./pacificLifeReWorkstreams";

test("Pacific Life Re enrichment requires the exact config id and company name", () => {
  assert.equal(isPacificLifeReTarget(PACIFIC_LIFE_RE_CONFIG_ID, PACIFIC_LIFE_RE_COMPANY), true);
  assert.equal(isPacificLifeReTarget(PACIFIC_LIFE_RE_CONFIG_ID, "Pacific Life Re"), false);
  assert.equal(isPacificLifeReTarget("default", PACIFIC_LIFE_RE_COMPANY), false);
});

test("project plan is finite at eight and separates reported from proposed work", () => {
  assert.equal(PACIFIC_LIFE_RE_PROJECT_PLAN.length, 8);
  assert.equal(new Set(PACIFIC_LIFE_RE_PROJECT_PLAN.map((project) => project.suffix)).size, 8);
  const selfService = PACIFIC_LIFE_RE_PROJECT_PLAN.find((project) =>
    project.name.includes("Self-Service"));
  assert.match(selfService?.kind ?? "", /proposed discovery only; not a reported initiative/i);
});

test("embedded registry preserves exact official dates, pages, quotes, and URLs", () => {
  const block = PACIFIC_LIFE_RE_SOURCE_REGISTRY.find((source) => source.id === "PLRE-2026-06-09-BLOCK");
  const flow = PACIFIC_LIFE_RE_SOURCE_REGISTRY.find((source) => source.id === "PLRE-2026-08-19-FLOW");
  const india = PACIFIC_LIFE_RE_SOURCE_REGISTRY.find((source) => source.id === "AR2025-P12-INDIA");
  assert.equal(block?.publicationDate, "2026-06-09");
  assert.match(block?.exactQuote ?? "", /in-force whole of life policies/);
  assert.match(block?.url ?? "", /^https:\/\/www\.pacificlifere\.com\//);
  assert.equal(flow?.publicationDate, "2026-08-19");
  assert.match(flow?.exactQuote ?? "", /successful completion of its third asset-intensive flow/);
  assert.equal(india?.printedPage, 12);
  assert.match(india?.exactQuote ?? "", /signing first treaties with three of the top five insurers/);
});

test("cached plan preserves prior grounded facts and labels every delivery field modeled", () => {
  const cached = buildPacificLifeReGroundedPlan({ companyFacts: { employees: 4750 } });
  assert.equal(cached.companyFacts.employees, 4750);
  assert.equal(cached.pacificLifeReWorkstreams.projects.length, 8);
  for (const project of cached.pacificLifeReWorkstreams.projects) {
    assert.match(project.deliveryFields, /modeled planning and not company-reported/i);
    assert.equal("budget" in project, false);
    assert.equal("startDate" in project, false);
    assert.equal("endDate" in project, false);
    assert.equal("owner" in project, false);
    assert.equal("progress" in project, false);
  }
});

test("transaction notional remains source context and is never a project budget", () => {
  const japanSource = PACIFIC_LIFE_RE_SOURCE_REGISTRY.find((source) => source.id === "AR2025-P12-JAPAN");
  assert.match(japanSource?.exactQuote ?? "", /\$1\.4 billion in Japan/);
  const cached = buildPacificLifeReGroundedPlan();
  assert.match(cached.pacificLifeReWorkstreams.classification, /never a project budget/i);
  assert.ok(cached.pacificLifeReWorkstreams.projects.every((project: Record<string, unknown>) =>
    !("budget" in project)));
});

test("enrichment runs before generic project floor, realism, and density", () => {
  const source = readFileSync(new URL("./whiteLabelEnrichment.ts", import.meta.url), "utf8");
  const reWorkstreams = source.indexOf("ensurePacificLifeReWorkstreams(configId)");
  const projectFloor = source.indexOf("ensureSegmentProjectFloor(configId)");
  const realism = source.indexOf("ensureProjectRealism(configId)", reWorkstreams);
  const density = source.indexOf("ensureTenantDensity(configId", reWorkstreams);
  assert.ok(reWorkstreams > -1);
  assert.ok(reWorkstreams < projectFloor);
  assert.ok(reWorkstreams < realism);
  assert.ok(reWorkstreams < density);
});