import { test } from "node:test";
import assert from "node:assert/strict";
import {
  summarizeTenantOnboardingQuality,
  validateTenantActivationSnapshot,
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

test("full-onboarding warnings are not returned as a full pass", () => {
  const incomplete = summarizeTenantOnboardingQuality([
    "company OKRs: 0, require >=5",
    "company OKRs: 0, require >=5",
    "leaf division PC-GSC: projects=1, require >=3",
  ]);
  assert.deepEqual(incomplete, {
    fullOnboardingComplete: false,
    fullOnboardingFindings: [
      "company OKRs: 0, require >=5",
      "leaf division PC-GSC: projects=1, require >=3",
    ],
  });
  assert.deepEqual(summarizeTenantOnboardingQuality([]), {
    fullOnboardingComplete: true,
    fullOnboardingFindings: [],
  });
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

test("activation permits incomplete optional density while preserving tenant boundaries", () => {
  const snapshot = completeSnapshot();
  snapshot.governanceDataDefined = false;
  snapshot.ocmDataDefined = false;
  snapshot.sprintCount = 0;
  snapshot.companyOkrCount = 0;
  snapshot.interventionCount = 0;
  snapshot.projectProblems = ["project p-1: features <3"];
  snapshot.companyOkrProblems = ["company OKR o-1: numeric complete key results <3"];
  snapshot.hierarchyProblems = ["intervention i-1: unassigned intervention lacks explicit scope"];

  assert.deepEqual(validateTenantActivationSnapshot(snapshot), []);
});

test("activation still blocks missing core rows and cross-tenant links", () => {
  const snapshot = completeSnapshot();
  snapshot.configExists = false;
  snapshot.divisionCount = 0;
  snapshot.projectCount = 0;
  snapshot.corporateProblems = [
    "company overview rows: 0, require exactly 1",
    "white-label config industry missing",
  ];
  snapshot.projectProblems = ["project p-1: division missing or cross-tenant"];
  snapshot.hierarchyProblems = ["intervention i-1: project missing/cross-tenant"];

  const problems = validateTenantActivationSnapshot(snapshot);
  assert.ok(problems.some((problem) => problem.includes("config does not exist")));
  assert.ok(problems.some((problem) => problem.includes("divisions: 0")));
  assert.ok(problems.some((problem) => problem.includes("projects: 0")));
  assert.ok(problems.some((problem) => problem.includes("company overview rows")));
  assert.ok(problems.some((problem) => problem.includes("cross-tenant")));
  assert.equal(problems.some((problem) => problem.includes("white-label config industry")), false);
});