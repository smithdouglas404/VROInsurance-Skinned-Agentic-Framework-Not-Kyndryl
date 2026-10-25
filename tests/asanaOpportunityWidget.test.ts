import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AsanaOpportunityIntake } from "../client/src/components/value/AsanaOpportunityIntake";

globalThis.React = React;
function render(canEdit: boolean, tasks: unknown[]) {
  const query = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity } } });
  query.setQueryData(["/api/vro/asana/intake", "company-1"], { project: { name: "Intake" }, tasks });
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client: query },
    React.createElement(AsanaOpportunityIntake, { companyId: "company-1", canEdit,
      onReview: () => undefined, onOpen: () => undefined })));
  query.clear();
  return html;
}
const task = { taskGid: "1234567890", name: "Claims handoff", url: "https://app.asana.com/task",
  fields: { segmentName: "Segment A", opportunityType: "efficiency" }, issues: [], isTemplate: false, caseId: null };
test("editable intake offers review and separates import from planning sync and approval authority", () => {
  const html = render(true, [task]);
  assert.match(html, /Review intake/);
  assert.match(html, /Discussion does not replace human approval/);
  assert.match(html, /Later planning edits use the synchronization and human-review controls/);
  assert.match(html, /Approvals, official stages and actuals remain controlled by VRO/);
  assert.match(html, /noopener noreferrer/);
});
test("viewers cannot import and an imported task points to its one existing opportunity", () => {
  assert.doesNotMatch(render(false, [task]), /Review intake/);
  const linked = render(true, [{ ...task, caseId: "case-1" }]);
  assert.match(linked, /Open linked opportunity/);
  assert.doesNotMatch(linked, /Review intake/);
});
test("missing required fields block review and a template is not shown as a submission", () => {
  const missing = render(true, [{ ...task, issues: ["business segment"] }]);
  assert.match(missing, /Complete in Asana: business segment/);
  assert.match(missing, /disabled=""/);
  const template = render(true, [{ ...task, isTemplate: true }]);
  assert.match(template, /Open the template in Asana/);
  assert.match(template, /No submissions yet/);
  assert.doesNotMatch(template, /Review intake/);
});
