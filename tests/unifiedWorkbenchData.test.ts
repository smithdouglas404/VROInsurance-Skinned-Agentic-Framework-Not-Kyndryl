import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildUnifiedWorkbenchData, caseStatusLabel, formatCaseInvestment, formatProjectBudget, projectStatusLabel,
  type WorkbenchSourceRecords,
} from "../shared/unifiedWorkbench";

const records = (): WorkbenchSourceRecords => ({
  divisions: [{ id: "div-pc", name: "Property-Casualty" }],
  streams: [{ id: "vs-1", name: "Claims-to-Settlement", description: "Claims from intake to settlement. More text.", valueProposition: "Short", owner: "Claims Office" }],
  projects: [
    { id: "p-1", name: "Claims triage", status: "active", valueStatus: "on-track", divisionId: "div-pc", valueStreamId: "vs-1", budgetTotal: "5.5", budgetUnit: "€M", okrProgress: 50, predictability: "82" },
    { id: "p-2", name: "Surge routing", status: "at-risk", divisionId: "div-pc", valueStreamId: "vs-1", budgetTotal: "4.8", budgetUnit: "€m" },
    { id: "p-3", name: "Unlinked work", status: "planning", divisionId: null, valueStreamId: null },
  ],
  cases: [
    { id: "c-1", name: "Claims triage case", status: "approved", governanceStage: "Execution", investment: "5500000", linkedProjects: ["p-1"], sponsor: "Claims sponsor" },
    { id: "c-2", name: "Surge routing", status: "review", governanceStage: "Investment Committee", investment: "€ 1.5M", linkedProjects: ["Surge routing"] },
    { id: "c-3", name: "New idea", status: "draft", governanceStage: "Opportunity assessment", investment: "EUR 3200000", divisionName: "Life/Health" },
  ],
  lifecycles: [{ businessCaseId: "c-3", stage: "draft", projectId: null, decisionCount: 0 }],
  kpis: [
    { id: "k-1", name: "Cycle time", projectId: "p-1", currentValue: "12", targetValue: "10", unit: "days", improvementDirection: "lower", reportingPeriod: "Q3", dataSource: "Claims timestamps — extract" },
    { id: "k-2", name: "Quality", projectId: null, currentValue: "99", targetValue: "98", unit: "%", improvementDirection: "higher" },
  ],
  activeSkills: [{ skillId: "benefit-assurance", name: "Value realization assurance", description: "Trace measures.", version: 1, triggers: ["measurement"] }],
});

test("formatting helpers keep source amounts without inventing values", () => {
  assert.equal(formatProjectBudget("24.3", "€m"), "€24.3M");
  assert.equal(formatProjectBudget(null, "€m"), undefined);
  assert.equal(formatCaseInvestment("4400000"), "€4.4M");
  assert.equal(formatCaseInvestment("EUR 4500000"), "€4.5M");
  assert.equal(formatCaseInvestment("€ 1.5M"), "€1.5M");
  assert.equal(projectStatusLabel("active", "behind"), "Active · behind");
  assert.equal(projectStatusLabel("at-risk"), "At Risk");
  assert.equal(caseStatusLabel("review", "Investment Committee"), "In review · Investment Committee");
});

test("projects link to cases only through saved IDs, exact names or lifecycle conversion", () => {
  const data = buildUnifiedWorkbenchData(records());
  const triage = data.journeys.find((j) => j.id === "p-1")!;
  assert.equal(triage.businessCase?.status, "Approved");
  assert.equal(triage.sponsor, "Claims sponsor");
  assert.equal(triage.fundingApproved, true);
  assert.equal(triage.opportunity, undefined, "no opportunity is inferred without an intake record");
  assert.equal(triage.project?.budget, "€5.5M");
  assert.deepEqual(triage.measures?.map((m) => m.value), ["50%", "82%"]);
  assert.equal(data.journeys.find((j) => j.id === "p-2")!.businessCase?.status, "In review · Investment Committee");
  const unlinked = data.journeys.find((j) => j.id === "p-3")!;
  assert.equal(unlinked.businessCase, undefined);
  assert.equal(unlinked.stream, "Value stream not assigned");
});

test("opportunity-stage cases become opportunity-only journeys", () => {
  const data = buildUnifiedWorkbenchData(records());
  const idea = data.journeys.find((j) => j.id === "c-3")!;
  assert.equal(idea.opportunity?.status, "Draft");
  assert.equal(idea.businessCase, undefined);
  assert.equal(idea.project, undefined);
  assert.equal(idea.opportunityInputs?.indicativeInvestment, "€3.2M");
  assert.equal(data.journeys.filter((j) => j.id.startsWith("c-")).length, 1, "linked cases are not duplicated");
  assert.equal(data.stageCounts.discover, "1 opportunities");
  assert.equal(data.stageCounts.plan, "2 cases");
  assert.equal(data.reviewCount, 2);
});

test("streams, KPIs, skills and the agent insight come from records", () => {
  const data = buildUnifiedWorkbenchData(records());
  assert.equal(data.streams[0].proposition, "Claims from intake to settlement. More text.");
  assert.equal(data.streams[0].summary, "Claims from intake to settlement.");
  assert.deepEqual(data.streams[0].health, { label: "Needs attention", tone: "pending" });
  assert.equal(data.kpis[0].name, "Cycle time");
  assert.equal(data.kpis[0].status, "Off track");
  assert.equal(data.kpis[0].interpretation, "2 days above target");
  assert.equal(data.kpis[0].source, "Claims timestamps");
  assert.equal(data.kpis[1].status, "On track");
  assert.equal(data.kpis[1].level, "Enterprise");
  assert.deepEqual(data.skills[0].slice(0, 3), ["Value realization assurance", "Trace measures.", "Measure · Benefit lifecycle"]);
  assert.deepEqual(data.insight, { journeyId: "p-2", title: "Surge routing", status: "At Risk", stream: "Claims-to-Settlement" });
  assert.equal(data.source, "tenant");
});
