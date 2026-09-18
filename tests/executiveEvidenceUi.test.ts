import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const ui = readFileSync(
  path.resolve(here, "../client/src/components/AIExecutiveInsights.tsx"),
  "utf8",
);
const sidebar = readFileSync(
  path.resolve(here, "../client/src/components/AgentSidebar.tsx"),
  "utf8",
);
const drilldown = readFileSync(
  path.resolve(here, "../client/src/components/DrillDownDrawer.tsx"),
  "utf8",
);

test("executive evidence cards retain source links without qualification clutter", () => {
  assert.match(ui, /ExecutiveSourceCitations/);
  assert.match(ui, /source\.url/);
  assert.match(ui, /source\.label/);
  assert.doesNotMatch(ui, /\{source\.freshness\}/);
  assert.doesNotMatch(ui, /not an asserted incident/);
  assert.doesNotMatch(ui, /not a forecast/);
  assert.doesNotMatch(ui, /Grounded intelligence/);
  assert.doesNotMatch(ui, /Proposal ·/);
});

test("executive presentation keeps the complete server narrative without shortening it", () => {
  assert.match(ui, /\{insights\.headline\}/);
  assert.match(ui, /\{insights\.healthSummary\}/);
  assert.doesNotMatch(ui, /presentExecutiveCopy/);
  assert.doesNotMatch(ui, /figure unavailable in supplied evidence/);
});

test("global navigation and drilldowns omit legacy simulation warnings", () => {
  assert.doesNotMatch(sidebar, /sidebar-simulation-disclosure/);
  assert.doesNotMatch(drilldown, /drilldown-provenance/);
  assert.doesNotMatch(drilldown, /registry-provenance/);
});

test("executive evidence cards use stable evidence keys rather than refresh indexes", () => {
  assert.match(ui, /risk\.evidenceId \|\|/);
  assert.match(ui, /opp\.evidenceId \|\|/);
  assert.match(ui, /complete-executive-copy-v3/);
});