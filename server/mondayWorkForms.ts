import type { Express, Request, Response } from "express";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { storage } from "./storage";
import { getMondayApiToken, MondayClient } from "./mondayClient";
import { startMondayWebhookWorker } from "./mondayWebhookProcessor";

export const MONDAY_WORKFORMS_API_VERSION = "2026-07";

export type MondayWorkFormQuestion = {
  key: string;
  title: string;
  type: "ShortText" | "LongText" | "SingleSelect" | "MultiSelect" | "Number" | "File";
  required: boolean;
  description?: string;
  options?: string[];
  existing_column_id?: string;
  show_if_rules?: unknown[];
};

export type MondayWorkFormMapping = {
  apiVersion: string;
  formToken: string;
  boardId: string;
  questionIds: Record<string, string>;
  columnIds: Record<string, string>;
  questionTitles: Record<string, string>;
  state: "created" | "verified";
  updatedAt: string;
};

type FormReadback = {
  token: string;
  questions: Array<{
    id: string | number;
    title: string;
    type: string;
    required: boolean;
  }>;
};
type BoardColumn = { id: string | number; title: string };

export type MondayGraphql = <T>(query: string, variables?: Record<string, unknown>) => Promise<T>;

export class MondayWorkFormsError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

function nonEmptyId(value: unknown, name: string): string {
  if ((typeof value !== "string" && typeof value !== "number") ||
      !String(value).trim() || (typeof value === "number" && (!Number.isSafeInteger(value) || value <= 0))) {
    throw new MondayWorkFormsError(`Monday did not return a valid ${name}.`, 502);
  }
  return String(value);
}

function validateQuestions(questions: MondayWorkFormQuestion[]) {
  if (!questions.length) throw new MondayWorkFormsError("At least one WorkForm question is required.");
  const keys = new Set<string>();
  const titles = new Set<string>();
  for (const question of questions) {
    if (!question.key.trim() || !question.title.trim() || keys.has(question.key) || titles.has(question.title))
      throw new MondayWorkFormsError("WorkForm question keys and titles must be non-empty and unique.");
    keys.add(question.key);
    titles.add(question.title);
  }
}

/**
 * WorkForms adapter with an injectable GraphQL boundary. A persisted form token is
 * the idempotency key: retries read the saved form and only add missing questions.
 * Mapping persistence runs immediately after create_form, before any follow-up write.
 */
export function createMondayWorkFormsAdapter(graphql: MondayGraphql, options: {
  persistMapping?: (mapping: MondayWorkFormMapping) => Promise<void>;
  now?: () => Date;
} = {}) {
  const persistMapping = options.persistMapping || (async () => {});
  const now = options.now || (() => new Date());
  const inFlight = new Map<string, Promise<MondayWorkFormMapping>>();

  async function form(token: string): Promise<FormReadback> {
    const result = await graphql<{ form: FormReadback | null }>(`
      query ReadWorkForm($token: String!) {
        form(formToken: $token) {
          token
          questions {
            id
            title
            type
            required
          }
        }
      }
    `, { token });
    if (!result.form) throw new MondayWorkFormsError("The saved Monday WorkForm could not be read back.", 502);
    if (!Array.isArray(result.form.questions)) {
      throw new MondayWorkFormsError("Monday returned an incomplete WorkForm read-back.", 502);
    }
    return result.form;
  }

  async function boardColumns(boardId: string): Promise<BoardColumn[]> {
    const result = await graphql<{ boards: Array<{ columns: BoardColumn[] }> }>(`
      query ReadWorkFormBoardColumns($boardIds: [ID!]) {
        boards(ids: $boardIds) {
          columns { id title }
        }
      }
    `, { boardIds: [boardId] });
    if (!result.boards?.length || !Array.isArray(result.boards[0].columns))
      throw new MondayWorkFormsError("Monday did not return response-board columns.", 502);
    return result.boards[0].columns;
  }

  async function ensure(input: {
    idempotencyKey: string;
    workspaceId: string;
    destinationName: string;
    questions: MondayWorkFormQuestion[];
    mapping?: MondayWorkFormMapping | null;
  }): Promise<MondayWorkFormMapping> {
    validateQuestions(input.questions);
    if (!input.idempotencyKey.trim() || !input.workspaceId.trim() || !input.destinationName.trim())
      throw new MondayWorkFormsError("WorkForm setup requires an idempotency key, workspace, and destination name.");
    const workspaceId = input.workspaceId.trim();
    if (!/^\d+$/.test(workspaceId))
      throw new MondayWorkFormsError("Monday WorkForm workspace ID must be a numeric Monday ID.");
    const prior = inFlight.get(input.idempotencyKey);
    if (prior) return prior;
    const operation = (async () => {
      let mapping = input.mapping ? {
        ...input.mapping,
        questionIds: { ...input.mapping.questionIds },
        columnIds: { ...input.mapping.columnIds },
        questionTitles: { ...input.mapping.questionTitles },
      } : null;
      let snapshot: FormReadback;
      let columns: BoardColumn[];
      if (!mapping) {
        const created = await graphql<{ create_form: { boardId: string | number; token: string } | null }>(`
          mutation CreateWorkForm($workspace: ID!, $name: String!) {
            create_form(
              board_kind: private
              destination_workspace_id: $workspace
              destination_name: $name
            ) {
              boardId
              token
            }
          }
        `, { workspace: workspaceId, name: input.destinationName });
        if (!created.create_form) throw new MondayWorkFormsError("Monday did not create the WorkForm.", 502);
        const token = nonEmptyId(created.create_form.token, "WorkForm token");
        const boardId = nonEmptyId(created.create_form.boardId, "response board ID");
        mapping = {
          apiVersion: MONDAY_WORKFORMS_API_VERSION, formToken: token, boardId,
          questionIds: {}, columnIds: {}, questionTitles: {}, state: "created",
          updatedAt: now().toISOString(),
        };
        await persistMapping(mapping);
        snapshot = await form(token);
        columns = await boardColumns(boardId);
      } else {
        if (mapping.apiVersion !== MONDAY_WORKFORMS_API_VERSION)
          throw new MondayWorkFormsError("Saved WorkForm mapping uses an incompatible Monday API version.", 409);
        try {
          snapshot = await form(mapping.formToken);
        } catch (error) {
          const deactivatedForm = error instanceof Error && /DeactivatedForm/.test(error.message);
          if (!deactivatedForm || mapping.state !== "verified") throw error;
          snapshot = {
            token: mapping.formToken,
            questions: input.questions.flatMap(question => {
              const id = mapping!.questionIds[question.key];
              return id ? [{ id, title: question.title, type: question.type, required: question.required }] : [];
            }),
          };
        }
        if (nonEmptyId(snapshot.token, "WorkForm token") !== mapping.formToken)
          throw new MondayWorkFormsError("Saved WorkForm mapping no longer matches its form token.", 409);
        columns = await boardColumns(mapping.boardId);
      }
      for (const question of input.questions) {
        if (question.existing_column_id &&
            !columns.some(column => String(column.id) === question.existing_column_id)) {
          throw new MondayWorkFormsError(`Configured board column for "${question.title}" was not found.`, 409);
        }
      }
      const current = new Map(snapshot.questions.map(question => [question.title, question]));
      for (const question of input.questions) {
        let existing = current.get(question.title);
        if (!existing) {
          const result = await graphql<{ create_form_question: FormReadback["questions"][number] | null }>(`
            mutation AddWorkFormQuestion($token: String!, $question: CreateQuestionInput!) {
              create_form_question(formToken: $token, question: $question) {
                id
                title
                type
                required
              }
            }
          `, {
            token: mapping.formToken,
            question: {
              title: question.title,
              type: question.type,
              required: question.required,
              ...(question.description ? { description: question.description } : {}),
              ...(question.options ? {
                options: question.options.map(label => ({ label, value: label, visible: true })),
              } : {}),
              ...(question.existing_column_id ? { existing_column_id: question.existing_column_id } : {}),
              ...(question.show_if_rules ? { show_if_rules: question.show_if_rules } : {}),
            },
          });
          if (!result.create_form_question) throw new MondayWorkFormsError(`Monday did not create question "${question.title}".`, 502);
          existing = result.create_form_question;
          current.set(question.title, existing);
        }
        if (existing.type !== question.type || existing.required !== question.required)
          throw new MondayWorkFormsError(`WorkForm question "${question.title}" differs from the requested type or requiredness.`, 409);
        mapping.questionIds[question.key] = nonEmptyId(existing.id, "question ID");
        const columnId = question.existing_column_id ??
          columns.find(column => column.title === question.title)?.id;
        if (columnId != null) mapping.columnIds[question.key] = nonEmptyId(columnId, "question column ID");
        mapping.questionTitles[question.key] = question.title;
      }
      // Verify the complete saved question set while active. Monday hides
      // deactivated forms from its read API, so retain the last verified
      // mapping snapshot rather than treating an intentional pause as drift.
      try {
        snapshot = await form(mapping.formToken);
      } catch (error) {
        const deactivatedForm = error instanceof Error && /DeactivatedForm/.test(error.message);
        if (!deactivatedForm || mapping.state !== "verified") throw error;
        snapshot = {
          token: mapping.formToken,
          questions: input.questions.flatMap(question => {
            const id = mapping.questionIds[question.key];
            return id ? [{ id, title: question.title, type: question.type, required: question.required }] : [];
          }),
        };
      }
      columns = await boardColumns(mapping.boardId);
      for (const question of input.questions) {
        const observed = snapshot.questions.find(item => item.title === question.title);
        if (!observed || String(observed.id) !== mapping.questionIds[question.key] ||
            observed.type !== question.type || observed.required !== question.required) {
          throw new MondayWorkFormsError(`WorkForm read-back verification failed for "${question.title}".`, 502);
        }
        const observedColumn = columns.find(column => question.existing_column_id
          ? String(column.id) === question.existing_column_id
          : column.title === question.title)?.id;
        if (question.existing_column_id && String(observedColumn ?? "") !== question.existing_column_id) {
          throw new MondayWorkFormsError(`WorkForm column mapping verification failed for "${question.title}".`, 502);
        }
        if (observedColumn != null) mapping.columnIds[question.key] = String(observedColumn);
      }
      mapping.state = "verified";
      mapping.updatedAt = now().toISOString();
      await persistMapping(mapping);
      return mapping;
    })();
    inFlight.set(input.idempotencyKey, operation);
    try { return await operation; }
    finally { inFlight.delete(input.idempotencyKey); }
  }

  return { ensure, read: form };
}

/** Persist identifiers in the existing Monday adapter JSON configuration. */
export async function persistMondayWorkFormMapping(adapterId: string, mapping: MondayWorkFormMapping) {
  const adapters = await storage.getMcpAdapters();
  const adapter = adapters.find(item => item.id === adapterId && item.adapterType === "monday");
  if (!adapter) throw new MondayWorkFormsError("Monday adapter is missing; no WorkForm mapping was saved.", 404);
  let configuration: Record<string, unknown>;
  try {
    configuration = JSON.parse(adapter.configuration || "{}");
  } catch {
    throw new MondayWorkFormsError("Monday adapter configuration is invalid; existing settings were not replaced.", 409);
  }
  configuration.workForm = mapping;
  await storage.updateMcpAdapter(adapterId, { configuration: JSON.stringify(configuration) });
}

/** Use an existing Monday adapter and persist every returned WorkForms ID in its configuration. */
export async function ensureMondayWorkFormForAdapter(adapterId: string, setup: {
  idempotencyKey: string;
  workspaceId: string;
  destinationName: string;
  questions: MondayWorkFormQuestion[];
}) {
  const adapters = await storage.getMcpAdapters();
  const adapter = adapters.find(item => item.id === adapterId && item.adapterType === "monday");
  if (!adapter) throw new MondayWorkFormsError("Monday adapter is not configured for this workspace.", 404);
  let configuration: Record<string, unknown>;
  try {
    configuration = JSON.parse(adapter.configuration || "{}");
  } catch {
    throw new MondayWorkFormsError("Monday adapter configuration is invalid; WorkForm setup is unavailable.", 409);
  }
  const apiToken = getMondayApiToken();
  if (!apiToken) {
    throw new MondayWorkFormsError(
      "Monday API is not configured. Add the Monday personal API token as the MONDAY_API_TOKEN Replit Secret before WorkForms setup.",
      503,
    );
  }
  const savedMapping = configuration.workForm as MondayWorkFormMapping | undefined;
  const client = createMondayWorkFormsClient(apiToken);
  const adapterApi = createMondayWorkFormsAdapter(client.graphql.bind(client), {
    persistMapping: mapping => persistMondayWorkFormMapping(adapterId, mapping),
  });
  return adapterApi.ensure({ ...setup, mapping: savedMapping || null });
}

const webhookEnvelope = z.object({
  challenge: z.string().min(1).max(512).optional(),
  event: z.object({
    boardId: z.union([z.string().min(1).max(100), z.number().int().positive().safe()]),
    pulseId: z.union([z.string().min(1).max(100), z.number().int().positive().safe()]),
    type: z.string().min(1).max(100).optional(),
    triggerUuid: z.string().max(200).optional(),
  }).passthrough().optional(),
}).passthrough();

export type MondayWorkFormWebhookStage = {
  kind: "challenge" | "submission";
  challenge?: string;
  boardId?: string;
  itemId?: string;
};

/**
 * Validate webhook envelope and require caller-provided authentication for events.
 * A challenge proves endpoint control only; it is not sender authentication.
 */
export async function stageMondayWorkFormWebhook(
  payload: unknown,
  authenticateEvent: (payload: unknown) => Promise<boolean>,
  expectedBoardId?: string,
): Promise<MondayWorkFormWebhookStage> {
  const parsed = webhookEnvelope.safeParse(payload);
  if (!parsed.success) throw new MondayWorkFormsError("Invalid Monday webhook payload.");
  if (parsed.data.challenge) return { kind: "challenge", challenge: parsed.data.challenge };
  if (!parsed.data.event) throw new MondayWorkFormsError("Monday webhook event is missing.");
  if (!(await authenticateEvent(payload))) throw new MondayWorkFormsError("Monday webhook authentication failed.", 401);
  const boardId = nonEmptyId(parsed.data.event.boardId, "webhook board ID");
  const itemId = nonEmptyId(parsed.data.event.pulseId, "submission item ID");
  if (expectedBoardId && boardId !== expectedBoardId)
    throw new MondayWorkFormsError("Monday webhook board is outside the configured WorkForm scope.", 403);
  return { kind: "submission", boardId, itemId };
}

/** Construct the WorkForms-enabled Monday client without changing legacy sync defaults. */
export function createMondayWorkFormsClient(apiKey: string) {
  return new MondayClient({ apiKey, apiVersion: MONDAY_WORKFORMS_API_VERSION });
}

/** GraphQL equivalent of the uploaded create_webhook example, with resolved IDs. */
export async function registerMondayBoardWebhook(
  graphql: MondayGraphql,
  input: { boardId: string; url: string; columnId?: string; event?: "change_column_value" | "create_item" },
): Promise<{ id: string; boardId: string }> {
  const boardId = input.boardId.trim();
  let callback: URL;
  try { callback = new URL(input.url); } catch { throw new MondayWorkFormsError("Monday webhook URL must be a valid HTTPS URL."); }
  if (!boardId || callback.protocol !== "https:") {
    throw new MondayWorkFormsError("Monday webhook registration requires a board ID and HTTPS callback URL.");
  }
  const columnId = input.columnId?.trim();
  if (columnId && input.event === "create_item") {
    throw new MondayWorkFormsError("A create-item webhook cannot be scoped to one column.");
  }
  const query = columnId ? `
    mutation RegisterVROColumnWebhook($boardId: ID!, $url: String!, $config: JSON!) {
      create_webhook(board_id: $boardId, url: $url, event: change_specific_column_value, config: $config) {
        id
        board_id
      }
    }
  ` : input.event === "create_item" ? `
    mutation RegisterVROItemCreatedWebhook($boardId: ID!, $url: String!) {
      create_webhook(board_id: $boardId, url: $url, event: create_item) {
        id
        board_id
      }
    }
  ` : `
    mutation RegisterVROWebhook($boardId: ID!, $url: String!) {
      create_webhook(board_id: $boardId, url: $url, event: change_column_value) {
        id
        board_id
      }
    }
  `;
  const variables: Record<string, unknown> = { boardId, url: callback.toString() };
  if (columnId) variables.config = { columnId };
  const result = await graphql<{ create_webhook: { id: string | number; board_id: string | number } | null }>(query, variables);
  if (!result.create_webhook || String(result.create_webhook.board_id) !== boardId) {
    throw new MondayWorkFormsError("Monday webhook registration did not return the requested board.", 502);
  }
  return { id: nonEmptyId(result.create_webhook.id, "webhook ID"), boardId };
}

const mondayEventSchema = z.object({
  boardId: z.union([z.string().min(1).max(100), z.number().int().positive().safe()]),
  pulseId: z.union([z.string().min(1).max(100), z.number().int().positive().safe()]).optional(),
  itemId: z.union([z.string().min(1).max(100), z.number().int().positive().safe()]).optional(),
  type: z.string().min(1).max(100).optional(),
  columnId: z.union([z.string().min(1).max(100), z.number().int().positive().safe()]).optional(),
  triggerUuid: z.string().min(1).max(200).optional(),
}).passthrough();
const mondayWebhookRouteBody = z.object({
  challenge: z.string().min(1).max(512).optional(),
  event: mondayEventSchema.optional(),
}).passthrough();

export type MondayWebhookEvent = z.infer<typeof mondayEventSchema>;
export type MondayWebhookRequestAuthenticator = (req: Request, payload: unknown) => Promise<boolean>;

/**
 * Verifies the Authorization JWT using Monday's app Signing Secret and the
 * exact endpoint audience registered with Monday. Challenge requests never use
 * this path and do not authenticate event deliveries.
 */
export function createMondayWebhookJwtAuthenticator(
  secret: string | undefined,
  expectedAudience: string | undefined,
): MondayWebhookRequestAuthenticator {
  return async (req) => {
    if (!secret || !expectedAudience) return false;
    const authorization = req.get("authorization") || "";
    const token = authorization.replace(/^(?:Bearer|JWT)\s+/i, "").trim();
    const segments = token.split(".");
    if (segments.length !== 3) return false;
    try {
      const header = JSON.parse(Buffer.from(segments[0], "base64url").toString("utf8"));
      const claims = JSON.parse(Buffer.from(segments[1], "base64url").toString("utf8"));
      const now = Date.now() / 1000;
      if (header.alg !== "HS256" || !Number.isFinite(claims.exp) || claims.exp <= now ||
          !Number.isFinite(claims.iat) || claims.iat > now + 30 || claims.iat < now - 300 ||
          claims.exp > now + 360 || claims.aud !== expectedAudience) return false;
      const expected = createHmac("sha256", secret).update(`${segments[0]}.${segments[1]}`).digest();
      const supplied = Buffer.from(segments[2], "base64url");
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
      return true;
    } catch {
      return false;
    }
  };
}

export interface MondayWebhookStore {
  getMcpAdapters(): Promise<Array<{ id: string; adapterType: string; configuration: string | null }>>;
  getWebhookEndpoint?(id: string): Promise<{
    id: string;
    mcpAdapterId: string | null;
    endpointPath: string;
    secretToken: string | null;
    isEnabled: string | null;
  } | undefined>;
  createWebhookEvent(event: {
    webhookEndpointId?: string | null;
    eventType?: string | null;
    externalEventId?: string | null;
    payload: string;
    headers?: string | null;
    signatureValid?: string | null;
    status?: string | null;
    processingError?: string | null;
  }): Promise<unknown>;
}

export function createMondayWebhookHandler(options: {
  store: MondayWebhookStore;
  authenticate: MondayWebhookRequestAuthenticator;
  authenticationConfigured?: boolean;
  webhookEndpointId?: string;
  adapterId?: string | null;
  authenticationMethod?: "jwt" | "endpoint_secret";
}) {
  return async (req: Request, res: Response) => {
    if (!req.is("application/json")) {
      res.status(415).json({ error: "Monday webhook requires application/json." });
      return;
    }
    const originalBody = (req as Request & { rawBody?: unknown }).rawBody;
    if (Buffer.isBuffer(originalBody) && originalBody.byteLength > 32 * 1024) {
      res.status(413).json({ error: "Monday webhook payload exceeds the 32 KB limit." });
      return;
    }
    const parsed = mondayWebhookRouteBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid Monday webhook payload." });
      return;
    }
    // The uploaded sample's challenge exchange only proves endpoint control.
    if (parsed.data.challenge) {
      res.status(200).json({ challenge: parsed.data.challenge });
      return;
    }
    const event = parsed.data.event;
    if (!event) {
      res.status(400).json({ error: "Monday webhook event is missing." });
      return;
    }
    if (options.authenticationConfigured === false) {
      res.status(503).json({ error: "Monday webhook event ingress is paused because signing credentials or the endpoint audience are not configured." });
      return;
    }
    const rawPayload = JSON.stringify(req.body);
    if (Buffer.byteLength(rawPayload, "utf8") > 32 * 1024) {
      res.status(413).json({ error: "Monday webhook payload exceeds the 32 KB limit." });
      return;
    }
    let authenticated = false;
    try { authenticated = await options.authenticate(req, req.body); } catch { authenticated = false; }
    if (!authenticated) {
      res.status(401).json({ error: "Monday webhook authentication failed." });
      return;
    }
    const suppliedEventType = event.type || (event.columnId != null ? "change_column_value" : "");
    if (!["create_item", "create_pulse", "change_column_value", "change_status_column_value", "change_specific_column_value",
      "update_column_value", "column_value_changed"].includes(suppliedEventType)) {
      res.status(422).json({ error: "Unsupported Monday webhook event type." });
      return;
    }
    const eventType = suppliedEventType === "create_item" || suppliedEventType === "create_pulse"
      ? "create_item" : "change_column_value";
    const boardId = String(event.boardId);
    const itemIdValue = event.itemId ?? event.pulseId;
    if (itemIdValue == null) {
      res.status(400).json({ error: "Monday webhook event is missing its item ID." });
      return;
    }
    const itemId = String(itemIdValue);
    try {
      const adapters = await options.store.getMcpAdapters();
      const matching = adapters.flatMap(adapter => {
        if (adapter.adapterType !== "monday" || (options.adapterId && adapter.id !== options.adapterId)) return [];
        try {
          const configuration = JSON.parse(adapter.configuration || "{}");
          const mapping = configuration.workForm as MondayWorkFormMapping | undefined;
          const vroMapping = configuration.mondayVroMapping as { boardId?: string; columns?: Record<string, unknown> } | undefined;
          return mapping?.boardId === boardId || vroMapping?.boardId === boardId
            ? [{ adapter, mapping, vroMapping }]
            : [];
        } catch { return []; }
      });
      if (matching.length !== 1) {
        res.status(403).json({ error: "Monday webhook board is not uniquely mapped to a configured VRO intake or saved VRO field mapping." });
        return;
      }
      const { mapping, vroMapping } = matching[0];
      if (eventType === "change_column_value" && event.columnId != null) {
        const mappedColumnIds = new Set([
          ...Object.values(mapping?.columnIds || {}),
          ...Object.keys(vroMapping?.columns || {}),
        ].map(String));
        if (!mappedColumnIds.has(String(event.columnId))) {
          res.status(202).json({ status: "ignored", reason: "unmapped_column", boardId, itemId });
          return;
        }
      }
      const externalEventId = createHash("sha256").update(rawPayload).digest("hex");
      // Durable inbox receipt only: webhook values are untrusted notifications,
      // so downstream processing must re-read the item before using any source data.
      await options.store.createWebhookEvent({
        webhookEndpointId: options.webhookEndpointId,
        eventType: `monday:${eventType}`,
        externalEventId,
        payload: rawPayload,
        headers: JSON.stringify({
          "content-type": req.get("content-type") || "",
          "user-agent": req.get("user-agent") || "",
        }),
        signatureValid: options.authenticationMethod === "endpoint_secret" ? "endpoint_secret" : "true",
        status: "received",
      });
      res.status(202).json({ status: "received", boardId, itemId, eventId: externalEventId });
    } catch {
      // Monday should retry when durable capture is unavailable.
      res.status(503).json({ error: "Monday webhook could not be durably recorded; retry delivery." });
    }
  };
}

export function registerMondayWebhookRoutes(app: Express, options?: {
  store?: MondayWebhookStore;
  authenticate?: MondayWebhookRequestAuthenticator;
  authenticationConfigured?: boolean;
  startWorker?: boolean;
}) {
  const signingSecret = process.env.MONDAY_WEBHOOK_JWT_SECRET;
  const endpointAudience = process.env.MONDAY_WEBHOOK_ENDPOINT_URL;
  const handler = createMondayWebhookHandler({
    store: options?.store || storage,
    authenticate: options?.authenticate || createMondayWebhookJwtAuthenticator(signingSecret, endpointAudience),
    authenticationConfigured: options?.authenticationConfigured ?? Boolean(options?.authenticate || (signingSecret && endpointAudience)),
  });
  app.post("/api/monday-webhook", handler);
  app.post("/api/monday-webhook/:endpointId/:token", async (req, res) => {
    try {
      const endpoint = await (options?.store || storage).getWebhookEndpoint?.(req.params.endpointId);
      if (!endpoint || endpoint.isEnabled !== "true" ||
          endpoint.endpointPath !== `/api/monday-webhook/${endpoint.id}` ||
          !endpoint.secretToken || !/^[A-Za-z0-9_-]{40,100}$/.test(req.params.token)) {
        res.status(404).json({ error: "Monday webhook endpoint not found." });
        return;
      }
      const expected = Buffer.from(endpoint.secretToken, "hex");
      const supplied = createHash("sha256").update(req.params.token).digest();
      if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
        res.status(401).json({ error: "Monday webhook endpoint authentication failed." });
        return;
      }
      const endpointHandler = createMondayWebhookHandler({
        store: options?.store || storage,
        authenticate: async () => true,
        authenticationConfigured: true,
        webhookEndpointId: endpoint.id,
        adapterId: endpoint.mcpAdapterId,
        authenticationMethod: "endpoint_secret",
      });
      await endpointHandler(req, res);
    } catch {
      res.status(503).json({ error: "Monday webhook endpoint could not be verified." });
    }
  });
  if (options?.startWorker ?? !options?.store) startMondayWebhookWorker();
}
