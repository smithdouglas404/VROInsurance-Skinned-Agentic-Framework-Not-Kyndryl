import assert from "node:assert/strict";
import test from "node:test";
import { listVroOntologyRelationshipFields } from "@shared/vroOntology";
import { buildMondayMappingPreview, type MondayMappingPreviewInput } from "../server/mondayMappingPreview";
import { getVroMappedTarget } from "../server/vroMappingService";
import type { MondayItem } from "../server/mondayClient";

const item = (overrides: Partial<MondayItem> = {}): MondayItem => ({
  id: "item-1",
  name: "Operating model refresh",
  state: "active",
  updated_at: "2026-10-12T10:00:00Z",
  group: { id: "group-1", title: "In progress" },
  column_values: [],
  ...overrides,
});

function input(overrides: Partial<MondayMappingPreviewInput> = {}): MondayMappingPreviewInput {
  return {
    boardId: "board-1",
    boardName: "VRO planning",
    entityType: "business_case",
    columns: {
      investment: { targetField: "requested_investment" },
      currency: { targetField: "currency" },
      baseline: { targetField: "baseline_value" },
      unit: { targetField: "unit" },
      period: { targetField: "reporting_period" },
    },
    mondayColumns: [
      { id: "investment", title: "Investment", type: "numbers" },
      { id: "currency", title: "Currency", type: "text" },
      { id: "baseline", title: "Baseline", type: "numbers" },
      { id: "unit", title: "Unit", type: "text" },
      { id: "period", title: "Period", type: "text" },
    ],
    items: [item({
      column_values: [
        { id: "investment", title: "Investment", text: "1200", value: "{\"number\":\"1200\"}", type: "numbers" },
        { id: "currency", title: "Currency", text: "usd", value: "\"usd\"", type: "text" },
        { id: "baseline", title: "Baseline", text: "10", value: "{\"number\":\"10\"}", type: "numbers" },
        { id: "unit", title: "Unit", text: "FTE", value: "\"FTE\"", type: "text" },
        { id: "period", title: "Period", text: "FY2026", value: "\"FY2026\"", type: "text" },
      ],
    })],
    limited: false,
    ...overrides,
  };
}

test("Monday mapping preview normalizes measures and retains source evidence without writing", async () => {
  const preview = await buildMondayMappingPreview(input(), async () => ({ status: "missing" }));
  assert.equal(preview.sourceSystem, "monday");
  assert.equal(preview.boardName, "VRO planning");
  assert.equal(preview.mappedRows, 1);
  assert.equal(preview.rejectedRows, 0);
  assert.equal(preview.preview[0].action, "mapped");
  assert.equal(preview.preview[0].sourceKey, "monday:board-1:item-1");
  assert.equal(preview.preview[0].mapped?.currency, "USD");
  assert.equal(preview.preview[0].mapped?.requested_investment, 1200);
  assert.equal(preview.preview[0].evidence?.sourceSystem, "monday");
  assert.equal(preview.preview[0].evidence?.itemUpdatedAt, "2026-10-12T10:00:00Z");
  assert.equal((preview.preview[0].evidence?.columns as unknown[]).length, 5);
});

test("Monday mapping preview quarantines missing currency and unresolved canonical relationships", async () => {
  const missingCurrency = await buildMondayMappingPreview(input({
    columns: { investment: { targetField: "requested_investment" } },
    mondayColumns: [{ id: "investment", title: "Investment", type: "numbers" }],
    items: [item({
      column_values: [{ id: "investment", title: "Investment", text: "1200", value: "{\"number\":\"1200\"}", type: "numbers" }],
    })],
  }), async () => ({ status: "missing" }));
  assert.equal(missingCurrency.preview[0].action, "quarantined");
  assert.ok(missingCurrency.preview[0].errors.some(error => error.includes("No currency is assumed")));

  const relation = listVroOntologyRelationshipFields("project")[0];
  assert.ok(relation, "project ontology exposes a typed relationship for this test");
  assert.equal(getVroMappedTarget("project", relation.field)?.kind, "relationship");
  const linkedInput = input({
    entityType: "project",
    columns: { linked: { targetField: relation.field } },
    mondayColumns: [{ id: "linked", title: "Linked record", type: "text" }],
    items: [item({
      column_values: [{ id: "linked", title: "Linked record", text: "unknown-source-id", value: "unknown-source-id", type: "text" }],
    })],
  });
  const missingReference = await buildMondayMappingPreview(linkedInput, async () => ({ status: "missing" }));
  assert.equal(missingReference.preview[0].action, "quarantined");
  assert.ok(missingReference.preview[0].errors.some(error => error.includes("unknown")));
  const ambiguousReference = await buildMondayMappingPreview(linkedInput, async () => ({ status: "ambiguous" }));
  assert.ok(ambiguousReference.preview[0].errors.some(error => error.includes("ambiguous")));
});

test("Monday mapping preview marks board truncation and only returns the first 25 rows", async () => {
  const manyItems = Array.from({ length: 30 }, (_, index) => item({ id: `item-${index + 1}`, name: `Project ${index + 1}` }));
  const preview = await buildMondayMappingPreview(input({ items: manyItems, limited: true }), async () => ({ status: "missing" }));
  assert.equal(preview.totalRows, 30);
  assert.equal(preview.preview.length, 25);
  assert.equal(preview.limited, true);
});
