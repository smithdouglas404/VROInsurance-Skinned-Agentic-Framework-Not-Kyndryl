import test from "node:test";
import assert from "node:assert/strict";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import type { WebhookEvent } from "@shared/schema";
import { validateMappedColumns } from "../server/mondayWebhookAdmin";
import {
  mondayConnectedItemReferences,
  mondaySourceRecordKey,
  processMondayWebhookEvent,
} from "../server/mondayWebhookProcessor";
import { getVroMappedTarget } from "../server/vroMappingService";

test("Monday mapping shares ontology target validation with the Import Center", () => {
  assert.equal(
    validateMappedColumns(
      {
        item_name: { targetField: "title" },
        business_case: { targetField: "business_case_id" },
      },
      [
        { id: "item_name", title: "Name", type: "text" },
        { id: "business_case", title: "Business Case ID", type: "text" },
      ],
      "project",
    ),
    null,
  );

  assert.match(
    validateMappedColumns(
      { business_case: { targetField: "business_case_id" } },
      [{ id: "business_case", title: "Business Case ID", type: "numbers" }],
      "project",
    ) || "",
    /cannot use Monday column/,
  );

  assert.match(
    validateMappedColumns(
      { old_value: { targetField: "targetValue" } },
      [{ id: "old_value", title: "Finance-validated cash", type: "numbers" }],
      "project",
    ) || "",
    /Finance actual column/,
  );

  const nativeSafeTreeField = "rel_safe_feature_decomposes_into_safe_story";
  assert.equal(getVroMappedTarget("safe_feature", nativeSafeTreeField)?.kind, "relationship");
  assert.equal(validateMappedColumns(
    {
      title: { targetField: "title" },
      story: { targetField: nativeSafeTreeField },
    },
    [
      { id: "title", title: "Feature", type: "text" },
      { id: "story", title: "Story item", type: "text" },
    ],
    "safe_feature",
    "safe",
  ), null, "A typed SAFe feature-to-story relation is supported.");
  assert.match(validateMappedColumns(
    { title: { targetField: "title" }, story: { targetField: nativeSafeTreeField } },
    [
      { id: "title", title: "Feature", type: "text" },
      { id: "story", title: "Story item", type: "text" },
    ],
    "safe_feature",
    "waterfall",
  ) || "", /SAFe plan items require the SAFe profile/);
});

test("Monday project fields require an explicit, profile-specific Waterfall or SAFe mapping", () => {
  assert.equal(
    validateMappedColumns(
      { phase: { targetField: "waterfall_phase" }, wbs: { targetField: "wbs_code" } },
      [
        { id: "phase", title: "Phase", type: "text" },
        { id: "wbs", title: "WBS", type: "text" },
      ],
      "project",
      "waterfall",
    ),
    null,
  );
  assert.match(
    validateMappedColumns(
      { start: { targetField: "start_date" } },
      [{ id: "start", title: "Start", type: "numbers" }],
      "project",
      "waterfall",
    ) || "",
    /date mapping.*cannot use Monday column/,
  );
  assert.match(
    validateMappedColumns(
      { art: { targetField: "art_id" } },
      [{ id: "art", title: "ART", type: "text" }],
      "project",
      "waterfall",
    ) || "",
    /SAFe project field.*Waterfall profile/,
  );

  assert.equal(
    validateMappedColumns(
      { art: { targetField: "artId" }, feature: { targetField: "feature_id" } },
      [
        { id: "art", title: "ART", type: "text" },
        { id: "feature", title: "Feature", type: "text" },
      ],
      "project",
      "safe",
    ),
    null,
  );
  assert.match(
    validateMappedColumns(
      { phase: { targetField: "waterfallPhase" } },
      [{ id: "phase", title: "Phase", type: "text" }],
      "project",
      "safe",
    ) || "",
    /Waterfall project field.*SAFe profile/,
  );
  assert.match(
    validateMappedColumns(
      { wbs: { targetField: "wbs_code" } },
      [{ id: "wbs", title: "WBS", type: "text" }],
      "project",
    ) || "",
    /Choose Waterfall or SAFe explicitly/,
  );

  // Existing profile-neutral project mappings remain compatible.
  assert.equal(
    validateMappedColumns(
      { title: { targetField: "title" } },
      [{ id: "title", title: "Project", type: "text" }],
      "project",
    ),
    null,
  );
});

test("Monday mapping validates relationship target types and stable source identity", () => {
  const caseRelationship = getVroMappedTarget("project", "business_case_id");
  assert.equal(caseRelationship?.kind, "relationship");
  if (caseRelationship?.kind === "relationship") {
    assert.equal(caseRelationship.relationship.predicate, "governed_by_business_case");
    assert.equal(caseRelationship.relationship.entityType, "business_case");
  }
  assert.equal(
    validateMappedColumns(
      { case: { targetField: "business_case_id" } },
      [{ id: "case", title: "Business Case ID", type: "text" }],
      "project",
      "safe",
    ),
    null,
  );
  assert.match(
    validateMappedColumns(
      { case: { targetField: "business_case_id" } },
      [{ id: "case", title: "Business Case ID", type: "numbers" }],
      "project",
      "safe",
    ) || "",
    /text mapping.*cannot use Monday column/,
  );
  assert.match(
    validateMappedColumns(
      { unknown: { targetField: "safe_objective_id" } },
      [{ id: "unknown", title: "Objective", type: "text" }],
      "project",
      "safe",
    ) || "",
    /not a supported project ontology field/,
  );
  assert.equal(validateMappedColumns(
    { title: { targetField: "title" } },
    [{ id: "title", title: "Name", type: "text" }],
    "safe_feature",
    "safe",
  ), null, "Native SAFe work items can be mapped using their explicit profile.");
  assert.match(
    validateMappedColumns(
      { title: { targetField: "title" } },
      [{ id: "title", title: "Name", type: "text" }],
      "source_record" as never,
    ) || "",
    /Unsupported Monday VRO entity type/,
  );
  assert.match(
    validateMappedColumns(
      { phase: { targetField: "waterfall_phase" } },
      [{ id: "phase", title: "Phase", type: "text" }],
      "project",
      "hybrid" as never,
    ) || "",
    /Unsupported Monday VRO methodology/,
  );

  assert.equal(mondaySourceRecordKey("board-1", "item-7"), "monday:board-1:item-7");
  assert.equal(mondaySourceRecordKey("board-1", "item-7"), mondaySourceRecordKey("board-1", "item-7"));
  assert.notEqual(mondaySourceRecordKey("board-1", "item-7"), mondaySourceRecordKey("board-2", "item-7"));
});

test("Monday processor records the stable source key and rejects cross-profile saved mappings", async () => {
  const event: WebhookEvent = {
    id: "event-identity",
    webhookEndpointId: null,
    eventType: "monday:change_column_value",
    externalEventId: "delivery-identity",
    payload: JSON.stringify({ event: { boardId: "board-1", itemId: "item-7" } }),
    headers: null,
    signature: null,
    signatureValid: "true",
    status: "received",
    processingError: null,
    syncJobRunId: null,
    receivedAt: new Date(),
    processedAt: null,
  };
  const savedMapping = {
    mondayVroMapping: {
      configId: ALLIANZ_VRO_CONFIG_ID,
      boardId: "board-1",
      entityType: "project",
      methodology: "waterfall",
      columns: { title: { targetField: "title" } },
    },
  };
  const graphProjections: Array<Record<string, unknown>> = [];
  await processMondayWebhookEvent(event, {
    store: {
      async getMcpAdapters() {
        return [{ id: "monday-adapter", adapterType: "monday", configuration: JSON.stringify(savedMapping) }];
      },
      async getWebhookEvents() { return []; },
      async updateWebhookEventStatus() {},
    },
    async rereadItem() {
      return {
        id: "item-7",
        name: "Project",
        state: "active",
        board: { id: "board-1" },
        group: { id: "projects", title: "Projects" },
        column_values: [{ id: "title", title: "Project name", type: "text", text: "Project", value: null as unknown as string }],
      };
    },
    async persist() {},
    async projectGraph(projection) { graphProjections.push(projection as unknown as Record<string, unknown>); },
  });
  assert.equal(graphProjections[0].sourceSystem, "monday");
  assert.equal(graphProjections[0].sourceRecordKey, "monday:board-1:item-7");

  const ambiguousMapping = {
    mondayVroMapping: {
      ...savedMapping.mondayVroMapping,
      columns: {
        waterfall: { targetField: "wbs_code" },
        safe: { targetField: "art_id" },
      },
    },
  };
  let reread = false;
  await assert.rejects(
    processMondayWebhookEvent(event, {
      store: {
        async getMcpAdapters() {
          return [{ id: "monday-adapter", adapterType: "monday", configuration: JSON.stringify(ambiguousMapping) }];
        },
        async getWebhookEvents() { return []; },
        async updateWebhookEventStatus() {},
      },
      async rereadItem() { reread = true; throw new Error("An ambiguous profile must not be read."); },
    }),
    /No unique, saved Allianz VRO field mapping/,
  );
  assert.equal(reread, false);
});

test("Monday Connect Boards relations use linked item IDs instead of display names", () => {
  assert.equal(
    mondayConnectedItemReferences(
      JSON.stringify({ linkedPulseIds: [{ linkedPulseId: 781 }, { linkedPulseId: "782" }] }),
      "Parent phase, next phase",
    ),
    "781,782",
  );
  assert.equal(mondayConnectedItemReferences(JSON.stringify({ linkedPulseIds: [] }), ""), null);
  assert.equal(mondayConnectedItemReferences(null, "781,782"), "781,782");
});
