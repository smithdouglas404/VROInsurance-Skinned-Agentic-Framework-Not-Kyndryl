import { test } from "node:test";
import assert from "node:assert/strict";
import { isSourceLinkedTenantMetric } from "../server/metricEvidence";

test("only source-linked metrics scoped to the requested tenant count as evidence", () => {
  assert.equal(isSourceLinkedTenantMetric({
    configId: "tenant-a",
    source: "Annual report https://example.com/report.pdf",
  }, "tenant-a"), true);
  assert.equal(isSourceLinkedTenantMetric({
    configId: null,
    source: "VRO Analytics",
  }, "tenant-a"), false);
  assert.equal(isSourceLinkedTenantMetric({
    configId: "tenant-a",
    source: "White-label onboarding for tenant-a",
  }, "tenant-a"), false);
  assert.equal(isSourceLinkedTenantMetric({
    configId: "tenant-b",
    source: "Annual report https://example.com/report.pdf",
  }, "tenant-a"), false);
});