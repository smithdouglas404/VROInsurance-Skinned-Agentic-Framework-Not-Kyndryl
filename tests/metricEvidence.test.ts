import { test } from "node:test";
import assert from "node:assert/strict";
import { discloseTenantMetricEvidence, hasRequiredMetricEvidence } from "../server/metricEvidence";

test("legacy and partially documented tenant metrics remain unverified without filling gaps", () => {
  const result = discloseTenantMetricEvidence({
    configId: "tenant-a",
    source: "Annual report",
    evidenceVerified: true,
  }, "tenant-a");

  assert.equal(result.evidenceStatus, "unverified");
  assert.equal(result.evidenceVerified, false);
  assert.equal(result.reportingPeriod, null);
  assert.equal(result.measuredScope, null);
});

test("reviewed evidence is verified only with a source, period, and measurement scope", () => {
  const metric = {
    configId: "tenant-a",
    source: "FY2025 report",
    reportingPeriod: "FY2025",
    measuredScope: "Group-wide",
    evidenceVerified: true,
  };
  const evidence = discloseTenantMetricEvidence(metric, "tenant-a");
  assert.equal(evidence.evidenceStatus, "verified");
  assert.equal(evidence.evidenceVerified, true);
  assert.match(evidence.scopeLabel, /Group-wide/);
  assert.equal(hasRequiredMetricEvidence(metric), true);
});

test("a valid source URL can establish source evidence without a title", () => {
  const evidence = discloseTenantMetricEvidence({
    configId: "tenant-a",
    sourceUrl: "https://example.com/report.pdf",
    reportingPeriod: "Q2 2026",
    measuredScope: "North America",
    evidenceVerified: true,
  }, "tenant-a");
  assert.equal(evidence.evidenceStatus, "verified");
  assert.equal(evidence.sourceUrl, "https://example.com/report.pdf");
});

test("shared metrics and modeled values cannot be marked verified", () => {
  const evidence = {
    source: "Reviewed source",
    reportingPeriod: "FY2025",
    measuredScope: "Group-wide",
    evidenceVerified: true,
  };
  assert.equal(discloseTenantMetricEvidence({ ...evidence, configId: null }, "tenant-a").evidenceStatus, "unverified");
  assert.equal(discloseTenantMetricEvidence({
    ...evidence,
    configId: "tenant-a",
    source: "Synthetic demo projection",
  }, "tenant-a").evidenceStatus, "modeled");
});

test("invalid URLs do not satisfy the source requirement", () => {
  assert.equal(hasRequiredMetricEvidence({
    sourceUrl: "javascript:alert(1)",
    reportingPeriod: "FY2025",
    measuredScope: "Group-wide",
  }), false);
});