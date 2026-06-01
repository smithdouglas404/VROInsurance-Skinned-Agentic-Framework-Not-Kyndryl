import { test } from "node:test";
import assert from "node:assert/strict";
import {
  shouldNameValueStreams,
  normalizeValueStreamNames,
  planRenames,
  type ValueStreamNameEntry,
} from "../server/valueStreamNamer";

test("shouldNameValueStreams gates on the attempt marker", () => {
  assert.equal(shouldNameValueStreams(null), true);
  assert.equal(shouldNameValueStreams({}), true);
  assert.equal(shouldNameValueStreams({ valueStreamsNamedAt: new Date().toISOString() }), false);
});

test("normalizeValueStreamNames maps by index and keys by stable id", () => {
  const streams = [
    { id: "cfg-vs-1", name: "North America Commercial P&C Insurance", type: "operational" },
    { id: "cfg-vs-2", name: "EMEA Core Platform", type: "development" },
  ];
  const out = normalizeValueStreamNames(streams, {
    valueStreams: [
      { index: 0, name: "Quote-to-Bind", type: "operational", description: "End-to-end quote to policy issuance." },
      { index: 1, name: "Core Platform Modernization", type: "development", description: "Builds the policy platform." },
    ],
  } as any);
  assert.equal(out.length, 2);
  assert.equal(out[0].id, "cfg-vs-1");
  assert.equal(out[0].match, "north america commercial p&c insurance");
  assert.equal(out[0].name, "Quote-to-Bind");
  assert.equal(out[0].type, "operational");
  assert.equal(out[1].id, "cfg-vs-2");
  assert.equal(out[1].type, "development");
});

test("normalizeValueStreamNames drops dangling index, empty name, and unchanged name", () => {
  const streams = [{ id: "a", name: "Claims Org Unit" }, { id: "b", name: "Billing Segment" }];
  const out = normalizeValueStreamNames(streams, {
    valueStreams: [
      { index: 0, name: "  Claims Org Unit  ", type: "operational" }, // unchanged → drop
      { index: 1, name: "", type: "operational" }, // empty → drop
      { index: 7, name: "Ghost Stream", type: "operational" }, // dangling index → drop
    ],
  } as any);
  assert.equal(out.length, 0);
});

test("normalizeValueStreamNames preserves duplicate seed names (deduped by id, not name)", () => {
  const streams = [
    { id: "vs-a", name: "Same Unit" },
    { id: "vs-b", name: "Same Unit" },
  ];
  const out = normalizeValueStreamNames(streams, {
    valueStreams: [
      { index: 0, name: "Quote-to-Bind", type: "operational" },
      { index: 1, name: "Claims-to-Settlement", type: "operational" },
    ],
  } as any);
  assert.equal(out.length, 2);
  assert.deepEqual(out.map((e) => e.id).sort(), ["vs-a", "vs-b"]);
});

test("planRenames matches by id and renames duplicate-named streams independently", () => {
  const cache: ValueStreamNameEntry[] = [
    { id: "vs-a", match: "same unit", name: "Quote-to-Bind", type: "operational", description: "x" },
    { id: "vs-b", match: "same unit", name: "Claims-to-Settlement", type: "operational", description: "y" },
  ];
  const streams = [
    { id: "vs-a", name: "Same Unit", type: "operational", description: null },
    { id: "vs-b", name: "Same Unit", type: "operational", description: null },
  ];
  const updates = planRenames(streams, cache);
  assert.equal(updates.length, 2);
  assert.equal(updates.find((u) => u.id === "vs-a")!.name, "Quote-to-Bind");
  assert.equal(updates.find((u) => u.id === "vs-b")!.name, "Claims-to-Settlement");
});

test("planRenames is idempotent — already-applied rows produce no update (replay converges to 0)", () => {
  const cache: ValueStreamNameEntry[] = [
    { id: "vs-a", match: "same unit", name: "Quote-to-Bind", type: "operational", description: "x" },
  ];
  const applied = [{ id: "vs-a", name: "Quote-to-Bind", type: "operational", description: "x" }];
  assert.equal(planRenames(applied, cache).length, 0);
});

test("planRenames falls back to normalized seed name when the id is unknown", () => {
  const cache: ValueStreamNameEntry[] = [
    { id: "old-id", match: "legacy segment", name: "Order-to-Delivery", type: "operational", description: "" },
  ];
  const streams = [{ id: "new-id", name: "Legacy Segment", type: "operational", description: null }];
  const updates = planRenames(streams, cache);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].id, "new-id");
  assert.equal(updates[0].name, "Order-to-Delivery");
});
