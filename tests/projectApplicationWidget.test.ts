import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProjectApplicationGenerator } from "../client/src/components/value/ProjectApplicationGenerator";

function markup({ canEdit = true, unsavedChanges = false, status = "ready", chatId = "real-chat-id" } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  client.setQueryData(["/api/business-case-lifecycle/case-1/application", "tenant-1", 7], {
    configured: true, eligibility: null, brief: "The exact saved brief", requirementsHash: "a".repeat(64), version: 7,
    requirementsVersion: 2, embeddedPreviewAvailable: false,
    runs: [{ id: "run-1", status, chatId, createdAt: "2026-10-26T00:00:00Z", caseRevision: 3, requirementsVersion: 2,
      requirementsSnapshot: "Original saved brief", error: null }],
  });
  const result = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(ProjectApplicationGenerator, {
      caseId: "case-1", companyId: "tenant-1", canEdit, unsavedChanges, sourceVersion: 7,
    })));
  client.clear();
  return result;
}
test("generated use case opens the actual received workspace in a separate tab without an iframe", () => {
  const html = markup();
  assert.match(html, /Open in v0/);
  assert.match(html, /href="https:\/\/v0\.app\/chat\/real-chat-id"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /noopener noreferrer/);
  assert.match(html, /Original saved brief/);
  assert.doesNotMatch(html, /<iframe|isolated preview host|API_KEY/);
});
test("generation asks for exact-brief disclosure and explicit paid request confirmation", () => {
  const html = markup();
  assert.match(html, /The exact saved brief/);
  assert.match(html, /I approve sending/);
  assert.match(html, /paid generation/);
  assert.match(html, /disabled=""[^>]*>.*Update generated application/s);
});
test("read-only viewers do not receive generation controls", () => {
  const html = markup({ canEdit: false });
  assert.match(html, /An Editor or Admin/);
  assert.doesNotMatch(html, /type="checkbox"|Update generated application/);
});
test("unsaved planning edits explain why generation is blocked", () => {
  assert.match(markup({ unsavedChanges: true }), /Save your changes before generating/);
});
test("queued request without a real receipt never renders a fabricated workspace link", () => {
  const html = markup({ status: "queued", chatId: "" });
  assert.doesNotMatch(html, /href="https:\/\/v0\.app/);
  assert.match(html, /Queued/);
});
