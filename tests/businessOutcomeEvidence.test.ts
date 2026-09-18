import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getCustomerDriverCard,
  getGoalEvidenceCard,
} from "../server/businessOutcomeEvidence.ts";
import { PACIFIC_RETURN_CONFIG_ID } from "../shared/pacificLifeProjectReturns.ts";

test("goal evidence reconciles key results, objectives, and the equal-weight headline", () => {
  const card = getGoalEvidenceCard([
    {
      id: "objective-a",
      objective: "Improve service",
      configId: "tenant-a",
      dataSource: "Service scorecard",
      dataSourceUrl: "https://evidence.example/service",
      keyResults: [
        { id: "a1", description: "Halfway", baselineValue: "0", currentValue: "5", targetValue: "10", unit: "requests" },
        { id: "a2", description: "Saved progress", currentValue: null, targetValue: "100", progress: "80", unit: "%" },
        { id: "a3", description: "Unmeasured", currentValue: null, targetValue: null, progress: null },
      ],
    },
    {
      id: "objective-b",
      objective: "Complete migration",
      configId: "tenant-a",
      keyResults: [
        { id: "b1", baselineValue: "25", currentValue: "50", targetValue: "50", unit: "systems" },
      ],
    },
  ], "tenant-a");

  assert.equal(card.rows[0].value, "65%");
  assert.equal(card.rows[1].value, "100%");
  assert.equal(card.value, "82.5%");
  assert.equal(card.calculation?.substitution, "(65% + 100%) ÷ 2 = 82.5%");
  assert.match(card.rows[0].children?.[1].calculation?.formula || "", /Recorded key-result progress/);
  assert.equal(card.rows[0].children?.[2].value, "Excluded — missing evidence");
  assert.equal(card.breakdown.find((item) => item.label === "Objectives included")?.value, "2");
});

test("normalization handles zero targets, lower-is-better, and equal endpoints without division by zero", () => {
  const card = getGoalEvidenceCard([{
    id: "objective",
    configId: "tenant-zero",
    keyResults: [
      { id: "lower", description: "Lower is better", baselineValue: "10", currentValue: "5", targetValue: "0" },
      { id: "at-zero", description: "At zero target", baselineValue: "0", currentValue: "0", targetValue: "0" },
      { id: "off-zero", description: "Off zero target", baselineValue: "0", currentValue: "1", targetValue: "0" },
    ],
  }], "tenant-zero");

  assert.deepEqual(card.rows[0].children?.map((row) => row.value), ["50%", "100%", "0%"]);
  assert.match(card.rows[0].children?.[0].calculation?.substitution || "", /10 − 10|5 − 10/);
  assert.match(card.rows[0].children?.[1].calculation?.formula || "", /Baseline = target/);
  assert.equal(card.rows[0].children?.[2].calculation?.inputs.at(-1)?.value, "0%");
});

test("identical progress is retained only when the recorded inputs genuinely produce it and sources stay scoped", () => {
  const card = getGoalEvidenceCard([{
    id: "same",
    configId: "tenant/scope",
    dataSource: "Objective evidence",
    dataSourceUrl: "https://evidence.example/objective",
    keyResults: [
      { id: "one", baselineValue: "0", currentValue: "4", targetValue: "8" },
      { id: "two", baselineValue: "20", currentValue: "30", targetValue: "40", dataSource: "KR ledger", dataSourceUrl: "https://evidence.example/kr" },
      { id: "different", baselineValue: "0", currentValue: "6", targetValue: "8" },
    ],
  }, {
    id: "wrong-tenant",
    configId: "another",
    keyResults: [{ id: "leak", baselineValue: "0", currentValue: "100", targetValue: "100" }],
  }], "tenant/scope");

  assert.deepEqual(card.rows[0].children?.map((row) => row.value), ["50%", "50%", "75%"]);
  assert.equal(card.rows.length, 1);
  assert.equal(card.rows[0].href, "/dashboard/okr?configId=tenant%2Fscope&okr=same");
  assert.equal(card.rows[0].children?.[0].source?.href, "https://evidence.example/objective");
  assert.equal(card.rows[0].children?.[1].source?.href, "https://evidence.example/kr");
});

test("Pacific customer card sums only compatible customer-service volumes with Year 1 ramps", () => {
  const prefix = `${PACIFIC_RETURN_CONFIG_ID}-`;
  const card = getCustomerDriverCard([
    {
      id: `${prefix}DIV-RE-segproj-2`,
      name: "Re client service",
      budgetTotal: "10",
      configId: PACIFIC_RETURN_CONFIG_ID,
    },
    {
      id: `${prefix}PROJ-CM-002`,
      name: "Consumer service search",
      budgetTotal: "10",
      configId: PACIFIC_RETURN_CONFIG_ID,
    },
    {
      id: `${prefix}PROJ-RE-001`,
      name: "Internal underwriting",
      budgetTotal: "10",
      configId: PACIFIC_RETURN_CONFIG_ID,
    },
    {
      id: `${prefix}PROJ-CORP-002`,
      name: "Back office",
      budgetTotal: "10",
      configId: "wrong-tenant",
    },
  ], PACIFIC_RETURN_CONFIG_ID);

  assert.ok(card);
  assert.equal(card.value, "397,500");
  assert.equal(card.valueLabel, "annual Year 1 service interactions improved");
  assert.deepEqual(card.rows.map((row) => row.value), [
    "37,500 service interactions",
    "360,000 service interactions",
  ]);
  assert.equal(card.breakdown.find((item) => item.label === "Full run-rate annual volume")?.value, "1,050,000");
  assert.equal(card.calculation?.substitution, "37,500 + 360,000 = 397,500 service interactions");
  const text = JSON.stringify(card);
  assert.doesNotMatch(text, /underwriting hours|annual contract bundle|USD|policies|customers/i);
  assert.equal(card.rows[0].href, `/project/${encodeURIComponent(`${prefix}DIV-RE-segproj-2`)}`);
  assert.equal(getCustomerDriverCard([], "not-pacific"), null);
  assert.equal(getCustomerDriverCard([{
    id: `${prefix}PROJ-CM-002`,
    budgetTotal: "10",
    configId: "wrong-tenant",
  }], PACIFIC_RETURN_CONFIG_ID), null);
});