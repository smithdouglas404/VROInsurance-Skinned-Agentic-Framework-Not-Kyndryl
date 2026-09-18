import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanExecutiveText, summarizeExecutivePortfolio } from "../server/executiveNarrative";

test("executive copy omits damaged sentences instead of exposing placeholders", () => {
  const text = "Execution is progressing. Realized ROI is $99M. Prioritize delivery risks.";
  assert.equal(cleanExecutiveText(text, "Budget at risk is $5M.", "Review priorities."),
    "Execution is progressing. Prioritize delivery risks.");
  assert.equal(cleanExecutiveText("Growth is [figure unavailable in supplied evidence]USD.", "", "Review priorities."), "Review priorities.");
  assert.equal(cleanExecutiveText("[figure unavailable in supplied evidence][figure unavailable in supplied evidence] below target.", "", "Review priorities."), "Review priorities.");
});

test("Pacific Life opening is concise, current, and free of stale financial claims", () => {
  const projects = [
    ...Array.from({ length: 12 }, () => ({ status: "active" })),
    ...Array.from({ length: 7 }, () => ({ status: "planning" })),
    { status: "amber", name: "Institutional Core Platform Resilience" },
    { status: "at-risk", name: "Investments Fraud & Claims Leakage Reduction" },
  ];
  const summary = summarizeExecutivePortfolio("Pacific Life", projects);
  assert.equal(summary.headline, "Pacific Life: maintain delivery momentum and address at-risk projects.");
  assert.equal(summary.healthSummary, "21 projects: 12 on track, 2 at risk, 7 in planning. Prioritize Institutional Core Platform Resilience and Investments Fraud & Claims Leakage Reduction to protect delivery and strategic outcomes.");
  assert.equal(summary.portfolioHealth, "amber");
  assert.doesNotMatch(JSON.stringify(summary), /figure unavailable|16\.2%|95%|realized ROI|evidence|disclosure|synthetic/i);
});

test("status copy distinguishes completed, planning, and critical projects", () => {
  const summary = summarizeExecutivePortfolio("Example", [
    { status: "done" }, { status: "planning" }, { status: "blocked", name: "Payments" },
    { status: "on-hold" }, { status: "cancelled" }, { status: "unknown" },
  ]);
  assert.equal(summary.portfolioHealth, "red");
  assert.match(summary.healthSummary, /1 completed, 1 critical or blocked, 1 in planning, 1 on hold, 1 cancelled, 1 awaiting assessment/);
  assert.match(summary.healthSummary, /Prioritize Payments/);
  assert.doesNotMatch(summary.healthSummary, /on track/);
});

test("empty and healthy portfolios keep a useful opening without fabricated metrics", () => {
  assert.doesNotMatch(summarizeExecutivePortfolio("Example", []).healthSummary, /undefined|NaN/);
  const healthy = summarizeExecutivePortfolio("Example", [{ status: "active" }]);
  assert.equal(healthy.portfolioHealth, "green");
  assert.match(healthy.healthSummary, /1 project: 1 on track/);
});