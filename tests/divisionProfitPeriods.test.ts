import test from "node:test";
import assert from "node:assert/strict";
import { resolveDivisionProfitPeriods } from "../shared/divisionProfitPeriods";

test("uses a verified FY2025 actual and compares it with FY2024", () => {
  const periods = resolveDivisionProfitPeriods({
    profit2023: 713,
    profit2024: 875,
    profit2025: 878,
    changePercent: 22.7,
    useFY2025Actual: true,
  });

  assert.deepEqual(periods, {
    currentYear: 2025,
    currentProfit: 878,
    priorYear: 2024,
    priorProfit: 875,
    changePercent: 0.3,
  });
});

test("uses absolute prior-year loss for a source-reported turnaround", () => {
  const periods = resolveDivisionProfitPeriods({
    profit2023: -95,
    profit2024: -205,
    profit2025: 260,
    changePercent: null,
    useFY2025Actual: true,
  });

  assert.equal(periods.changePercent, 226.8);
});

test("does not use an unverified FY2025 field or overwrite FY2023/FY2024 display", () => {
  const periods = resolveDivisionProfitPeriods({
    profit2023: 100,
    profit2024: 125,
    profit2025: 150,
    changePercent: 25,
    useFY2025Actual: false,
  });

  assert.deepEqual(periods, {
    currentYear: 2024,
    currentProfit: 125,
    priorYear: 2023,
    priorProfit: 100,
    changePercent: 25,
  });
});