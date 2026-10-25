import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { AsanaPlanningReviews, AsanaSyncControls, AsanaCaseLink } from "../client/src/components/value/AsanaPlanningSync";
import type { AsanaSyncReview } from "../shared/asanaOpportunitySync";
import type { BusinessCaseLifecycle } from "../shared/businessCaseLifecycle";

const companyId = "ui-verification";
const local = { name: "Opportunity", description: "Existing business problem.", segmentName: "Segment A",
  opportunityType: "efficiency", isRegulatory: false, investment: 50000, indicativeReturnEstimate: "",
  valueRealizationStatement: "", valueMetricIdeas: "", documents: [] } as const;
const review = { id: "review-1", caseId: "case-1", taskGid: "1234567890", caseVersion: 1,
  sourceFingerprint: "a".repeat(64), status: "pending", local, proposed: { ...local, investment: 60000 },
  conflicts: ["investment"], at: "2026-10-25T00:00:00Z", editable: true, view: "opportunities" } as unknown as AsanaSyncReview;
function render(component: React.ReactElement, reviews: AsanaSyncReview[] = [review], links: unknown[] = []) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["/api/vro/asana/sync", companyId], { settings: { enabled: true }, reviews, links });
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(Router, { ssrPath: "/" }, component)));
  client.clear(); return html;
}
test("only administrators see sync enable/pause controls", () => {
  assert.match(render(React.createElement(AsanaSyncControls, { companyId, canManage: true, canEdit: true })), /Pause sync/);
  const viewer = render(React.createElement(AsanaSyncControls, { companyId, canManage: false, canEdit: false }));
  assert.doesNotMatch(viewer, /Pause sync|Check changes/);
  assert.match(viewer, /Approvals, official stages and actuals remain controlled by VRO/);
});
test("planning reviews disclose old/new values and conflict, and open the real intake form", () => {
  const html = render(React.createElement(AsanaPlanningReviews, { companyId, canEdit: true }));
  assert.match(html, /Both systems changed/);
  assert.match(html, /50000/); assert.match(html, /60000/);
  assert.match(html, /tab=opportunities/);
  assert.match(html, /asanaReview=review-1/);
  assert.match(html, /Keeping VRO values will synchronize those planning fields back to Asana/);
  assert.match(html, /disabled=""/);
});
test("read-only users have no proposal rejection or apply controls", () => {
  const html = render(React.createElement(AsanaPlanningReviews, { companyId, canEdit: false }));
  assert.doesNotMatch(html, /Reject proposal|Review in the full/);
  assert.match(html, /Source evidence and contributor discussion/);
});
test("funded cases point to approved amendments, never direct baseline replacement", () => {
  const html = render(React.createElement(AsanaPlanningReviews, { companyId, canEdit: true }),
    [{ ...review, editable: false, view: "business-cases" }]);
  assert.match(html, /approved-amendment process/);
  assert.doesNotMatch(html, /Review in the full/);
});
const opportunity = { caseId: "case-1", version: 1, stage: "draft", decisions: [], intake: { entryPoint: "opportunity" } } as BusinessCaseLifecycle;
test("VRO-first opportunities offer an explicit counterpart action only to editors", () => {
  assert.match(render(React.createElement(AsanaCaseLink, { companyId, record: opportunity, canEdit: true })), /Create Asana counterpart/);
  assert.doesNotMatch(render(React.createElement(AsanaCaseLink, { companyId, record: opportunity, canEdit: false })), /Create Asana counterpart/);
});
test("an existing mapping displays its real source link, never another create action", () => {
  const html = render(React.createElement(AsanaCaseLink, { companyId, record: opportunity, canEdit: true }), [],
    [{ business_case_id: opportunity.caseId, task_gid: "1234567890", url: "https://app.asana.com/1/task/1234567890", sync_state: {} }]);
  assert.match(html, /Linked with Asana/); assert.match(html, /Open the planning source/);
  assert.doesNotMatch(html, /Create Asana counterpart/);
});
