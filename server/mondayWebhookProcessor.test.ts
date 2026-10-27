import assert from "node:assert/strict";
import test from "node:test";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import type { WebhookEvent } from "@shared/schema";
import { mapMondayValue, processMondayWebhookEvent } from "./mondayWebhookProcessor";

const mapping = {
  configId: ALLIANZ_VRO_CONFIG_ID,
  boardId: "vro-board",
  version: "2",
  entityType: "business_case",
  columns: {
    modeled_value: { targetField: "modeledValue" },
    evaluation_notes: { targetField: "evaluationNotes" },
  },
};

function webhook(payload: unknown): WebhookEvent {
  return {
    id: "event-1",
    webhookEndpointId: null,
    eventType: "monday:change_column_value",
    externalEventId: "delivery-1",
    payload: JSON.stringify(payload),
    headers: null,
    signature: null,
    signatureValid: "true",
    status: "received",
    processingError: null,
    syncJobRunId: null,
    receivedAt: new Date(),
    processedAt: null,
  };
}

test("Monday mapping ignores blank status text and parses rating columns as numbers", () => {
  const item = {
    id: "item-rating",
    name: "Opportunity",
    state: "active",
    group: { id: "g1", title: "Incoming responses" },
    column_values: [
      { id: "score", title: "Initial Strategic Score", type: "rating", text: "1", value: "{\"rating\":1}" },
      { id: "line", title: "Line of Business", type: "status", text: "Underwriting", value: null as unknown as string },
      { id: "unit", title: "Value Unit", type: "status", text: "Other", value: null as unknown as string },
    ],
  } as Parameters<typeof mapMondayValue>[0];

  assert.equal(mapMondayValue(item, "score", "initialStrategicScore", "opportunity"), 1);
  assert.equal(mapMondayValue(item, "line", "lineOfBusiness", "opportunity"), null);
  assert.equal(mapMondayValue(item, "unit", "unit", "opportunity"), null);
});

test("Monday worker re-reads the item and persists only mapped, non-authoritative VRO facts", async () => {
  const saved: Record<string, unknown>[] = [];
  const graphProjections: Array<Record<string, unknown>> = [];
  const refreshes: string[] = [];
  let reread = "";
  const result = await processMondayWebhookEvent(webhook({
    event: { boardId: "vro-board", itemId: "item-7", value: { number: 999999999 } },
  }), {
    store: {
      async getMcpAdapters() {
        return [{ id: "monday-1", adapterType: "monday", configuration: JSON.stringify({ mondayVroMapping: mapping }) }];
      },
      async getWebhookEvents() { return []; },
      async updateWebhookEventStatus() {},
    },
    async rereadItem(boardId, itemId) {
      reread = `${boardId}:${itemId}`;
      return {
        id: "item-7",
        name: "Claims document automation",
        state: "active",
        board: { id: boardId },
        group: { id: "g1", title: "Business Case Under Review" },
        column_values: [
          { id: "modeled_value", title: "Modeled Value", type: "numeric", text: "125000", value: "{\"number\":\"125000\"}" },
          { id: "evaluation_notes", title: "Evaluation Summary", type: "long_text", text: "Review the cost assumptions.", value: null as unknown as string },
          { id: "actual_value", title: "Realized Financial Value", type: "numeric", text: "90000", value: "{\"number\":\"90000\"}" },
        ],
      };
    },
    async persist(facts) { saved.push(...facts as unknown as Record<string, unknown>[]); },
    async projectGraph(projection) { graphProjections.push(projection as unknown as Record<string, unknown>); },
    publishRefresh(configId) { refreshes.push(configId); },
  });

  assert.equal(reread, "vro-board:item-7");
  assert.deepEqual(result, { status: "processed", factCount: 2 });
  assert.deepEqual(saved.map(fact => fact.targetField), ["modeledValue", "evaluationNotes"]);
  assert.equal(saved[0].value, 125000);
  assert.equal(saved[0].sourceEventId, "event-1");
  assert.equal(saved[0].entityId, "monday:vro-board:item-7");
  assert.deepEqual(refreshes, [ALLIANZ_VRO_CONFIG_ID]);
  assert.equal(saved.some(fact => fact.targetField === "realizedValue"), false);
  assert.equal(graphProjections.length, 1);
  assert.equal(graphProjections[0].boardId, "vro-board");
  assert.equal(graphProjections[0].itemId, "item-7");
  assert.equal(graphProjections[0].mappedEntityType, "business_case");
  assert.equal(graphProjections[0].mappedEntityId, undefined);
  assert.deepEqual(
    (graphProjections[0].values as Array<{ targetField: string; sourceColumnId: string; value: unknown }>).map(value => ({
      targetField: value.targetField,
      sourceColumnId: value.sourceColumnId,
      value: value.value,
    })),
    [
      { targetField: "modeledValue", sourceColumnId: "modeled_value", value: 125000 },
      { targetField: "evaluationNotes", sourceColumnId: "evaluation_notes", value: "Review the cost assumptions." },
    ],
  );
});

test("Monday worker ignores changes to unmapped human decision mirror columns", async () => {
  let reread = false;
  const result = await processMondayWebhookEvent(webhook({
    event: {
      boardId: "vro-board",
      itemId: "item-7",
      type: "change_column_value",
      columnId: "vro_human_review_outcome",
    },
  }), {
    store: {
      async getMcpAdapters() {
        return [{ id: "monday-1", adapterType: "monday", configuration: JSON.stringify({ mondayVroMapping: mapping }) }];
      },
      async getWebhookEvents() { return []; },
      async updateWebhookEventStatus() {},
    },
    async rereadItem() {
      reread = true;
      throw new Error("An unmapped decision-column change must not re-read or re-project the source item.");
    },
  });

  assert.deepEqual(result, { status: "ignored", factCount: 0 });
  assert.equal(reread, false);
});

test("Monday WorkForm opportunities stay pending and classify agent outputs as advisory", async () => {
  const opportunityMapping = {
    configId: ALLIANZ_VRO_CONFIG_ID,
    boardId: "vro-board",
    version: "3",
    entityType: "opportunity",
    reviewRequired: true,
    columns: {
      findings: { targetField: "agentFindings" },
      score: { targetField: "initialStrategicScore" },
    },
  };
  let projection: Record<string, unknown> | undefined;
  let graphProjected = false;
  const result = await processMondayWebhookEvent(webhook({
    event: { boardId: "vro-board", itemId: "opportunity-1" },
  }), {
    store: {
      async getMcpAdapters() {
        return [{ id: "monday-1", adapterType: "monday", configuration: JSON.stringify({ mondayVroMapping: opportunityMapping }) }];
      },
      async getWebhookEvents() { return []; },
      async updateWebhookEventStatus() {},
    },
    async rereadItem() {
      return {
        id: "opportunity-1",
        name: "Claims document automation",
        updated_at: "2026-10-27T12:00:00Z",
        column_values: [
          { id: "findings", title: "Agent Findings", type: "long_text", text: "Needs human validation.", value: JSON.stringify({ text: "Needs human validation." }) },
          { id: "score", title: "Initial Strategic Score", type: "rating", text: "4", value: JSON.stringify({ rating: 4 }) },
        ],
      };
    },
    async persist() {},
    async projectGraph() { graphProjected = true; },
    async stageOpportunityReview(_facts, value) { projection = value as unknown as Record<string, unknown>; },
  });

  assert.deepEqual(result, { status: "staged", factCount: 2 });
  assert.equal(graphProjected, false);
  const values = projection?.values as Array<{ targetField: string; value: unknown; factType: string }>;
  assert.equal(values.find(value => value.targetField === "agentFindings")?.factType, "agent_output");
  assert.equal(values.find(value => value.targetField === "initialStrategicScore")?.factType, "agent_output");
});

test("Monday worker fails closed when a board has no unique saved mapping", async () => {
  await assert.rejects(
    processMondayWebhookEvent(webhook({ event: { boardId: "vro-board", pulseId: "item-7" } }), {
      store: {
        async getMcpAdapters() {
          return [{ id: "monday-1", adapterType: "monday", configuration: JSON.stringify({ workForm: { boardId: "vro-board" } }) }];
        },
        async getWebhookEvents() { return []; },
        async updateWebhookEventStatus() {},
      },
      async rereadItem() { throw new Error("Must not read a source without a mapping."); },
    }),
    /No unique, saved Allianz VRO field mapping/,
  );
});

test("Monday worker rejects nonnumeric modeled values rather than substituting zero", async () => {
  await assert.rejects(
    processMondayWebhookEvent(webhook({ event: { boardId: "vro-board", itemId: "item-7" } }), {
      store: {
        async getMcpAdapters() {
          return [{ id: "monday-1", adapterType: "monday", configuration: JSON.stringify({ mondayVroMapping: mapping }) }];
        },
        async getWebhookEvents() { return []; },
        async updateWebhookEventStatus() {},
      },
      async rereadItem() {
        return {
          id: "item-7", name: "Case", state: "active", board: { id: "vro-board" }, group: { id: "g1", title: "Review" },
          column_values: [{ id: "modeled_value", title: "Modeled Value", type: "numeric", text: "not a number", value: "{\"number\":\"not a number\"}" }],
        };
      },
      async persist() { assert.fail("Invalid values must not be persisted."); },
    }),
    /not a plain numeric value/,
  );
});
