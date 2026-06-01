import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizePriority,
  riskFromProjectHealth,
} from "../server/whiteLabelEnrichment";

test("normalizePriority coerces and lowercases known buckets", () => {
  assert.equal(normalizePriority("Critical"), "critical");
  assert.equal(normalizePriority(" HIGH "), "high");
  assert.equal(normalizePriority("medium"), "medium");
  assert.equal(normalizePriority("Low"), "low");
});

test("normalizePriority returns null for unknown/empty values", () => {
  assert.equal(normalizePriority(""), null);
  assert.equal(normalizePriority(null), null);
  assert.equal(normalizePriority(undefined), null);
  assert.equal(normalizePriority("urgent"), null);
});

test("risk is NOT driven by priority — a healthy critical program is low risk", () => {
  // A flagship, critical-priority program that is on-track must not read "high".
  const risk = riskFromProjectHealth({
    status: "active",
    predictability: "82%",
    flowEfficiency: "72%",
    scopeTotal: 149,
    scopeDelivered: 68,
    budgetTotal: "8.4",
    budgetSpent: "2.1",
  });
  assert.equal(risk, "low");
});

test("red/critical status is always high risk", () => {
  assert.equal(riskFromProjectHealth({ status: "red" }), "high");
  assert.equal(riskFromProjectHealth({ status: "critical" }), "high");
});

test("at-risk plus weak predictability and flow compounds to high", () => {
  const risk = riskFromProjectHealth({
    status: "at-risk",
    predictability: "45%",
    flowEfficiency: "28%",
  });
  assert.equal(risk, "high");
});

test("a single soft signal (slightly low predictability) reads medium", () => {
  assert.equal(
    riskFromProjectHealth({ status: "active", predictability: "65%", flowEfficiency: "68%" }),
    "medium",
  );
});

test("budget burning well ahead of scope delivered is an execution-risk signal", () => {
  // Healthy predictability/flow, but spent 39% with only 9% delivered → medium.
  const risk = riskFromProjectHealth({
    status: "active",
    predictability: "79%",
    flowEfficiency: "71%",
    scopeTotal: 284,
    scopeDelivered: 25,
    budgetTotal: "18.5",
    budgetSpent: "7.2",
  });
  assert.equal(risk, "medium");
});

test("completed work ignores burn-vs-delivery and reads low when healthy", () => {
  assert.equal(
    riskFromProjectHealth({
      status: "completed",
      predictability: "90%",
      flowEfficiency: "60%",
      scopeTotal: 100,
      scopeDelivered: 100,
      budgetTotal: "10",
      budgetSpent: "10",
    }),
    "low",
  );
});

test("missing signals score neutral (default healthy) — never fabricated to high", () => {
  assert.equal(riskFromProjectHealth({ status: "active" }), "low");
});

test("a realistic portfolio yields a spread of risk bands, not all high", () => {
  const anchors: Parameters<typeof riskFromProjectHealth>[0][] = [
    { status: "active", predictability: "82%", flowEfficiency: "72%" }, // low
    { status: "active", predictability: "65%", flowEfficiency: "68%" }, // medium
    { status: "at-risk", predictability: "48%", flowEfficiency: "30%" }, // high
    { status: "active", predictability: "79%", flowEfficiency: "71%" }, // low
    { status: "delayed", predictability: "60%", flowEfficiency: "55%" }, // high
  ];
  const bands = anchors.map((a) => riskFromProjectHealth(a));
  assert.deepEqual(bands, ["low", "medium", "high", "low", "high"]);
  assert.notEqual(bands.filter((b) => b === "high").length, bands.length);
});
