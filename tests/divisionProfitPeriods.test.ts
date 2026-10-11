import test from "node:test";
import assert from "node:assert/strict";
import { divisionProfitMetricLabel, resolveDivisionProfitPeriods } from "../shared/divisionProfitPeriods";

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

test("preserves a reported CER growth rate and labels Bupa's underlying profit basis", () => {
  const periods = resolveDivisionProfitPeriods({
    profit2023: null,
    profit2024: 422,
    profit2025: 463,
    changePercent: 10,
    useFY2025Actual: true,
    useReportedChangePercent: true,
  });

  assert.equal(periods.changePercent, 10);
  assert.equal(
    divisionProfitMetricLabel("Bupa Group Annual Report 2025, printed p.15"),
    "underlying profit (non-GAAP), GBP millions",
  );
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