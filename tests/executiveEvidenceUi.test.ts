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

test("executive evidence cards render source links, period/freshness, and proposal disclosure", () => {
  assert.match(ui, /ExecutiveSourceCitations/);
  assert.match(ui, /source\.url/);
  assert.match(ui, /source\.label/);
  assert.match(ui, /source\.freshness/);
  assert.match(ui, /not an asserted incident/);
  assert.match(ui, /not a forecast/);
});

test("executive evidence cards use stable evidence keys rather than refresh indexes", () => {
  assert.match(ui, /risk\.evidenceId \|\|/);
  assert.match(ui, /opp\.evidenceId \|\|/);
  assert.match(ui, /source-backed-executive-v2/);
});