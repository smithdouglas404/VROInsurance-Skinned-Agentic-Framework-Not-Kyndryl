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
import { buildReExecutiveCards } from "../server/pacificLifeReExecutiveEvidence";
import { buildReStrategyBrief } from "../server/pacificLifeReStrategyBrief";
import { PACIFIC_LIFE_REPORT_CONFIG_ID } from "../server/pacificLifeReportReconciliation";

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

const reBrief = () => {
  const result = buildReStrategyBrief(PACIFIC_LIFE_REPORT_CONFIG_ID, "Pacific Life");
  assert.ok(result);
  return result;
};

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

test("reviewed Pacific Life Re evidence creates one risk, two opportunities, and a cited recommendation", () => {
  const brief = reBrief();
  const allowedProjectIds = new Set(brief.priorities.map(priority => priority.linkedProjectId));
  const cards = buildReExecutiveCards(brief, allowedProjectIds);

  assert.equal(cards.keyRisks.length, 1);
  assert.equal(cards.opportunities.length, 2);
  assert.equal(cards.recommendations.length, 1);
  assert.equal(cards.keyRisks[0].classification, "proposed risk");
  assert.ok(cards.opportunities.every(card => card.classification === "proposed opportunity"));
  assert.match(cards.keyRisks[0].impact, /\$1\.4B funded reinsurance deal in Japan/);
  assert.match(cards.recommendations[0].rationale, /underwriting quality and human oversight/i);

  for (const card of [...cards.keyRisks, ...cards.opportunities, ...cards.recommendations]) {
    assert.ok(card.evidenceId);
    assert.ok(card.sources?.length);
    assert.ok(card.sources?.every(source =>
      source.title && source.url.startsWith("https://") && source.period && source.label));
  }
});

test("Re evidence distinguishes annual-report periods from dated company announcements", () => {
  const cards = buildReExecutiveCards(reBrief(), new Set());
  const sources = [...cards.keyRisks, ...cards.opportunities, ...cards.recommendations]
    .flatMap(card => card.sources ?? []);
  const annual = sources.filter(source => source.period === "2025");
  const announcements = sources.filter(source => /^\d{4}-\d{2}-\d{2}$/.test(source.period));

  assert.ok(annual.length > 0);
  assert.ok(announcements.length > 0);
  assert.ok(annual.every(source =>
    source.label.endsWith("· FY2025") &&
    source.freshness.includes("Historical disclosure") &&
    source.provenance === "reviewed annual report"));
  assert.ok(announcements.every(source =>
    source.label.endsWith(`· ${source.period}`) &&
    source.freshness.includes("Dated company announcement") &&
    source.provenance === "company announcement"));
  assert.doesNotMatch(announcements.map(source => source.label).join(" "), /FY2026-/);
});

test("Re underwriting opportunity attributes application volume to UnderwriteMe, not the AI Engine", () => {
  const cards = buildReExecutiveCards(reBrief(), new Set());
  const underwriting = cards.opportunities.find(card =>
    card.evidenceId === "reviewed-re-underwriting-differentiation");

  assert.ok(underwriting);
  assert.match(underwriting.potentialValue, /UnderwriteMe processed 4\.2M applications in 2025/);
  assert.match(underwriting.potentialValue, /AI Engine secured a first client/);
  assert.match(underwriting.potentialValue, /platform-wide application total is not an AI Engine volume claim/);
  assert.doesNotMatch(underwriting.potentialValue, /AI Engine processed 4\.2M/);
});

test("Re cards expose links only when the exact project ID is allowed", () => {
  const brief = reBrief();
  const japanId = brief.priorities.find(priority => priority.id === "japan-partnerships")!.linkedProjectId;
  const cardsWithoutProjects = buildReExecutiveCards(brief, new Set());
  const cardsWithForeignProject = buildReExecutiveCards(brief, new Set([`other-tenant-${japanId}`]));
  const cardsWithJapanProject = buildReExecutiveCards(brief, new Set([japanId]));

  for (const cards of [cardsWithoutProjects, cardsWithForeignProject]) {
    assert.equal(cards.keyRisks[0].linkedProjectId, undefined);
    assert.ok(cards.opportunities.every(card => card.linkedProjectId === undefined));
    assert.equal(cards.recommendations[0].actionRef, undefined);
  }
  assert.equal(cardsWithJapanProject.keyRisks[0].linkedProjectId, japanId);
  assert.equal(cardsWithJapanProject.recommendations[0].actionRef, `OPEN_PROJECT:${japanId}`);
  assert.ok(cardsWithJapanProject.opportunities.every(card => card.linkedProjectId === undefined));
});

test("Re evidence is tenant-gated and leaves another tenant's insight unchanged", () => {
  assert.equal(buildReStrategyBrief("other-tenant", "Pacific Life"), null);
  assert.equal(buildReStrategyBrief(PACIFIC_LIFE_REPORT_CONFIG_ID, "Other Company"), null);

  const insight = legacyInsight();
  insight.keyRisks.push({
    title: "Unrelated operating risk",
    impact: "A reviewed internal dependency needs attention.",
    mitigation: "Continue the existing review.",
    severity: "low",
  });
  const merged = mergeEvidenceCards(insight, [], buildReStrategyBrief("other-tenant", "Other Company"), new Set());
  assert.deepEqual(merged, insight);
});

test("Re evidence merging is idempotent and preserves all unrelated pre-existing cards", () => {
  const insight = legacyInsight();
  insight.keyRisks = Array.from({ length: 7 }, (_, index) => ({
    evidenceId: `existing-risk-${index}`,
    title: `Independent operating risk ${index}`,
    impact: `Dependency ${index} requires review.`,
    mitigation: "Continue the existing control review.",
    severity: "low" as const,
  }));
  insight.opportunities = Array.from({ length: 6 }, (_, index) => ({
    evidenceId: `existing-opportunity-${index}`,
    title: `Independent operating opportunity ${index}`,
    potentialValue: `Qualitative value case ${index}.`,
    action: "Continue discovery.",
  }));
  insight.recommendations = Array.from({ length: 5 }, (_, index) => ({
    evidenceId: `existing-recommendation-${index}`,
    action: `Continue independent review ${index}.`,
    rationale: `Existing rationale ${index}.`,
    priority: "medium" as const,
  }));

  const brief = reBrief();
  const projectIds = new Set(brief.priorities.map(priority => priority.linkedProjectId));
  const once = mergeEvidenceCards(insight, [], brief, projectIds);
  const twice = mergeEvidenceCards(once, [], brief, projectIds);

  assert.deepEqual(twice, once);
  assert.equal(once.keyRisks.length, 8);
  assert.equal(once.opportunities.length, 8);
  assert.equal(once.recommendations.length, 6);
  for (const evidenceId of [
    ...insight.keyRisks.map(card => card.evidenceId),
    ...insight.opportunities.map(card => card.evidenceId),
    ...insight.recommendations.map(card => card.evidenceId),
  ]) {
    assert.equal(JSON.stringify(once).match(new RegExp(`"${evidenceId}"`, "g"))?.length, 1);
  }
});