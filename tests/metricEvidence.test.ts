import { test } from "node:test";
import assert from "node:assert/strict";
import { discloseTenantMetricEvidence } from "../server/metricEvidence";

test("modeled metrics remain identifiable while preserving their tenant scope", () => {
  assert.deepEqual(discloseTenantMetricEvidence({
    configId: "tenant-a",
    source: "Modeled simulation: VRO Analytics",
  }, "tenant-a"), {
    evidenceStatus: "modeled",
    evidenceLabel: "Modeled",
    scopeLabel: "Tenant-scoped",
    evidenceNote: "Modeled or simulated value. It is not a reported actual or independently verified measurement.",
  });
});

test("source links alone remain unverified and visible", () => {
  const evidence = discloseTenantMetricEvidence({
    configId: "tenant-a",
    source: "Annual report https://example.com/report.pdf",
  }, "tenant-a");
  assert.equal(evidence.evidenceStatus, "unverified");
  assert.equal(evidence.evidenceLabel, "Source listed · unverified");
  assert.match(evidence.evidenceNote, /Period, measurement scope, and independent verification/);
});

test("metrics without sources and unscoped metrics are not silently suppressed", () => {
  const evidence = discloseTenantMetricEvidence({
    configId: null,
    source: null,
  }, "tenant-a");
  assert.equal(evidence.evidenceStatus, "unverified");
  assert.equal(evidence.evidenceLabel, "Unverified");
  assert.equal(evidence.scopeLabel, "Shared / unscoped");
  assert.match(evidence.evidenceNote, /shared \/ unscoped/);
});

test("a generic source label is not treated as a verified report", () => {
  const evidence = discloseTenantMetricEvidence({
    configId: "tenant-a",
    source: "VRO Analytics",
  }, "tenant-a");
  assert.equal(evidence.evidenceStatus, "unverified");
  assert.equal(evidence.evidenceLabel, "Source listed · unverified");
});