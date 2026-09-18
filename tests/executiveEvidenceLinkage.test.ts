import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { SegmentStrategyBrief } from "../shared/segmentStrategyBrief";
import {
  buildSourceBackedExecutiveCards,
  groundExecutiveInsight,
  mergeEvidenceCards,
  type ExecutiveInsight,
} from "../server/executiveInsights";

const annualReport = (page: number) => ({
  title: `Pacific Life 2025 Annual Report — p. ${page}`,
  url: "https://www.pacificlife.com/content/dam/paclife/crp/public/financials/2025_Annual_Report.pdf",
  period: "2025",
});

const brief = (
  segmentName: string,
  priorities: SegmentStrategyBrief["priorities"],
): SegmentStrategyBrief => ({
  title: `${segmentName} | Source-backed strategy`,
  segmentName,
  purpose: "Reviewed segment",
  summary: "Reviewed summary",
  disclosure: "FY2025 reported facts; actions are proposals.",
  proofPoints: [],
  priorities,
});

const briefs: SegmentStrategyBrief[] = [
  brief("Workforce Benefits", [
    {
      id: "growth-quality",
      title: "Convert sales growth into durable scale",
      reportedFact: "Workforce Benefits reported 10x year-over-year sales growth in 2025.",
      proposedAction: "Test service capacity.",
      discussionQuestion: "Is growth serviceable?",
      sources: [annualReport(13)],
    },
    {
      id: "digital-enrollment",
      title: "Strengthen digital enrollment operations",
      reportedFact: "The segment processed 6.5M enrollment records in 2025.",
      proposedAction: "Review reliability.",
      discussionQuestion: "Where is evidence needed?",
      sources: [annualReport(13)],
    },
  ]),
  brief("Institutional", [
    {
      id: "prt-execution",
      title: "Make jumbo PRT execution repeatable",
      reportedFact: "Institutional reported $3.2B in PRT sales and a $1.2B jumbo transaction in 2025.",
      proposedAction: "Assess execution capacity.",
      discussionQuestion: "What must be repeatable?",
      sources: [annualReport(11)],
    },
  ]),
];

const legacyInsight = (): ExecutiveInsight => ({
  headline: "Portfolio evidence requires executive review",
  portfolioHealth: "amber",
  healthSummary: "Current portfolio evidence supports a focused leadership review.",
  keyRisks: [],
  opportunities: [],
  recommendations: [],
  kpiHighlights: [],
  generatedAt: "2025-01-01T00:00:00.000Z",
});

test("reviewed Pacific Life evidence creates the two proposed executive cards with citations", () => {
  const cards = buildSourceBackedExecutiveCards(briefs);
  assert.equal(cards.keyRisks.length, 1);
  assert.equal(cards.opportunities.length, 1);
  assert.match(cards.keyRisks[0].impact, /10x/);
  assert.match(cards.keyRisks[0].impact, /6\.5M/);
  assert.match(cards.opportunities[0].potentialValue, /\$3\.2B/);
  assert.match(cards.opportunities[0].potentialValue, /\$1\.2B/);
  assert.equal(cards.keyRisks[0].classification, "proposed risk");
  assert.equal(cards.opportunities[0].classification, "proposed opportunity");
  assert.equal(cards.keyRisks[0].sources?.[0].period, "2025");
  assert.match(cards.keyRisks[0].sources?.[0].freshness ?? "", /Historical disclosure/);
  assert.match(cards.opportunities[0].sources?.[0].url ?? "", /2025_Annual_Report\.pdf/);
});

test("evidence cards are deterministic and do not duplicate legacy or refreshed cards", () => {
  const legacy = legacyInsight();
  legacy.keyRisks.push({
    title: "Workforce Benefits enrollment capacity",
    impact: "Rapid benefits growth may pressure capacity.",
    mitigation: "Review operations.",
    severity: "medium",
  });
  legacy.opportunities.push({
    title: "Scale pension risk transfer",
    potentialValue: "Build on jumbo PRT execution.",
    action: "Review the market.",
  });
  const once = mergeEvidenceCards(legacy, briefs);
  const twice = mergeEvidenceCards(once, briefs);
  assert.equal(twice.keyRisks.filter(card => card.evidenceId === "reviewed-workforce-benefits-capacity").length, 1);
  assert.equal(twice.opportunities.filter(card => card.evidenceId === "reviewed-repeatable-jumbo-prt").length, 1);
  assert.equal(twice.keyRisks.length, 1);
  assert.equal(twice.opportunities.length, 1);
});

test("other-company or incomplete briefs do not receive Pacific Life evidence cards", () => {
  assert.deepEqual(buildSourceBackedExecutiveCards([]), { keyRisks: [], opportunities: [] });
  assert.deepEqual(buildSourceBackedExecutiveCards([brief("Other Company", [])]), { keyRisks: [], opportunities: [] });
});

test("runtime guard removes unsupported numbers from cached free-text fields", () => {
  const cached = legacyInsight();
  cached.healthSummary = "The portfolio has 13.5% leakage and $99M exposed.";
  cached.recommendations = [{
    action: "Reduce 13.5% leakage",
    rationale: "Protect $99M immediately",
    priority: "high",
  }];
  const guarded = groundExecutiveInsight(cached, "Reviewed utilization is 12% and budget at risk is $5M.");
  assert.doesNotMatch(guarded.healthSummary, /13\.5%|\$99M/);
  assert.doesNotMatch(guarded.recommendations[0].action, /13\.5%/);
  assert.doesNotMatch(guarded.recommendations[0].rationale, /\$99M/);
  assert.doesNotMatch(JSON.stringify(guarded), /figure unavailable in supplied evidence/);
  assert.match(guarded.healthSummary, /Prioritize delivery risks/);
});

test("complete executive narratives are preserved when their figures are usable", () => {
  const insight = legacyInsight();
  insight.headline = "The transformation portfolio is progressing, with focused leadership action needed to protect delivery and strategic outcomes.";
  insight.healthSummary = "Delivery predictability is 95% across the portfolio. Project owners are addressing execution dependencies and reviewing benefit realization. Division leaders are aligning KPI reviews with investment priorities and preparing planned initiatives for delivery.";
  const fallback = { headline: "Must not replace the headline", healthSummary: "Must not shorten the narrative" };
  const result = groundExecutiveInsight(insight, "Delivery predictability: 95%.", fallback);
  assert.equal(result.headline, insight.headline);
  assert.equal(result.healthSummary, insight.healthSummary);
});

test("reviewed source cards do not require automatic provider regeneration", () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(path.resolve(here, "../server/executiveInsights.ts"), "utf8");
  assert.match(source, /buildReviewedEvidenceOnlyInsight/);
  assert.doesNotMatch(source, /runRegenInBackground/);
  assert.match(source, /if \(evidenceOnly\) return attachGroundedEvidence/);
});