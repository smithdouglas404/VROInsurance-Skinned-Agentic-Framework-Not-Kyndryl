import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReStrategyBrief } from "../server/pacificLifeReStrategyBrief";
import { PACIFIC_LIFE_2025_CANONICAL_METRICS, PACIFIC_LIFE_REPORT_CONFIG_ID } from "../server/pacificLifeReportReconciliation";
import { PACIFIC_LIFE_RE_PROJECT_PLAN, PACIFIC_LIFE_RE_SOURCE_REGISTRY } from "../server/pacificLifeReWorkstreams";

const build = () => buildReStrategyBrief(PACIFIC_LIFE_REPORT_CONFIG_ID, "Pacific Life")!;

test("Re strategy content requires the exact parent company and tenant", () => {
  assert.equal(buildReStrategyBrief("other", "Pacific Life"), null);
  assert.equal(buildReStrategyBrief(PACIFIC_LIFE_REPORT_CONFIG_ID, "Other company"), null);
  assert.equal(buildReStrategyBrief(PACIFIC_LIFE_REPORT_CONFIG_ID, "Pacific Life Re"), null);
});
test("proof points retain audited values, periods and official sources", () => {
  const brief = build();
  const values = new Set(PACIFIC_LIFE_2025_CANONICAL_METRICS.filter(m => m.division === "Reinsurance").map(m => m.rawValue));
  assert.equal(brief.proofPoints.length, 4);
  for (const point of brief.proofPoints) {
    assert.ok(values.has(point.value));
    assert.equal(point.period, "FY2025");
    assert.equal(new URL(point.source.url).hostname, "www.pacificlife.com");
  }
  assert.ok(brief.proofPoints.some(p => p.value === "$967B"));
});
test("strategy priorities have dated sources and real related workstreams", () => {
  const brief = build();
  const urls = new Set(PACIFIC_LIFE_RE_SOURCE_REGISTRY.map(s => s.url));
  const projectIds = new Set(PACIFIC_LIFE_RE_PROJECT_PLAN.map(p => `${PACIFIC_LIFE_REPORT_CONFIG_ID}-${p.suffix}`));
  assert.equal(brief.priorities.length, 3);
  for (const priority of brief.priorities) {
    assert.ok(projectIds.has(priority.linkedProjectId));
    assert.ok(priority.sources.length > 0);
    assert.ok(priority.sources.every(s => urls.has(s.url) && s.period));
    assert.ok(priority.reportedFact && priority.proposedAction && priority.discussionQuestion);
  }
  assert.ok(brief.priorities[0].sources.some(s => s.period === "2026-08-19"));
});
test("business strategy proposals do not invent numerical financial outcomes", () => {
  for (const priority of build().priorities) {
    assert.doesNotMatch(priority.proposedAction + priority.discussionQuestion, /[\d$£€%]/);
  }
  assert.match(build().disclosure, /proposals, not announced company plans or forecasts/);
  assert.match(build().disclosure, /modeled delivery assumptions/);
});
test("UnderwriteMe platform volume is not attributed to the AI Engine", () => {
  const technology = build().priorities.find(p => p.id === "underwriting-differentiation")!;
  assert.match(technology.reportedFact, /4\.2M applications in 2025/);
  assert.match(technology.reportedFact, /not an AI Engine volume claim/);
});
test("the strategy brief is deterministic across cache reads and refreshes", () => {
  assert.deepEqual(build(), build());
});