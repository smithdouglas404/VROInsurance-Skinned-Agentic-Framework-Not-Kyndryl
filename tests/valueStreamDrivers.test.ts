import { test } from "node:test";
import assert from "node:assert/strict";
import { computeStreamDrivers, type DriverProject } from "../server/valueStreamDrivers";

const mk = (over: Partial<DriverProject>): DriverProject => ({
  status: "active",
  roiValue: "20%",
  expectedRoi: "15%",
  flowEfficiency: "78%",
  predictability: "85%",
  velocity: "20",
  okrProgress: 70,
  scopeTotal: 40,
  scopeDelivered: 20,
  deliverablesDone: 10,
  deliverablesTotal: 20,
  startDate: "2026-01-01",
  endDate: "2026-07-01",
  ...over,
});

test("empty stream yields no drivers and null rollups (no fabricated constants)", () => {
  const r = computeStreamDrivers("operational", []);
  assert.equal(r.vro.length, 0);
  assert.equal(r.pmo.length, 0);
  assert.equal(r.rollup.leadTimeDays, null);
  assert.equal(r.rollup.throughputPerPI, null);
  assert.equal(r.rollup.flowEfficiency, null);
});

test("operational stream exposes ROI/delivery + cycle/flow/throughput drivers", () => {
  const r = computeStreamDrivers("operational", [mk({}), mk({})]);
  const vroIds = r.vro.map((d) => d.id);
  const pmoIds = r.pmo.map((d) => d.id);
  assert.deepEqual(vroIds, ["vs-strategic-roi", "vs-delivery-success"]);
  assert.deepEqual(pmoIds, ["vs-cycle-time", "vs-flow-efficiency", "vs-throughput"]);
  // ROI uses realized (20%) over expected (15%)
  const roi = r.vro.find((d) => d.id === "vs-strategic-roi")!;
  assert.equal(roi.value, 20);
  // delivery success = 10/20 done = 50%
  assert.equal(r.vro.find((d) => d.id === "vs-delivery-success")!.value, 50);
  // flow efficiency avg = 78
  assert.equal(r.pmo.find((d) => d.id === "vs-flow-efficiency")!.value, 78);
  // throughput = sum(velocity 20+20=40) / 2 = 20 items/week
  assert.equal(r.pmo.find((d) => d.id === "vs-throughput")!.value, 20);
});

test("development stream exposes OKR/predictability/velocity + WIP drivers", () => {
  const r = computeStreamDrivers("development", [mk({}), mk({})]);
  assert.deepEqual(r.vro.map((d) => d.id), [
    "vs-okr-achievement",
    "vs-delivery-predictability",
    "vs-portfolio-velocity",
  ]);
  assert.deepEqual(r.pmo.map((d) => d.id), ["vs-wip-items"]);
  // velocity total = 40
  assert.equal(r.vro.find((d) => d.id === "vs-portfolio-velocity")!.value, 40);
  // WIP = (40-20)+(40-20) = 40 undelivered items across active projects
  assert.equal(r.pmo.find((d) => d.id === "vs-wip-items")!.value, 40);
});

test("ROI falls back to expected when realized is zero/absent", () => {
  const r = computeStreamDrivers("operational", [mk({ roiValue: "0%", expectedRoi: "18%" })]);
  assert.equal(r.vro.find((d) => d.id === "vs-strategic-roi")!.value, 18);
});

test("delivery success falls back to on-track ratio when no deliverable counts", () => {
  const r = computeStreamDrivers("operational", [
    mk({ deliverablesDone: null, deliverablesTotal: null, status: "active" }),
    mk({ deliverablesDone: null, deliverablesTotal: null, status: "delayed" }),
  ]);
  // 1 of 2 on-track = 50%
  assert.equal(r.vro.find((d) => d.id === "vs-delivery-success")!.value, 50);
});

test("rollups derive from projects (lead time from duration, throughput from velocity)", () => {
  const r = computeStreamDrivers("operational", [mk({})]);
  // Jan 1 -> Jul 1 2026 ~ 181 days
  assert.ok(r.rollup.leadTimeDays! > 150 && r.rollup.leadTimeDays! < 200);
  assert.equal(r.rollup.throughputPerPI, 20);
  assert.equal(r.rollup.flowEfficiency, 78);
});

test("drivers differ when streams have different projects (no identical cards)", () => {
  const a = computeStreamDrivers("operational", [mk({ roiValue: "30%", flowEfficiency: "90%" })]);
  const b = computeStreamDrivers("operational", [mk({ roiValue: "10%", flowEfficiency: "50%" })]);
  assert.notEqual(
    a.vro.find((d) => d.id === "vs-strategic-roi")!.value,
    b.vro.find((d) => d.id === "vs-strategic-roi")!.value,
  );
  assert.notEqual(
    a.pmo.find((d) => d.id === "vs-flow-efficiency")!.value,
    b.pmo.find((d) => d.id === "vs-flow-efficiency")!.value,
  );
});
