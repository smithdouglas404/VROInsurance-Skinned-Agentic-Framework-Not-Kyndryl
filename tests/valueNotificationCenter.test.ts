import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { ValueNotificationCenter } from "../client/src/components/ValueNotificationCenter";
import { createValueOperations, type ValueOperationsReply, type ValueReview } from "../shared/valueOperations";

function replyFor(actorId: string, role: string, dueAt: string): ValueOperationsReply {
  const state = createValueOperations("tenant-notification-test");
  const review: ValueReview = {
    id: "review-overdue", caseId: "case-overdue", kind: "recommendation", status: "pending",
    caseVersion: 2, revision: 1, sender: "Value office", recipient: "assigned-editor", recipientRole: "editor",
    at: "2026-10-01T12:00:00.000Z", dueAt, title: "Review the value recovery plan", notes: "Check the next owner update.",
    snapshot: {} as ValueReview["snapshot"], sourceEventId: "event-overdue", decisions: [],
  };
  state.reviews.push(review);
  return {
    state, cases: [], projects: [], reviewers: [], demoPersonaModeEnabled: false, demoPersonas: [],
    activeDemoPersonaId: null, actorId, role, canEdit: false, canAdmin: role === "admin",
  } as unknown as ValueOperationsReply;
}

test("the Notification Center derives overdue assigned reviews from due dates without creating fake stored notices", () => {
  const dueAt = "2000-01-01T00:00:00.000Z";
  const html = renderToStaticMarkup(React.createElement(Router, { ssrPath: "/" },
    React.createElement(ValueNotificationCenter, { reply: replyFor("assigned-editor", "editor", dueAt), busy: false, onCommand: () => {} })));
  assert.ok(html.includes("Overdue reviews"));
  assert.ok(html.includes("Review the value recovery plan"));
  assert.ok(html.includes("Open review"));
  assert.ok(html.includes("case-overdue"));
  assert.ok(html.includes("No notifications recorded"), "derived overdue attention does not invent a sent-message history row");
});

test("overdue reviews are visible only to their assigned reviewer or a company Admin", () => {
  const dueAt = "2000-01-01T00:00:00.000Z";
  const otherEditor = renderToStaticMarkup(React.createElement(Router, { ssrPath: "/" },
    React.createElement(ValueNotificationCenter, { reply: replyFor("another-editor", "editor", dueAt), busy: false, onCommand: () => {} })));
  const admin = renderToStaticMarkup(React.createElement(Router, { ssrPath: "/" },
    React.createElement(ValueNotificationCenter, { reply: replyFor("workspace-admin", "admin", dueAt), busy: false, onCommand: () => {} })));
  assert.ok(!otherEditor.includes("Overdue reviews"));
  assert.ok(admin.includes("Overdue reviews"));
});
