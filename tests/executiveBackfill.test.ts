import { test } from "node:test";
import assert from "node:assert/strict";
import { isPlaceholderName } from "../server/documentGrounding";
import { deriveExecutivesFromLeadership } from "../server/executiveBackfill";

test("isPlaceholderName flags non-name placeholders", () => {
  for (const p of [
    "Not specified in document",
    "Not disclosed",
    "Not available",
    "Unknown",
    "N/A",
    "n/a",
    "TBD",
    "none",
    "—",
    "",
    "   ",
    null,
    undefined,
  ]) {
    assert.equal(isPlaceholderName(p as any), true, `expected placeholder: ${String(p)}`);
  }
});

test("isPlaceholderName accepts real names", () => {
  for (const n of ["Gregory C. Case", "Christa Davies", "Lester B. Knight", "Evan G. Greenberg"]) {
    assert.equal(isPlaceholderName(n), false, `expected real name: ${n}`);
  }
});

test("deriveExecutivesFromLeadership maps roles to real leaders (AON-like)", () => {
  const insights = [
    { role: "Chief Executive Officer", leader: "Gregory C. Case", source: "2025 Form 10-K" },
    { role: "Chief Financial Officer", leader: "Christa Davies", source: "IR" },
    { role: "Chairman of the Board", leader: "Lester B. Knight", source: "Governance" },
  ];
  const d = deriveExecutivesFromLeadership(insights);
  assert.equal(d.ceo?.name, "Gregory C. Case");
  assert.equal(d.cfo?.name, "Christa Davies");
  assert.equal(d.chairman?.name, "Lester B. Knight");
  assert.equal(d.executives.length, 3);
  assert.equal(d.ceo?.source, "2025 Form 10-K");
});

test("deriveExecutivesFromLeadership skips placeholder leaders", () => {
  const insights = [
    { role: "Chief Executive Officer", leader: "Not specified in document" },
    { role: "Chief Financial Officer", leader: "Edmund Reese" },
    { role: "Chief Risk Officer", leader: "Unknown" },
  ];
  const d = deriveExecutivesFromLeadership(insights);
  assert.equal(d.ceo, undefined);
  assert.equal(d.cfo?.name, "Edmund Reese");
  assert.equal(d.cro, undefined);
  assert.equal(d.executives.length, 1);
});

test("deriveExecutivesFromLeadership handles empty/missing input", () => {
  assert.deepEqual(deriveExecutivesFromLeadership(undefined), { executives: [] });
  assert.deepEqual(deriveExecutivesFromLeadership(null), { executives: [] });
  assert.deepEqual(deriveExecutivesFromLeadership([]), { executives: [] });
});
