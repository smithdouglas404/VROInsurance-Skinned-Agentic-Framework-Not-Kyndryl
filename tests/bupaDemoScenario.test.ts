import assert from "node:assert/strict";
import test from "node:test";
import { bupaProjectScenario, bupaServiceMetric, cleanBupaName, cleanBupaServiceCopy } from "../shared/bupaDemoScenario";
import { normalizeProjectBudget } from "../shared/projectBudget";

test("Bupa demo finance uses one investment and cashflow model across cases and projects", () => {
  const model = bupaProjectScenario({ budgetTotal: "2.9", okrKeyResult: "Achieve 34.7% ROI with 91% delivery predictability", okrProgress: 25, deliverablesDone: 3, deliverablesTotal: 13 });
  assert.equal(model.investment, 2_900_000);
  assert.equal(model.capex + model.opex + model.contingency, model.investment);
  assert.ok(Math.abs((model.totalBenefit / model.investment - 1) * 100 - model.roi) < 1e-9);
  assert.ok(Math.abs(-model.investment + [1, 2, 3].reduce((s, year) => s + model.annualNetBenefit / (1 + model.irr / 100) ** year, 0)) < 0.01);
  assert.equal(model.progress, 23);
  assert.ok(model.spent > 0 && model.spent < model.investment);
  assert.ok(model.paybackMonths > 0 && model.paybackMonths < 36);
  assert.equal(normalizeProjectBudget({ budgetTotal: "2.9", budgetUnit: "GBP m" }).total, model.investment);
});

test("Bupa demo rejects incomplete economics instead of silently filling zero", () => {
  assert.throws(() => bupaProjectScenario({ budgetTotal: "", okrKeyResult: "", okrProgress: 0, deliverablesDone: 0, deliverablesTotal: 1 }));
});

test("Bupa service metrics have numeric baselines and appropriate improvement direction", () => {
  assert.equal(cleanBupaName("Proposed — Member service"), "Member service");
  const time = bupaServiceMetric("Not measured — Pre-authorisation turnaround time")!;
  assert.equal(time.unit, "hours");
  assert.ok(time.prior > time.current && time.current > time.target);
  assert.equal(bupaServiceMetric("Operating profit — standalone Bupa Global not separately disclosed"), null);
  assert.equal(bupaServiceMetric("Annual net operating benefit"), null);
  assert.equal(cleanBupaName("Delivery service — Proposed — Care coordination"), "Delivery service — Care coordination");
  assert.equal(cleanBupaName("MODELED SCENARIO — Care queue backlog"), "Care queue backlog");
  assert.equal(cleanBupaServiceCopy("Synthetic planning signal; not observed production telemetry. Queue depth growing."), "Queue depth growing.");
  const availability = bupaServiceMetric("Not measured — Digital care service availability objective")!;
  assert.ok(availability.current < availability.target);
});
