import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateTenantOnboardingSnapshot,
  type TenantOnboardingSnapshot,
} from "../server/onboardingCompleteness";

const completeSnapshot = (): TenantOnboardingSnapshot => ({
  configExists: true,
  governanceDataDefined: true,
  ocmDataDefined: true,
  corporateProblems: [],
  divisionCount: 4,
  leafDivisionProblems: [],
  projectCount: 12,
  projectProblems: [],
  featureProblems: [],
  storyProblems: [],
  sprintCount: 5,
  sprintProblems: 0,
  companyOkrCount: 5,
  companyOkrProblems: [],
  interventionCount: 100,
  hierarchyCounts: { portfolios: 1, valueStreams: 3, arts: 3, teams: 6 },
  hierarchyProblems: [],
});

test("onboarding completeness accepts a snapshot at every hard floor", () => {
  assert.deepEqual(validateTenantOnboardingSnapshot(completeSnapshot()), []);
});

test("onboarding completeness reports all failed global prerequisites", () => {
  const snapshot = completeSnapshot();
  snapshot.governanceDataDefined = false;
  snapshot.ocmDataDefined = false;
  snapshot.sprintCount = 4;
  snapshot.companyOkrCount = 4;
  snapshot.interventionCount = 99;
  snapshot.hierarchyCounts.valueStreams = 0;

  const problems = validateTenantOnboardingSnapshot(snapshot);
  assert.ok(problems.some((p) => p.includes("governanceData")));
  assert.ok(problems.some((p) => p.includes("ocmData")));
  assert.ok(problems.some((p) => p.includes("sprints: 4")));
  assert.ok(problems.some((p) => p.includes("company OKRs: 4")));
  assert.ok(problems.some((p) => p.includes("interventions: 99")));
  assert.ok(problems.some((p) => p.includes("valueStreams: 0")));
});

test("onboarding completeness preserves concise entity-level SQL findings", () => {
  const snapshot = completeSnapshot();
  snapshot.projectProblems = ["project p-1: features <3", "project p-2: active project has no complete risk"];
  snapshot.storyProblems = ["story s-1: complete matching tasks <2"];

  assert.deepEqual(validateTenantOnboardingSnapshot(snapshot), [
    "project p-1: features <3",
    "project p-2: active project has no complete risk",
    "story s-1: complete matching tasks <2",
  ]);
});