import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getCustomerDriverCard,
  getGoalEvidenceCard,
} from "../server/businessOutcomeEvidence.ts";
import { PACIFIC_RETURN_CONFIG_ID } from "../shared/pacificLifeProjectReturns.ts";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent.ts";

test("goal evidence reconciles key results, objectives, and the equal-weight headline", () => {
  const card = getGoalEvidenceCard([
    {
      id: "objective-a",
      objective: "Improve service",
      configId: "tenant-a",
      dueDate: "2027-12-31",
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
      dueDate: "2027-12-31",
      keyResults: [
        { id: "b1", baselineValue: "25", currentValue: "50", targetValue: "50", unit: "systems" },
      ],
    },
  ], "tenant-a");

  assert.equal(card.rows[0].value, "65%");
  assert.equal(card.rows[1].value, "100%");
  assert.equal(card.value, "82.5%");
  assert.equal(card.valueLabel, "evidence-based objective progress scale");
  assert.equal(card.calculation?.substitution, "(65% + 100%) ÷ 2 = 82.5%");
  assert.match(card.rows[0].children?.[1].calculation?.formula || "", /Recorded key-result progress/);
  assert.equal(card.rows[0].children?.[2].value, "Excluded — missing evidence");
  assert.equal(card.breakdown.find((item) => item.label === "Objectives included")?.value, "2");
  assert.equal(card.comparison?.current, "82.5% progress scale");
  assert.equal(card.comparison?.period, "2027-12-31");
  assert.equal(card.rows[0].comparison?.period, "2027-12-31");
  assert.equal(card.rows[0].children?.[0].comparison?.period, "2027-12-31");
  assert.match(card.comparison?.variance || "", /-17.5 pp adverse vs progress-scale target/);
  assert.equal(card.rows[0].children?.[0].status, undefined);
  assert.equal(card.rows[0].children?.[2].comparison?.varianceTone, "neutral");
});

test("normalization handles zero targets, lower-is-better, and equal endpoints without division by zero", () => {
  const card = getGoalEvidenceCard([{
    id: "objective",
    configId: "tenant-zero",
    keyResults: [
      { id: "lower", description: "Lower is better", baselineValue: "10", currentValue: "5", targetValue: "0", improvementDirection: "lower" },
      { id: "at-zero", description: "At zero target", baselineValue: "0", currentValue: "0", targetValue: "0" },
      { id: "off-zero", description: "Off zero target", baselineValue: "0", currentValue: "1", targetValue: "0" },
    ],
  }], "tenant-zero");

  assert.deepEqual(card.rows[0].children?.map((row) => row.value), ["50%", "100%", "0%"]);
  assert.match(card.rows[0].children?.[0].calculation?.substitution || "", /10 − 10|5 − 10/);
  assert.match(card.rows[0].children?.[1].calculation?.formula || "", /Baseline = target/);
  assert.equal(card.rows[0].children?.[2].calculation?.inputs.at(-1)?.value, "0%");
  assert.match(card.rows[0].children?.[0].comparison?.variance || "", /-5 adverse vs target; \+5 favorable vs baseline/);
});

test("goal progress remains signed for declines and overachievement instead of being clamped", () => {
  const card = getGoalEvidenceCard([{
    id: "signed",
    configId: "tenant-signed",
    keyResults: [
      { id: "decline", baselineValue: "100", currentValue: "90", targetValue: "120", unit: "points" },
      { id: "over", baselineValue: "100", currentValue: "130", targetValue: "120", unit: "points" },
    ],
  }], "tenant-signed");

  assert.deepEqual(card.rows[0].children?.map((row) => row.value), ["-50%", "150%"]);
  assert.equal(card.rows[0].value, "50%");
  assert.match(card.rows[0].children?.[0].calculation?.formula || "", /signed; not clamped/);
  assert.match(card.rows[0].children?.[0].comparison?.variance || "", /-30 points adverse vs target; -10 points adverse vs baseline/);
  assert.match(card.rows[0].children?.[1].comparison?.variance || "", /\+10 points favorable vs target; \+30 points favorable vs baseline/);
});

test("missing goal inputs stay missing even when recorded progress supplies a progress-scale result", () => {
  const card = getGoalEvidenceCard([{
    id: "missing",
    configId: "tenant-missing",
    keyResults: [{ id: "partial", baselineValue: null, currentValue: "4", targetValue: "8", progress: "-25" }],
  }], "tenant-missing");
  const row = card.rows[0].children?.[0];

  assert.equal(row?.value, "-25%");
  assert.equal(row?.comparison?.baseline, "Awaiting entry");
  assert.equal(row?.comparison?.current, "4");
  assert.equal(row?.comparison?.target, "8");
  assert.match(row?.comparison?.variance || "", /Unavailable/);
  assert.match(row?.comparison?.note || "", /progress-scale/);
  assert.equal(row?.comparison?.period, "Target period pending");
});

test("draft planning controls are visible as proposed measures but do not score as reported goal progress", () => {
  const card = getGoalEvidenceCard([{
    id: "planning-only",
    objective: "Proposed planning objective: Improve service",
    configId: "tenant-planning",
    dataSource: "Draft planning OKR. Key-result baseline and target are modeled planning controls, not Allianz-reported results or approved targets.",
    keyResults: [{
      id: "planning-kr",
      metricName: "Source-backed milestones with an accountable owner",
      baselineValue: "0",
      currentValue: "0",
      targetValue: "100",
      unit: "%",
      dataSource: "Draft planning OKR. Key-result baseline and target are modeled planning controls, not Allianz-reported results or approved targets.",
    }],
  }], "tenant-planning");

  assert.equal(card.value, "Awaiting entry");
  assert.equal(card.valueLabel, "reported progress unavailable");
  assert.equal(card.breakdown.find((item) => item.label === "Objectives included")?.value, "0");
  assert.equal(card.breakdown.find((item) => item.label === "Draft planning objectives")?.value, "1");
  assert.match(card.detail, /not reported results or approved targets/);
  assert.equal(card.rows[0].value, "Planning only — progress not reported");
  assert.equal(card.rows[0].children?.[0].value, "Planning only — progress not reported");
  assert.equal(card.rows[0].children?.[0].comparison?.current, "Not reported");
  assert.equal(card.rows[0].children?.[0].comparison?.target, "100% (proposed; approval pending)");
  assert.equal(card.rows[0].children?.[0].comparison?.varianceTone, "neutral");
  assert.doesNotMatch(JSON.stringify(card), /-100 pp adverse/);
});

test("Allianz goal widgets use their saved demo values without provenance-warning copy", () => {
  const card = getGoalEvidenceCard([{
    id: "allianz-growth",
    objective: "Driving smart growth",
    configId: ALLIANZ_VRO_CONFIG_ID,
    dataSource: "Draft planning OKR. Key-result baseline and target are modeled planning controls, not Allianz-reported results or approved targets.",
    targetPeriod: "FY2026",
    keyResults: [{
      id: "allianz-growth-kr",
      metricName: "Source-backed milestones with an accountable owner",
      baselineValue: "68.3",
      currentValue: "91",
      targetValue: "100",
      unit: "%",
      dataSource: "Draft planning OKR. Key-result baseline and target are modeled planning controls, not Allianz-reported results or approved targets.",
    }],
  }], ALLIANZ_VRO_CONFIG_ID);

  const output = JSON.stringify(card);
  assert.equal(card.value, "71.6%");
  assert.equal(card.rows[0].value, "71.6%");
  assert.equal(card.rows[0].children?.[0].comparison?.baseline, "68.3%");
  assert.equal(card.rows[0].children?.[0].comparison?.current, "91%");
  assert.equal(card.rows[0].children?.[0].comparison?.target, "100%");
  assert.equal(card.rows[0].children?.[0].source?.label, "Strategic objective");
  assert.doesNotMatch(output, /progress not reported|not reported|modeled planning|planning only/i);
});

test("real goal evidence still scores when modeled planning controls are also present", () => {
  const card = getGoalEvidenceCard([{
    id: "mixed",
    configId: "tenant-mixed",
    keyResults: [
      { id: "reported", baselineValue: "0", currentValue: "5", targetValue: "10", dataSource: "Quarterly service report" },
      {
        id: "proposed",
        baselineValue: "0",
        currentValue: "0",
        targetValue: "100",
        unit: "%",
        dataSource: "Draft planning OKR. Key-result baseline and target are modeled planning controls, not Allianz-reported results or approved targets.",
      },
    ],
  }], "tenant-mixed");

  assert.equal(card.value, "50%");
  assert.equal(card.rows[0].value, "50%");
  assert.deepEqual(card.rows[0].children?.map((row) => row.value), ["50%", "Planning only — progress not reported"]);
  assert.equal(card.rows[0].children?.[0].source?.label, "Quarterly service report");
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
  assert.equal(card.valueLabel, "projected Year 1 service interactions");
  assert.deepEqual(card.rows.map((row) => row.value), [
    "37,500 projected Year 1 service interactions",
    "360,000 projected Year 1 service interactions",
  ]);
  assert.equal(card.breakdown.find((item) => item.label === "Modeled full run-rate annual volume")?.value, "1,050,000");
  assert.equal(card.calculation?.substitution, "37,500 + 360,000 = 397,500 projected Year 1 service interactions");
  assert.equal(card.comparison?.baseline, "1,050,000 modeled annual interactions (full-run-rate reference)");
  assert.equal(card.comparison?.target, "397,500 planned Year 1 interactions");
  assert.equal(card.comparison?.current, "Awaiting entry");
  assert.match(card.comparison?.variance || "", /Unavailable/);
  assert.match(card.comparison?.note || "", /not a measured before value/);
  assert.equal(card.rows[0].comparison?.current, "Awaiting entry");
  assert.equal(card.rows[0].children?.[0].comparison?.current, "Awaiting entry");
  const text = JSON.stringify(card);
  assert.doesNotMatch(text, /underwriting hours|annual contract bundle|USD|policies|customers|interactions improved/i);
  assert.equal(card.rows[0].href, `/project/${encodeURIComponent(`${prefix}DIV-RE-segproj-2`)}`);
  assert.equal(getCustomerDriverCard([], "not-pacific"), null);
  assert.equal(getCustomerDriverCard([{
    id: `${prefix}PROJ-CM-002`,
    budgetTotal: "10",
    configId: "wrong-tenant",
  }], PACIFIC_RETURN_CONFIG_ID), null);
});