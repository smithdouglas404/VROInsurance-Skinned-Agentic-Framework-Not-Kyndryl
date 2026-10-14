import test from "node:test";
import assert from "node:assert/strict";
import { buildNexteraPlanningCase, planningKpiCurrent } from "../shared/nexteraPlanningData";

test("planning finance is reproducible and reconciles to its stored cash flows", () => {
  const model = buildNexteraPlanningCase("FPL AI operations copilot", 4.2);
  assert.deepEqual(model, buildNexteraPlanningCase("FPL AI operations copilot", 4.2));
  assert.ok(Math.abs(model.capex + model.deliveryOpex + model.contingency - 4.2) < 0.0001);
  const npv = model.cashFlows.reduce((sum, cash, year) => sum + cash / 1.08 ** year, 0);
  assert.ok(Math.abs(npv - model.npv) < 0.001);
  assert.ok(model.roi > 0);
  assert.ok(Math.abs(model.cashFlows.reduce((sum, cash, year) => sum + cash / (1 + model.irr / 100) ** year, 0)) < 0.001);
});

test("mandatory environmental work may have negative financial returns", () => {
  assert.ok(buildNexteraPlanningCase("Environmental stewardship", 75.2).roi < 0);
  assert.throws(() => buildNexteraPlanningCase("Invalid", 0));
});

test("KPI interpolation preserves direction and bounded progress", () => {
  assert.equal(planningKpiCurrent(100, 50, 0.6), "70");
  assert.equal(planningKpiCurrent(0, 100, 2), "100");
  assert.equal(planningKpiCurrent(100, 50, -1), "100");
});
