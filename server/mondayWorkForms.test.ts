import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";
import { MondayClient } from "./mondayClient";
import {
  createMondayWorkFormsAdapter,
  createMondayWebhookHandler,
  MONDAY_WORKFORMS_API_VERSION,
  MondayWorkFormsError,
  registerMondayBoardWebhook,
  stageMondayWorkFormWebhook,
  type MondayWorkFormMapping,
  type MondayWorkFormQuestion,
} from "./mondayWorkForms";

const questions: MondayWorkFormQuestion[] = [
  { key: "title", title: "Opportunity title", type: "ShortText", required: true, existing_column_id: "name_col" },
  { key: "segment", title: "Business segment", type: "SingleSelect", required: true,
    options: ["Claims", "Not sure yet"], show_if_rules: [{ question_id: "type-question" }] },
];

test("registers a board-level create-item webhook for WorkForm submissions", async () => {
  let request = { query: "", variables: {} as Record<string, unknown> };
  const graphql = async <T>(query: string, variables?: Record<string, unknown>): Promise<T> => {
    request = { query, variables: variables || {} };
    return { create_webhook: { id: "hook-1", board_id: "board-1" } } as T;
  };
  const result = await registerMondayBoardWebhook(graphql, {
    boardId: "board-1",
    url: "https://example.test/api/monday-webhook/endpoint/secret",
    event: "create_item",
  });

  assert.match(request.query, /event:\s*create_item/);
  assert.equal(request.variables.boardId, "board-1");
  assert.equal(result.id, "hook-1");
  assert.equal(result.boardId, "board-1");
  await assert.rejects(
    () => registerMondayBoardWebhook(graphql, {
      boardId: "board-1",
      url: "https://example.test/api/monday-webhook/endpoint/secret",
      columnId: "column-1",
      event: "create_item",
    }),
    /cannot be scoped to one column/i,
  );
});

function workFormFixture() {
  const savedQuestions = new Map<string, { id: string; title: string; type: string; required: boolean }>();
  const columns = [{ id: "name_col", title: "Opportunity title" }, { id: "segment_col", title: "Business segment" }];
  const operations: Array<{ query: string; variables?: Record<string, unknown> }> = [];
  let creates = 0;
  const graphql = async <T>(query: string, variables?: Record<string, unknown>): Promise<T> => {
    operations.push({ query, variables });
    let result: unknown;
    if (query.includes("mutation CreateWorkForm")) {
      creates++;
      result = { create_form: { boardId: "board-1", token: "form-token" } };
    } else if (query.includes("query ReadWorkFormBoardColumns")) {
      result = { boards: [{ columns }] };
    } else if (query.includes("query ReadWorkForm")) {
      result = { form: { token: "form-token", questions: [...savedQuestions.values()] } };
    } else if (query.includes("mutation AddWorkFormQuestion")) {
      const input = variables?.question as { title: string; type: string; required: boolean };
      const created = { id: `question-${savedQuestions.size + 1}`, ...input };
      savedQuestions.set(input.title, created);
      result = { create_form_question: created };
    } else {
      throw new Error("Unexpected GraphQL operation");
    }
    return result as T;
  };
  return { graphql, operations, get creates() { return creates; }, savedQuestions };
}

test("WorkForms setup creates missing resources, binds stable IDs, verifies, and retries without duplicates", async () => {
  const fixture = workFormFixture();
  const persisted: MondayWorkFormMapping[] = [];
  const adapter = createMondayWorkFormsAdapter(fixture.graphql, {
    persistMapping: async mapping => { persisted.push(structuredClone(mapping)); },
    now: () => new Date("2026-06-12T12:00:00Z"),
  });
  const input = {
    idempotencyKey: "tenant:project-opportunity",
    workspaceId: "789",
    destinationName: "Project Opportunities",
    questions,
  };
  const first = await adapter.ensure(input);
  assert.equal(first.apiVersion, "2026-07");
  assert.equal(first.state, "verified");
  assert.equal(first.boardId, "board-1");
  assert.deepEqual(first.questionIds, { title: "question-1", segment: "question-2" });
  assert.deepEqual(first.columnIds, { title: "name_col", segment: "segment_col" });
  assert.equal(fixture.creates, 1);
  const createCall = fixture.operations.find(call => call.query.includes("mutation CreateWorkForm"));
  assert.match(createCall?.query || "", /\$workspace:\s*ID!/);
  assert.equal(createCall?.variables?.workspace, "789");
  const readbackCall = fixture.operations.find(call => call.query.includes("query ReadWorkForm"));
  assert.doesNotMatch(readbackCall?.query || "", /\bboardId\b/);
  assert.equal(fixture.operations.some(call => call.query.includes("create_item")), false);
  const conditionalInput = fixture.operations.find(call => call.query.includes("mutation AddWorkFormQuestion") &&
    (call.variables?.question as { title: string }).title === "Business segment")?.variables?.question as Record<string, unknown>;
  assert.deepEqual(conditionalInput.show_if_rules, questions[1].show_if_rules);
  assert.deepEqual(conditionalInput.options, [
    { label: "Claims", value: "Claims", visible: true },
    { label: "Not sure yet", value: "Not sure yet", visible: true },
  ]);
  assert.equal(persisted[0].state, "created");
  assert.equal(persisted.at(-1)?.state, "verified");

  const retry = await adapter.ensure({ ...input, mapping: first });
  assert.equal(retry.boardId, first.boardId);
  assert.equal(fixture.creates, 1);
  assert.equal(fixture.operations.filter(call => call.query.includes("mutation AddWorkFormQuestion")).length, 2);
});

test("WorkForms setup verifies API errors and refuses mismatched saved API versions", async () => {
  const mismatch = createMondayWorkFormsAdapter(async () => {
    throw new Error("GraphQL must not run for incompatible mapping");
  });
  const oldMapping: MondayWorkFormMapping = {
    apiVersion: "2024-01", formToken: "token", boardId: "board", questionIds: {}, columnIds: {},
    questionTitles: {}, state: "verified", updatedAt: new Date().toISOString(),
  };
  await assert.rejects(
    mismatch.ensure({ idempotencyKey: "x", workspaceId: "1", destinationName: "Form", questions, mapping: oldMapping }),
    /incompatible Monday API version/,
  );

  const apiErrorClient = new MondayClient({
    apiKey: "local-test-token",
    apiVersion: MONDAY_WORKFORMS_API_VERSION,
    fetcher: async (_url, init) => {
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers["API-Version"], "2026-07");
      return new Response(JSON.stringify({ errors: [{ message: "denied" }] }), { status: 200 });
    },
  });
  await assert.rejects(apiErrorClient.graphql("query { me { id } }"), /Monday.com GraphQL error/);

  const httpErrorClient = new MondayClient({
    apiKey: "local-test-token",
    fetcher: async () => new Response("unavailable", { status: 503 }),
  });
  await assert.rejects(httpErrorClient.graphql("query { me { id } }"), /API error \(503\)/);
});

test("webhook staging treats challenge separately and requires auth and configured board scope", async () => {
  assert.deepEqual(await stageMondayWorkFormWebhook(
    { challenge: "endpoint-proof" }, async () => false,
  ), { kind: "challenge", challenge: "endpoint-proof" });
  const event = { event: { boardId: 42, pulseId: 712, type: "create_pulse" } };
  await assert.rejects(stageMondayWorkFormWebhook(event, async () => false, "42"), /authentication failed/);
  await assert.rejects(stageMondayWorkFormWebhook(event, async () => true, "other"), /outside the configured/);
  assert.deepEqual(await stageMondayWorkFormWebhook(event, async () => true, "42"), {
    kind: "submission", boardId: "42", itemId: "712",
  });
  await assert.rejects(stageMondayWorkFormWebhook(
    { event: { boardId: 42, pulseId: 0 } }, async () => true,
  ), /Invalid Monday webhook payload/);
  await assert.rejects(stageMondayWorkFormWebhook(
    { event: { boardId: 42 } }, async () => true,
  ), MondayWorkFormsError);
});

test("webhook handler stages create_pulse events and acknowledges unmapped column changes", async () => {
  const saved: Array<Record<string, unknown>> = [];
  const handler = createMondayWebhookHandler({
    store: {
      async getMcpAdapters() {
        return [{
          id: "adapter-1",
          adapterType: "monday",
          configuration: JSON.stringify({
            mondayVroMapping: { boardId: "42", columns: { allowed: { targetField: "title" } } },
          }),
        }];
      },
      async createWebhookEvent(event) { saved.push(event); },
    },
    authenticate: async () => true,
    authenticationConfigured: true,
  });
  const invoke = async (event: Record<string, unknown>) => {
    const body = { event };
    const response = {
      statusCode: 200,
      body: undefined as unknown,
      status(code: number) { this.statusCode = code; return this; },
      json(value: unknown) { this.body = value; return this; },
    };
    await handler({
      body,
      rawBody: Buffer.from(JSON.stringify(body)),
      is: () => "application/json",
      get: () => "",
    } as unknown as Request, response as unknown as Response);
    return response;
  };

  const created = await invoke({ boardId: 42, pulseId: 712, type: "create_pulse" });
  assert.equal(created.statusCode, 202);
  assert.equal(saved[0]?.eventType, "monday:create_item");
  assert.equal(saved[0]?.status, "received");

  const unrelated = await invoke({ boardId: 42, pulseId: 712, columnId: "not-mapped", type: "update_column_value" });
  assert.equal(unrelated.statusCode, 202);
  assert.equal((unrelated.body as { reason?: string }).reason, "unmapped_column");
  assert.equal(saved.length, 1);
});

