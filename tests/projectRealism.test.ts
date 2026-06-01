import { test } from "node:test";
import assert from "node:assert/strict";
import {
  shouldEnrichProjects,
  reconcileProjectMetrics,
  shouldPersistRealism,
  type ProjectMetricSnapshot,
} from "../server/whiteLabelEnrichment";
import type { GroundedFacts, ProjectRealismOverlay } from "../server/documentGrounding";

const baseFacts = (over: Partial<GroundedFacts> = {}): GroundedFacts => ({
  source: "test",
  extractedAt: "",
  documents: [],
  executives: [],
  companyFacts: {},
  financialKpis: [],
  climateMetrics: [],
  policies: [],
  capabilities: [],
  challenges: [],
  externalInfluences: [],
  enterpriseRisks: [],
  executiveQuotes: [],
  ...over,
});

const existing: ProjectMetricSnapshot = {
  budgetTotalM: 10,
  budgetSpentM: 4,
  scopeTotal: 20,
  scopeDelivered: 8,
  expectedRoiPct: 18,
  realizedRoiPct: 6,
  okrProgressPct: 40,
  velocity: 12,
  predictabilityPct: 80,
  flowEfficiencyPct: 40,
  strategicAlignment: 70,
};

test("shouldEnrichProjects: run when no marker, skip once marked", () => {
  assert.equal(shouldEnrichProjects(null), true);
  assert.equal(shouldEnrichProjects(baseFacts()), true);
  assert.equal(shouldEnrichProjects(baseFacts({ projectsEnrichedAt: "2026-05-31T00:00:00Z" })), false);
});

test("reconcile: empty overlay keeps existing values (non-destructive)", () => {
  const m = reconcileProjectMetrics(existing, {}, "active");
  assert.equal(m.budgetTotalM, 10);
  assert.equal(m.budgetSpentM, 4);
  assert.equal(m.scopeTotal, 20);
  assert.equal(m.scopeDelivered, 8);
  assert.equal(m.expectedRoiPct, 18);
  assert.equal(m.realizedRoiPct, 6);
  assert.equal(m.velocity, 12);
});

test("reconcile: budget spent never exceeds total", () => {
  const ov: ProjectRealismOverlay = { budgetTotalM: 50, budgetSpentPct: 150 };
  const m = reconcileProjectMetrics(existing, ov, "active");
  assert.equal(m.budgetTotalM, 50);
  assert.ok(m.budgetSpentM <= m.budgetTotalM, "spent must be <= total");
  assert.equal(m.budgetSpentM, 50);
});

test("reconcile: scope delivered never exceeds scope total", () => {
  const ov: ProjectRealismOverlay = { scopeTotal: 30, scopeDeliveredPct: 200 };
  const m = reconcileProjectMetrics(existing, ov, "active");
  assert.equal(m.scopeTotal, 30);
  assert.ok(m.scopeDelivered <= m.scopeTotal);
  assert.equal(m.scopeDelivered, 30);
});

test("reconcile: realized ROI capped at expected for in-flight work", () => {
  const ov: ProjectRealismOverlay = { expectedRoiPct: 20, realizedRoiPct: 99 };
  const active = reconcileProjectMetrics(existing, ov, "active");
  assert.equal(active.realizedRoiPct, 20);
  // completed projects may slightly exceed forecast (<=120%)
  const done = reconcileProjectMetrics(existing, ov, "completed");
  assert.equal(done.realizedRoiPct, 24);
});

test("reconcile: percentages clamp to 0..100", () => {
  const ov: ProjectRealismOverlay = {
    okrProgressPct: 130,
    predictabilityPct: -10,
    strategicAlignment: 250,
  };
  const m = reconcileProjectMetrics(existing, ov, "active");
  assert.equal(m.okrProgressPct, 100);
  assert.equal(m.predictabilityPct, 0);
  assert.equal(m.strategicAlignment, 100);
});

test("shouldPersistRealism: persist only when no batch failed (credit-safe retry)", () => {
  assert.equal(shouldPersistRealism(false), true);
  assert.equal(shouldPersistRealism(true), false);
});

test("reconcile: velocity is at least 1 and rounded", () => {
  const m = reconcileProjectMetrics(existing, { velocity: 0 }, "active");
  assert.equal(m.velocity, 1);
});
