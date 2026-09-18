import assert from "node:assert/strict";
import test from "node:test";
import type { Division, Project } from "../shared/schema";
import { PACIFIC_LIFE_REPORT_CONFIG_ID } from "../server/pacificLifeReportReconciliation";
import { buildSegmentStrategyBrief } from "../server/pacificLifeSegmentStrategyBrief";
import { PACIFIC_LIFE_SEGMENT_SOURCE_REGISTRY } from "../server/pacificLifeSegmentSources";

const configId = PACIFIC_LIFE_REPORT_CONFIG_ID;
const division = (name: string, id = `division-${name}`) =>
  ({ id, name, configId } as Pick<Division, "id" | "name" | "configId">);
const project = (id: string, name: string, divisionId: string, projectConfigId = configId) =>
  ({ id, name, divisionId, configId: projectConfigId } as Pick<Project, "id" | "name" | "divisionId" | "configId">);

test("builds all five active segments with FY2025 facts and segment-specific source pages", () => {
  const expectedPages: Record<string, number> = {
    "Consumer Markets": 10,
    Institutional: 11,
    Reinsurance: 12,
    "Workforce Benefits": 13,
    Investments: 14,
  };
  for (const [name, page] of Object.entries(expectedPages)) {
    const brief = buildSegmentStrategyBrief(configId, "Pacific Life", division(name), []);
    assert.ok(brief, name);
    assert.equal(brief.segmentName, name);
    assert.ok(brief.priorities.length >= 3);
    assert.ok(brief.proofPoints.every((fact) => fact.period === "FY2025"));
    assert.ok(brief.proofPoints.every((fact) =>
      fact.source.title.includes(`p. ${page}`) ||
      (name === "Consumer Markets" && fact.name === "Total Life Insurance Sales" && fact.source.title.includes("p. 3"))));
    assert.ok(brief.priorities.every((priority) => priority.sources.every((item) => item.period === "2025" || item.period.startsWith("2026-"))));
  }
});

test("preserves canonical segment metrics, including no disclosed Investments capital", () => {
  const consumer = buildSegmentStrategyBrief(configId, "Pacific Life", division("Consumer Markets"), [])!;
  assert.deepEqual(consumer.proofPoints.map((fact) => fact.value), ["$776M", "$1.2B", "$16B", "more than $2B"]);
  const investments = buildSegmentStrategyBrief(configId, "Pacific Life", division("Investments"), [])!;
  assert.deepEqual(investments.proofPoints.map((fact) => fact.value), ["$186B", "$40B", "96%", "12% over the past five years"]);
  assert.equal(investments.proofPoints.some((fact) => /capital/i.test(fact.name)), false);
  assert.match(investments.summary, /no segment investment-capital figure/i);
});

test("only links clearly relevant supplied projects from the same tenant and division", () => {
  const target = division("Consumer Markets", "consumer");
  const brief = buildSegmentStrategyBrief(configId, "Pacific Life", target, [
    project("good", "RILA Product Market Expansion", target.id),
    project("other-division", "Life Insurance Distribution", "institutional"),
    project("other-tenant", "Recurring Premium Producer Journey", target.id, "other"),
    project("arbitrary", "Cloud Migration", target.id),
  ])!;
  assert.equal(brief.priorities.find((item) => item.id === "annuity-mix")?.linkedProjectId, "good");
  assert.equal(brief.priorities.find((item) => item.id === "life-leadership")?.linkedProjectId, undefined);
  assert.equal(brief.priorities.find((item) => item.id === "recurring-premium")?.linkedProjectId, undefined);
});

test("links actual relevant Investments project names and leaves housing gap explicit", () => {
  const target = division("Investments", "investments");
  const brief = buildSegmentStrategyBrief(configId, "Pacific Life", target, [
    project("sourcing", "Alternative Investment Sourcing Platform", target.id),
    project("controls", "Investment Portfolio Monitoring & Risk Controls", target.id),
    project("lineage", "Investment Asset Data & Lineage Modernization", target.id),
  ])!;
  assert.equal(brief.priorities.find((item) => item.id === "deployment-discipline")?.linkedProjectId, "sourcing");
  assert.equal(brief.priorities.find((item) => item.id === "portfolio-quality")?.linkedProjectId, "controls");
  assert.equal(brief.priorities.find((item) => item.id === "housing-role")?.linkedProjectId, undefined);
});

test("Reinsurance adapts the existing brief but omits unavailable or leaking links", () => {
  const reDivision = division("Reinsurance", "re");
  const expectedId = `${configId}-PROJ-RE-001`;
  const brief = buildSegmentStrategyBrief(configId, "Pacific Life", reDivision, [
    project(expectedId, "UnderwriteMe AI Engine", reDivision.id),
    project(`${configId}-PROJ-RE-002`, "India Market Protection Expansion", "wrong-division"),
  ])!;
  assert.equal(brief.proofPoints.find((fact) => fact.name === "Life insurance in force")?.value, "$967B");
  assert.equal(brief.priorities.find((item) => item.id === "underwriting-differentiation")?.linkedProjectId, expectedId);
  assert.equal(brief.priorities.find((item) => item.id === "protection-longevity-growth")?.linkedProjectId, undefined);
});

test("strict tenant and division guards return null for unsupported requests", () => {
  assert.equal(buildSegmentStrategyBrief("other", "Pacific Life", division("Institutional"), []), null);
  assert.equal(buildSegmentStrategyBrief(configId, "Pacific Life Re", division("Institutional"), []), null);
  assert.equal(buildSegmentStrategyBrief(configId, "Pacific Life", { ...division("Institutional"), configId: "other" }, []), null);
  assert.equal(buildSegmentStrategyBrief(configId, "Pacific Life", division("Unknown"), []), null);
});

test("source registry has reviewed annual-report excerpts for every non-Re segment page", () => {
  assert.deepEqual(
    [...new Set(PACIFIC_LIFE_SEGMENT_SOURCE_REGISTRY.map((item) => item.printedPage))],
    [3, 10, 11, 13, 14],
  );
  assert.ok(PACIFIC_LIFE_SEGMENT_SOURCE_REGISTRY.every((item) =>
    item.publicationDate === "2025" &&
    item.url.endsWith("2025_Annual_Report.pdf") &&
    item.reviewedExcerpt.length > 20));
  assert.ok(PACIFIC_LIFE_SEGMENT_SOURCE_REGISTRY.every((item) => !("exactQuote" in item)));
});