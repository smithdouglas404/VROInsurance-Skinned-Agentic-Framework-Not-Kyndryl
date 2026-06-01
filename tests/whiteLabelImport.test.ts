// NO-AI white-label IMPORT endpoint regression tests.
//
// The import path (`POST /api/white-label/import`) onboards a company from a
// pre-built ResearchResult JSON WITHOUT spending any Replit AI credits — the
// intended workflow where the user's own Claude Code subscription produces the
// data and the app merely stores + applies it via
// `applyWhiteLabel(id, { skipAi: true })`.
//
// `validateImportPayload` is the gatekeeper: it rejects a malformed payload
// BEFORE a config row is created, mirroring the minimum `applyWhiteLabel`
// itself requires (companyName + non-empty divisions + projects). If it
// silently lets garbage through, the import would create an orphaned config or
// throw deep inside the executor.

import { test } from "node:test";
import assert from "node:assert/strict";

import { validateImportPayload } from "../server/whiteLabelWizard.ts";

const goodResearch = {
  companyName: "Acme Corp",
  divisions: [{ id: "d1", name: "Retail" }],
  projects: [{ id: "p1", name: "Modernization", divisionId: "d1" }],
};

test("validateImportPayload: accepts a minimal valid payload and returns the trimmed name", () => {
  const r = validateImportPayload({ research: goodResearch });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.companyName, "Acme Corp");
});

test("validateImportPayload: trims whitespace from the company name", () => {
  const r = validateImportPayload({ research: { ...goodResearch, companyName: "  Acme Corp  " } });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.companyName, "Acme Corp");
});

test("validateImportPayload: rejects a missing/non-object research blob", () => {
  for (const body of [undefined, {}, { research: null }, { research: "x" }, { research: [] }]) {
    const r = validateImportPayload(body as any);
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /research/);
  }
});

test("validateImportPayload: rejects an empty or non-string companyName", () => {
  for (const companyName of ["", "   ", 123, null, undefined]) {
    const r = validateImportPayload({ research: { ...goodResearch, companyName } });
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /companyName/);
  }
});

test("validateImportPayload: rejects missing or empty divisions", () => {
  for (const divisions of [undefined, [], "x", {}]) {
    const r = validateImportPayload({ research: { ...goodResearch, divisions } });
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /divisions/);
  }
});

test("validateImportPayload: rejects missing or empty projects", () => {
  for (const projects of [undefined, [], "x", {}]) {
    const r = validateImportPayload({ research: { ...goodResearch, projects } });
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /projects/);
  }
});
