import { test } from "node:test";
import assert from "node:assert/strict";
import { needsDateReanchor, remapDateToWindow, projectDatesForStatus } from "../server/whiteLabelEnrichment";

const NOW = new Date("2026-06-01T12:00:00Z");
const past = "2025-03-31T12:00:00Z";
const future = "2027-09-30T12:00:00Z";

test("needsDateReanchor: completed projects keep their past dates (never re-anchored)", () => {
  assert.equal(needsDateReanchor("completed", "2022-01-01", past, NOW), false);
});

test("needsDateReanchor: open project finishing in the past must be re-anchored", () => {
  assert.equal(needsDateReanchor("active", "2024-01-01", past, NOW), true);
  assert.equal(needsDateReanchor("at-risk", "2024-01-01", past, NOW), true);
  assert.equal(needsDateReanchor("delayed", "2024-01-01", past, NOW), true);
});

test("needsDateReanchor: open project finishing in the future is left alone", () => {
  assert.equal(needsDateReanchor("active", "2025-01-01", future, NOW), false);
});

test("needsDateReanchor: missing or inverted/zero-length windows are re-anchored", () => {
  assert.equal(needsDateReanchor("active", "2025-01-01", null, NOW), true);
  assert.equal(needsDateReanchor("active", future, past, NOW), true); // end <= start
});

test("projectDatesForStatus: open statuses always finish in the future", () => {
  for (const status of ["active", "planning", "at-risk", "delayed"]) {
    const { startDate, endDate } = projectDatesForStatus(status);
    assert.ok(endDate.getTime() > Date.now(), `${status} should end in the future`);
    assert.ok(endDate.getTime() > startDate.getTime(), `${status} end must be after start`);
  }
  // completed is the only status that ends in the (recent) past
  const c = projectDatesForStatus("completed");
  assert.ok(c.endDate.getTime() < Date.now(), "completed should end in the past");
});

test("remapDateToWindow: in-range target maps proportionally into the new window", () => {
  const oldStart = new Date("2024-01-01");
  const oldEnd = new Date("2024-12-31");
  const newStart = new Date("2026-06-01");
  const newEnd = new Date("2028-06-01");
  const mid = new Date("2024-07-01"); // ~halfway
  const r = remapDateToWindow(mid, oldStart, oldEnd, newStart, newEnd, 0.5);
  assert.ok(r.getTime() >= newStart.getTime() && r.getTime() <= newEnd.getTime());
  const frac = (r.getTime() - newStart.getTime()) / (newEnd.getTime() - newStart.getTime());
  assert.ok(frac > 0.4 && frac < 0.6, `expected ~0.5, got ${frac}`);
});

test("remapDateToWindow: out-of-range targets are clamped inside the new window", () => {
  const oldStart = new Date("2024-01-01");
  const oldEnd = new Date("2024-12-31");
  const newStart = new Date("2026-06-01");
  const newEnd = new Date("2028-06-01");
  const before = remapDateToWindow(new Date("2020-01-01"), oldStart, oldEnd, newStart, newEnd, 0.3);
  const after = remapDateToWindow(new Date("2030-01-01"), oldStart, oldEnd, newStart, newEnd, 0.3);
  assert.ok(before.getTime() >= newStart.getTime() && before.getTime() <= newEnd.getTime());
  assert.ok(after.getTime() >= newStart.getTime() && after.getTime() <= newEnd.getTime());
});
