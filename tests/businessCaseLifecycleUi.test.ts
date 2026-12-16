import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  businessCaseIntakeSchema,
  projectOpportunityValidationIssues,
} from "../shared/businessCaseLifecycle";

const lifecycleUi = readFileSync("client/src/components/BusinessCaseLifecycle.tsx", "utf8");
const assessmentUi = readFileSync("client/src/components/BusinessCaseAssessment.tsx", "utf8");

function validIntake() {
  return businessCaseIntakeSchema.parse({
    name: "Service operations improvement",
    problem: "Manual handling delays service and increases avoidable operating effort.",
    opportunityType: "efficiency",
    isRegulatory: false,
    intendedOutcome: "",
    sponsor: "",
    businessOwner: "",
    divisionId: "segment-1",
    portfolioId: null,
    valueStreamId: null,
    scope: "",
    alternatives: "",
    dependencies: "",
    risksAndMitigations: "",
    accountingType: "undecided",
    investment: null,
    currency: "EUR",
    documents: [],
    criteria: [
      { id: "fit", name: "Strategic fit", weight: 50, score: null, evidence: "" },
      { id: "economics", name: "Economics", weight: 50, score: null, evidence: "" },
    ],
    measures: [{
      id: "measure-1", objective: "", keyResult: "", kpi: "", category: "strategic",
      improvementDirection: "higher", baseline: 0, current: 0, target: 1, unit: "",
      period: "", targetDate: "", owner: "", cadence: "quarterly", formula: "",
    }],
    financials: null,
    skillBundle: [{
      skillId: "opportunity-discovery", version: "1.0", trigger: "After submission",
      dependsOn: [], responsibility: "Opportunity planning",
    }],
    existingProjectId: null,
    existingBenefitId: null,
  });
}

test("Opportunity UI enforces only its four required intake fields; estimates and evidence stay optional", () => {
  const opportunityEditor = lifecycleUi.slice(
    lifecycleUi.indexOf('<Card><CardHeader><CardTitle>Project Opportunity'),
    lifecycleUi.indexOf('<Card><CardHeader><CardTitle>Optional estimates and supporting information'),
  );
  for (const id of ["opportunity-title", "opportunity-description", "opportunity-segment", "opportunity-type"]) {
    assert.match(opportunityEditor, new RegExp(`id="${id}"[^>]*required`), `${id} remains a required input`);
  }
  assert.match(opportunityEditor, /This opportunity is regulatory in nature/,
    "regulatory applicability is a separate field from type");

  const intake = validIntake();
  assert.deepEqual(projectOpportunityValidationIssues(intake), []);
  assert.equal(intake.investment, null);
  assert.equal(intake.indicativeReturnEstimate, "");
  assert.equal(intake.valueRealizationStatement, "");
  assert.equal(intake.valueMetricIdeas, "");
  assert.deepEqual(intake.documents, []);
  assert.deepEqual(projectOpportunityValidationIssues({
    ...intake, name: "", problem: "", divisionId: "", opportunityType: null,
  }), [
    "Add an opportunity title.",
    "Add a basic description of at least 10 characters.",
    "Choose the business segment.",
    "Choose an opportunity type.",
  ]);
});

test("Business Case creation stays tied to API-eligible saved opportunities and preserves source identity and segment", () => {
  assert.match(lifecycleUi, /\/api\/business-case-lifecycle\/opportunities/,
    "eligibility continues to come from the existing lifecycle API");
  assert.match(lifecycleUi, /!opportunityChoices\.data\?\.opportunities\.some\(item => item\.id === selectedOpportunityId\)/,
    "creation remains disabled until a listed saved opportunity is selected");
  assert.match(lifecycleUi, /sourceOpportunityId:\s*selectedOpportunity\.id/);
  assert.match(lifecycleUi, /expectedOpportunityVersion:\s*selectedOpportunity\.version/);
  assert.match(lifecycleUi, /data-testid="business-case-source-segment"[^>]*disabled=\{form\.entryPoint === "business-case" && !!selectedOpportunityId\}/,
    "the selected source Opportunity's business segment is not silently changed");
  assert.match(lifecycleUi, /workbench \? unifiedWorkbenchRecordPath\("opportunity", lifecycle\.sourceOpportunityId\)/,
    "the V2 Business Case links back to its source Opportunity inside the V2 workbench");
  assert.match(lifecycleUi, /: `\/dashboard\?tab=opportunities&case=/,
    "the legacy Business Case retains its legacy Opportunity route");
  assert.match(lifecycleUi, /href=\{workbench \? "\/value-office\?tab=program" : `\/segment\/\$\{encodeURIComponent\(lifecycle\.intake\.divisionId\)\}`\}/,
    "V2 segment navigation stays in the workbench while legacy navigation remains available");
});

test("Investment, Go/No-Go and Stakeholders remain present while pipeline/AI sections remain optional views", () => {
  assert.match(lifecycleUi, /Investment criteria and measurement contract/);
  assert.match(lifecycleUi, /Stakeholder review/);
  assert.match(lifecycleUi, /Go \/ No-Go decision gates/);
  for (const tab of ["pipeline", "ai", "aiops"]) {
    assert.match(assessmentUi, new RegExp(`TabsTrigger value="${tab}"`),
      `${tab} stays an optional assessment tab`);
  }
});

test("Business Case empty state describes prospective work instead of in-flight projects", () => {
  assert.match(assessmentUi, /No prospective Business Cases are recorded yet/);
  assert.match(assessmentUi, /This screen is for proposed work, not in-flight delivery projects/);
  assert.doesNotMatch(assessmentUi, /pacifico-business-case-projects|business-case-projects/);
});
