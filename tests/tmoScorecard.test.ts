// Unit tests for the TMO scorecard helpers. These guarantee the transformation
// office measures stay grounded in real data — undisclosed inputs must yield
// `null`/coverage counts (so the UI renders "—"), never a misleading zero, and
// noisy strings like "TBD — pending pricing (RFS due Jul 13 2026)" must never be
// mis-parsed as an ROI figure.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeMilestoneStats,
  computeRiskStats,
  computeBudgetStats,
  computeRoiStats,
  computeTmoScorecard,
  normalizeRiskSeverity,
  sanitizeResearchValue,
} from "../client/src/lib/tmoScorecard";
import type {
  AgentProject,
  AgentMilestone,
  AgentRisk,
} from "../client/src/lib/agentDataTransformers";

const NOW = new Date("2026-07-07T00:00:00Z");

function ms(partial: Partial<AgentMilestone>): AgentMilestone {
  return {
    id: partial.id || "m",
    name: partial.name || "Milestone",
    projectId: partial.projectId || "p1",
    status: partial.status ?? "pending",
    targetDate: partial.targetDate ?? "",
    deliverables: partial.deliverables ?? [],
  };
}

function risk(partial: Partial<AgentRisk>): AgentRisk {
  return {
    id: partial.id || "r",
    name: partial.name || "Risk",
    projectId: partial.projectId || "p1",
    severity: partial.severity ?? "medium",
    status: partial.status ?? "open",
    description: partial.description ?? "",
    mitigation: partial.mitigation ?? "",
  };
}

function proj(partial: Partial<AgentProject>): AgentProject {
  return {
    id: partial.id || "p",
    name: partial.name || "Project",
    status: partial.status ?? "active",
    priority: partial.priority ?? "medium",
    description: partial.description ?? "",
    division: partial.division ?? "",
    budget: partial.budget ?? { spent: 0, total: 0 },
    expectedROI: partial.expectedROI ?? "",
    progress: partial.progress ?? 0,
  };
}

test("milestone stats: overdue vs due-soon vs completed", () => {
  const stats = computeMilestoneStats(
    [
      ms({ status: "completed", targetDate: "2026-01-01T00:00:00Z" }),
      ms({ status: "pending", targetDate: "2026-01-01T00:00:00Z" }), // overdue
      ms({ status: "on-track", targetDate: "2026-07-20T00:00:00Z" }), // due soon (<=30d)
      ms({ status: "pending", targetDate: "2026-12-01T00:00:00Z" }), // future, not soon
      ms({ status: "pending", targetDate: "" }), // no date -> neither overdue nor due-soon
    ],
    NOW,
  );
  assert.equal(stats.total, 5);
  assert.equal(stats.completed, 1);
  assert.equal(stats.overdue, 1);
  assert.equal(stats.dueSoon, 1);
  assert.equal(stats.completionPct, 20);
});

test("milestone stats: empty -> null completion pct (no fake zero)", () => {
  const stats = computeMilestoneStats([], NOW);
  assert.equal(stats.total, 0);
  assert.equal(stats.completionPct, null);
});

test("risk stats: severity normalization + open-only high count", () => {
  const stats = computeRiskStats([
    risk({ severity: "high", status: "open" }),
    risk({ severity: "critical", status: "open" }),
    risk({ severity: "high", status: "closed" }), // high but closed -> not highOpen
    risk({ severity: "medium", status: "open" }),
    risk({ severity: "low", status: "mitigated" }), // resolved -> not open
  ]);
  assert.equal(stats.total, 5);
  assert.equal(stats.open, 3); // two high/crit + one medium
  assert.equal(stats.highOpen, 2);
  assert.deepEqual(stats.bySeverity, { critical: 1, high: 2, medium: 1, low: 1 });
});

test("normalizeRiskSeverity maps unknown to medium", () => {
  assert.equal(normalizeRiskSeverity("Critical"), "critical");
  assert.equal(normalizeRiskSeverity("HIGH"), "high");
  assert.equal(normalizeRiskSeverity("minor"), "medium");
  assert.equal(normalizeRiskSeverity(undefined), "medium");
});

test("budget stats: only counts disclosed budgets, null utilization when none", () => {
  const withBudget = computeBudgetStats([
    proj({ budget: { spent: 5, total: 10 } }),
    proj({ budget: { spent: 3, total: 10 } }),
    proj({ budget: { spent: 0, total: 0 } }), // undisclosed -> excluded
  ]);
  assert.equal(withBudget.disclosed, 2);
  assert.equal(withBudget.totalBudget, null, "unverified monetary units are never summed");
  assert.equal(withBudget.totalSpent, null);
  assert.equal(withBudget.utilizationPct, 40);

  const none = computeBudgetStats([proj({ budget: { spent: 0, total: 0 } })]);
  assert.equal(none.disclosed, 0);
  assert.equal(none.utilizationPct, null);
});

test("budget utilization is an unweighted project average, missing spending excluded", () => {
  const stats = computeBudgetStats([
    proj({ budget: { spent: 5, total: 10, unit: "USD" } }),
    proj({ budget: { spent: 100, total: 100, unit: "GBP m" } }),
    proj({ budget: { spent: null, total: 30, unit: "$m" } }),
  ]);
  assert.equal(stats.disclosed, 2);
  assert.equal(stats.totalProjects, 3);
  assert.equal(stats.utilizationPct, 75);
});

test("roi stats: parses percentages, ignores TBD noise with stray numbers", () => {
  const stats = computeRoiStats([
    proj({ expectedROI: "24.8%" }),
    proj({ expectedROI: "32.1%" }),
    proj({ expectedROI: "TBD — pending Indicative Pricing (RFS due Jul 13 2026)" }),
    proj({ expectedROI: "" }),
  ]);
  assert.equal(stats.disclosed, 2);
  assert.equal(stats.avgExpectedPct, 28.5);
  assert.equal(stats.totalProjects, 4);
});

test("roi stats: null average when nothing disclosed", () => {
  const stats = computeRoiStats([proj({ expectedROI: "TBD" }), proj({ expectedROI: "" })]);
  assert.equal(stats.avgExpectedPct, null);
  assert.equal(stats.disclosed, 0);
});

test("computeTmoScorecard aggregates all domains", () => {
  const card = computeTmoScorecard({
    projects: [proj({ budget: { spent: 5, total: 10 }, expectedROI: "20%" })],
    milestones: [ms({ status: "completed", targetDate: "2026-01-01T00:00:00Z" })],
    risks: [risk({ severity: "high", status: "open" })],
    now: NOW,
  });
  assert.equal(card.budget.utilizationPct, 50);
  assert.equal(card.roi.avgExpectedPct, 20);
  assert.equal(card.milestones.completed, 1);
  assert.equal(card.risks.highOpen, 1);
});

test("sanitizeResearchValue keeps real values, drops research placeholders", () => {
  // Real values pass through (trimmed).
  assert.equal(sanitizeResearchValue("GWMHC - Transformation"), "GWMHC - Transformation");
  assert.equal(sanitizeResearchValue("  2024-2026  "), "2024-2026");
  // Placeholders and empties become undefined so callers fall back cleanly.
  assert.equal(sanitizeResearchValue("Not found - GuideWell does not publicly disclose a plan"), undefined);
  assert.equal(sanitizeResearchValue("Not specified"), undefined);
  assert.equal(sanitizeResearchValue("not disclosed"), undefined);
  assert.equal(sanitizeResearchValue("   "), undefined);
  assert.equal(sanitizeResearchValue(null), undefined);
  assert.equal(sanitizeResearchValue(undefined), undefined);
  // A placeholder that happens to contain years must NOT survive (it would
  // otherwise be parsed into a bogus plan-progress %).
  assert.equal(sanitizeResearchValue("Not specified - internal roadmap 2024-2026"), undefined);
});
