import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("client/src/components/BusinessCaseLifecycle.tsx", "utf8");
const navigation = readFileSync("client/src/components/value/LifecycleWorkspaceNavigation.tsx", "utf8");
const shell = readFileSync("client/src/components/value/v2/UniversalValueWorkspaceV2.tsx", "utf8");
const styles = readFileSync("client/src/components/value/lifecycle-workspace.css", "utf8");

test("V2 records have full-width workspaces, collapsible record selection and all governed sections", () => {
  assert.match(source, /workbench \|\| view === "business-cases" \? "grid-cols-1"/);
  assert.match(source, /hidden=\{workbench && Boolean\(lifecycle\) && !showRecordPicker\}/);
  for (const tab of ["overview", "investment", "measures", "governance", "stakeholders", "skills", "evidence", "handoff", "history"]) {
    assert.ok(source.includes(`workspaceTab !== "${tab}"`), `${tab} content has its own panel`);
    assert.ok(navigation.includes(`["${tab}",`), `${tab} is reachable in navigation`);
  }
  assert.match(source, /setWorkspaceTab\("overview"\).*selectedId, editing/);
  assert.match(shell, /\["opportunities", "cases"\]\.includes\(activeNav\) \? "uv2-workspace--record"/);
  assert.match(styles, /\.uv2-workspace--record>aside\{display:none!important\}/);
});

test("Opportunity progressive capture preserves the minimal intake and existing persistence", () => {
  assert.match(source, /Progressive planning detail/);
  for (const field of ["sponsor", "businessOwner", "intendedOutcome", "scope", "alternatives", "dependencies", "risksAndMitigations"]) {
    assert.ok(source.includes(`["${field}",`));
  }
  assert.match(source, /\(workbench \|\| !earlyOpportunity\)/, "Opportunity can capture measures and the full confirmed Skill bundle");
  assert.match(source, /sourceOpportunityId:\s*selectedOpportunity\.id/);
  assert.match(source, /expectedOpportunityVersion:\s*selectedOpportunity\.version/);
});

test("Opportunity promotion preselects only a currently eligible source without bypassing human GO", () => {
  assert.match(source, /canCreateBusinessCaseFromOpportunity\(lifecycle\)/);
  assert.match(source, /opportunityChoices\.data\?\.opportunities\.some\(item => item\.id === lifecycle\.caseId\)/);
  assert.match(source, /sourceOpportunity=\$\{encodeURIComponent\(lifecycle\.caseId\)\}/);
  assert.match(source, /if \(sourceId && !source\)/);
  assert.match(source, /setSelectedOpportunityId\(source\.id\)/);
});

test("case handoff reuses persisted project type, BMAD and separate approval, not local preview state", () => {
  assert.match(source, /lifecycle\.stage === "converted" && lifecycle\.projectApproval && <ProductManagementProjectCard/);
  assert.match(source, /projectApprovalReviewId=\{selected\?\.projectApprovalReviewId\}/);
  assert.match(source, /A use case is a project type/);
  assert.doesNotMatch(source, /localStorage\.setItem/);
  assert.match(navigation, /Agent recommendations and stakeholder votes are not approvals/);
});

test("Skill evidence distinguishes current revision and financials do not imply realized value", () => {
  assert.match(source, /run\.inputRevision !== lifecycle\.revision \? " · Historical/);
  assert.match(source, /Run planning review/);
  assert.match(source, /These figures are not realized value/);
  assert.match(source, /calculateCaseFinancials\(financials\)/);
});
