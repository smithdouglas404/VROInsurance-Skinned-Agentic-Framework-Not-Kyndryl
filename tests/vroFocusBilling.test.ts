import { test } from "node:test";
import assert from "node:assert/strict";
import {
  previewFocusBillingExport, validateFocusBillingExport, validateFocusBillingMappings,
} from "../shared/vroFocusBilling";

const validExport = {
  provider: "Example provider",
  sourceExportName: "billing-2025-01.json",
  rows: [
    {
      resource: "Compute",
      resourceId: "compute-1",
      billingPeriod: { start: "2025-01-01", end: "2025-01-31" },
      currency: "EUR",
      cost: 12.5,
    },
    {
      resource: "Storage",
      billingPeriod: { start: "2025-01-01", end: "2025-01-31" },
      currency: "USD",
      cost: 3,
    },
  ],
};

test("FOCUS billing export validates required structured fields and preserves explicit source details", () => {
  const data = validateFocusBillingExport(validExport);
  assert.equal(data.provider, "Example provider");
  assert.equal(data.rows.length, 2);
  assert.equal(data.rows[0].resourceId, "compute-1");
  assert.deepEqual(previewFocusBillingExport(data).totalsByCurrency, { EUR: 12.5, USD: 3 });
});

test("FOCUS billing validation rejects invalid dates, currencies, negative and non-finite costs", () => {
  for (const invalidRow of [
    { ...validExport.rows[0], billingPeriod: { start: "2025-02-30", end: "2025-03-01" } },
    { ...validExport.rows[0], currency: "eur" },
    { ...validExport.rows[0], cost: -1 },
    { ...validExport.rows[0], cost: Number.NaN },
    { ...validExport.rows[0], billingPeriod: { start: "2025-02-02", end: "2025-02-01" } },
  ]) {
    assert.throws(() => validateFocusBillingExport({ ...validExport, rows: [invalidRow] }));
  }
});

test("mapping validation requires a project selection for every row and explicit owner approval", () => {
  const mappings = [
    { rowIndex: 0, projectId: "project-a" },
    { rowIndex: 1, projectId: "project-b" },
  ];
  assert.deepEqual(validateFocusBillingMappings(2, mappings, {
    approved: true, rationale: "Resource ownership confirmed by service owner",
  }), mappings);
  assert.throws(() => validateFocusBillingMappings(2, mappings.slice(0, 1), {
    approved: true, rationale: "Approved",
  }), /Map every billing row/);
  assert.throws(() => validateFocusBillingMappings(2, mappings, {
    approved: false, rationale: "Approved",
  }), /explicit owner approval/);
  assert.throws(() => validateFocusBillingMappings(2, mappings, {
    approved: true, rationale: " ",
  }), /explicit owner approval/);
});
