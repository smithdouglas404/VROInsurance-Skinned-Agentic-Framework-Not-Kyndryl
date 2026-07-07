import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenize, assignProjectsByTheme, scoreMatch, buildThemeMapRecord, applyThemeMap } from "../server/valueStreamThemes";

const streams = [
  { id: "vs-claims", name: "Claims Intake-to-Settlement", description: "End-to-end claims processing and settlement" },
  { id: "vs-digital", name: "Digital Member Experience Delivery", description: "Member portals, mobile apps, and engagement" },
  { id: "vs-platform", name: "Core Platform Modernization", description: "Cloud migration and core technology architecture" },
];

test("tokenize strips stopwords and canonicalizes synonyms", () => {
  const tokens = tokenize("Digital Member Experience Delivery");
  // "delivery" is a stopword; digital/experience → "digital", member → "member"
  assert.ok(tokens.includes("digital"));
  assert.ok(tokens.includes("member"));
  assert.ok(!tokens.includes("delivery"));
});

test("scoreMatch counts unique overlapping tokens", () => {
  const set = new Set(["claim", "member"]);
  assert.equal(scoreMatch(["claim", "claim", "member", "other"], set), 2);
  assert.equal(scoreMatch([], set), 0);
  assert.equal(scoreMatch(["claim"], new Set()), 0);
});

test("assigns projects to best-fit stream by theme", () => {
  const projects = [
    { id: "p1", name: "Claims Automation Program", valueStreamId: "vs-digital" },
    { id: "p2", name: "Member Mobile App Redesign", valueStreamId: "vs-claims" },
    { id: "p3", name: "Cloud Migration Wave 2", valueStreamId: "vs-claims" },
  ];
  const map = assignProjectsByTheme(streams, projects);
  assert.deepEqual(map.get("vs-claims")!.map(p => p.id), ["p1"]);
  assert.deepEqual(map.get("vs-digital")!.map(p => p.id), ["p2"]);
  assert.deepEqual(map.get("vs-platform")!.map(p => p.id), ["p3"]);
});

test("synonyms bridge tenant vocabulary (patient → member/customer)", () => {
  const projects = [{ id: "p1", name: "Patient Portal Enhancements", valueStreamId: null }];
  const map = assignProjectsByTheme(streams, projects);
  assert.equal(map.get("vs-digital")!.length, 1);
});

test("no thematic match falls back to division stream", () => {
  const projects = [{ id: "p1", name: "Zzz Xqw Initiative", valueStreamId: "vs-platform" }];
  const map = assignProjectsByTheme(streams, projects);
  assert.deepEqual(map.get("vs-platform")!.map(p => p.id), ["p1"]);
});

test("no match and unknown division stream leaves project unassigned (never fabricates)", () => {
  const projects = [{ id: "p1", name: "Zzz Xqw", valueStreamId: "vs-gone" }];
  const map = assignProjectsByTheme(streams, projects);
  const total = [...map.values()].reduce((s, arr) => s + arr.length, 0);
  assert.equal(total, 0);
});

test("every project appears in exactly one stream (counts match)", () => {
  const projects = [
    { id: "p1", name: "Claims Fraud Analytics", valueStreamId: "vs-claims" },
    { id: "p2", name: "Member Engagement Omnichannel", valueStreamId: "vs-digital" },
    { id: "p3", name: "Core System Modernization", valueStreamId: "vs-platform" },
    { id: "p4", name: "Unmatched Thing", valueStreamId: "vs-claims" },
  ];
  const map = assignProjectsByTheme(streams, projects);
  const all = [...map.values()].flat().map(p => p.id).sort();
  assert.deepEqual(all, ["p1", "p2", "p3", "p4"]);
});

test("buildThemeMapRecord flattens assignment to projectId → streamId", () => {
  const projects = [
    { id: "p1", name: "Claims Fraud Analytics", valueStreamId: "vs-claims" },
    { id: "p2", name: "Member Mobile App", valueStreamId: "vs-digital" },
  ];
  const record = buildThemeMapRecord(assignProjectsByTheme(streams, projects));
  assert.equal(record["p1"], "vs-claims");
  assert.equal(record["p2"], "vs-digital");
});

test("applyThemeMap serves stored mapping and ignores stale ids", () => {
  const projects = [
    { id: "p1", name: "A", valueStreamId: "vs-claims" },
    { id: "p2", name: "B", valueStreamId: "vs-digital" },
    { id: "p-new", name: "Added later", valueStreamId: "vs-platform" },
  ];
  const stored = { p1: "vs-digital", p2: "vs-gone", "p-deleted": "vs-claims" };
  const map = applyThemeMap(streams, projects, stored);
  assert.deepEqual(map.get("vs-digital")!.map(p => p.id), ["p1"]);
  // stale stream id and deleted project ignored; new project not in theme view
  assert.equal(map.get("vs-claims")!.length, 0);
  assert.equal(map.get("vs-platform")!.length, 0);
});

test("deterministic across repeated runs", () => {
  const projects = [
    { id: "p1", name: "Claims Intake Digitization", valueStreamId: "vs-claims" },
    { id: "p2", name: "Member App", valueStreamId: "vs-digital" },
  ];
  const a = assignProjectsByTheme(streams, projects);
  const b = assignProjectsByTheme(streams, projects);
  for (const id of a.keys()) {
    assert.deepEqual(a.get(id)!.map(p => p.id), b.get(id)!.map(p => p.id));
  }
});
