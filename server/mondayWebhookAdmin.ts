import type { Express } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import {
  VRO_IMPORTABLE_ENTITY_TYPES,
  VRO_SAFE_ENTITY_TYPES,
  VRO_WATERFALL_ENTITY_TYPES,
  type VroImportableEntityType,
} from "@shared/vroOntology";
import { getExplicitRequestConfigId, storage } from "./storage";
import { accessPolicy } from "./roleMiddleware";
import { isAllianzVroCompany } from "./vroAgentStore";
import { getMondayApiToken, MondayClient, MONDAY_PREVIEW_MAX_ITEMS } from "./mondayClient";
import { registerMondayBoardWebhook } from "./mondayWorkForms";
import { getVroMappedTarget, resolveVroCanonicalReferenceReadOnly } from "./vroMappingService";
import { buildMondayMappingPreview } from "./mondayMappingPreview";

export type MondayVroMethodology = "waterfall" | "safe";

const WATERFALL_PROJECT_FIELDS = new Set(["waterfallphase", "waterfallmilestone", "wbscode"]);
const SAFE_PROJECT_FIELDS = new Set(["artid", "piid", "featureid", "storyid"]);

/** Reject flat project fields that belong to the other explicit methodology profile. */
export function validateMondayProjectProfileField(
  entityType: VroImportableEntityType,
  targetField: string,
  methodology?: MondayVroMethodology,
): string | null {
  const isWaterfallEntity = VRO_WATERFALL_ENTITY_TYPES.includes(entityType as (typeof VRO_WATERFALL_ENTITY_TYPES)[number]);
  const isSafeEntity = VRO_SAFE_ENTITY_TYPES.includes(entityType as (typeof VRO_SAFE_ENTITY_TYPES)[number]);
  if (isWaterfallEntity && methodology !== "waterfall") return "Waterfall plan items require the Waterfall profile.";
  if (isSafeEntity && methodology !== "safe") return "SAFe plan items require the SAFe profile.";
  const mappedTarget = getVroMappedTarget(entityType, targetField);
  if (mappedTarget?.kind === "relationship") {
    const relationshipTarget = mappedTarget.relationship.entityType;
    const relationshipIsWaterfall = VRO_WATERFALL_ENTITY_TYPES.includes(
      relationshipTarget as (typeof VRO_WATERFALL_ENTITY_TYPES)[number],
    );
    const relationshipIsSafe = VRO_SAFE_ENTITY_TYPES.includes(
      relationshipTarget as (typeof VRO_SAFE_ENTITY_TYPES)[number],
    );
    if (relationshipIsWaterfall && methodology !== "waterfall") {
      return `Waterfall relationship "${targetField}" cannot be mapped outside the Waterfall profile.`;
    }
    if (relationshipIsSafe && methodology !== "safe") {
      return `SAFe relationship "${targetField}" cannot be mapped outside the SAFe profile.`;
    }
  }
  if (!methodology || entityType !== "project") return null;
  const normalized = targetField.replaceAll("_", "").toLowerCase();
  if (methodology === "waterfall" && SAFE_PROJECT_FIELDS.has(normalized)) {
    return `SAFe project field "${targetField}" cannot be mapped in a Waterfall profile.`;
  }
  if (methodology === "safe" && WATERFALL_PROJECT_FIELDS.has(normalized)) {
    return `Waterfall project field "${targetField}" cannot be mapped in a SAFe profile.`;
  }
  return null;
}

const registrationSchema = z.object({
  adapterId: z.string().min(1).max(100),
  boardId: z.string().min(1).max(100),
  entityType: z.enum(VRO_IMPORTABLE_ENTITY_TYPES),
  methodology: z.enum(["waterfall", "safe"]).optional(),
  columns: z.record(z.object({
    targetField: z.string().trim().min(1).max(100),
  }).strict()).refine(columns => Object.keys(columns).length > 0 && Object.keys(columns).length <= 20),
  itemLinks: z.record(z.object({
    entityType: z.enum(VRO_IMPORTABLE_ENTITY_TYPES),
    entityId: z.string().min(1).max(200),
  }).strict()).optional(),
}).strict();

export function isFinanceActualMondayColumn(title: string): boolean {
  const normalized = title.trim().replace(/\s*\([^)]*\)\s*$/, "").replace(/\s*[$€£]\s*$/, "").trim();
  return /^(realized financial value|finance[- ]validated cash|actual realized value)$/i.test(normalized);
}

export function validateMappedColumns(
  columns: Record<string, { targetField: string }>,
  availableColumns: Array<{ id: string; title: string; type: string }>,
  entityType: VroImportableEntityType = "business_case",
  methodology?: MondayVroMethodology,
): string | null {
  if (!VRO_IMPORTABLE_ENTITY_TYPES.includes(entityType)) {
    return `Unsupported Monday VRO entity type "${String(entityType)}".`;
  }
  if (methodology !== undefined && methodology !== "waterfall" && methodology !== "safe") {
    return `Unsupported Monday VRO methodology "${String(methodology)}".`;
  }
  const isNativePlan = VRO_WATERFALL_ENTITY_TYPES.includes(entityType as (typeof VRO_WATERFALL_ENTITY_TYPES)[number]) ||
    VRO_SAFE_ENTITY_TYPES.includes(entityType as (typeof VRO_SAFE_ENTITY_TYPES)[number]);
  if (isNativePlan && !methodology) {
    return "Choose the methodology profile required by this native plan item.";
  }
  if (methodology && entityType !== "project" && !isNativePlan) {
    return "A Waterfall or SAFe methodology profile can only be selected for projects or native plan items.";
  }
  const byId = new Map(availableColumns.map(column => [column.id, column]));
  const seenTargets = new Set<string>();
  let hasNativeProjectField = false;
  for (const [columnId, mapping] of Object.entries(columns)) {
    if (seenTargets.has(mapping.targetField)) return `VRO target "${mapping.targetField}" is mapped more than once.`;
    seenTargets.add(mapping.targetField);
    const column = byId.get(columnId);
    if (!column) return `Monday column ${columnId} is not available on this board.`;
    if (isFinanceActualMondayColumn(column.title)) {
      return `The Finance actual column "${column.title}" cannot be used as an AI/model input. Map the separate modeled-value column instead.`;
    }
    const profileError = validateMondayProjectProfileField(entityType, mapping.targetField, methodology);
    if (profileError) return profileError;
    const normalizedTarget = mapping.targetField.replaceAll("_", "").toLowerCase();
    hasNativeProjectField ||= WATERFALL_PROJECT_FIELDS.has(normalizedTarget) || SAFE_PROJECT_FIELDS.has(normalizedTarget);
    const mappedTarget = mapping.targetField === "modeledValue"
      ? "number"
      : mapping.targetField === "evaluationNotes"
        ? "text"
        : getVroMappedTarget(entityType, mapping.targetField)?.kind;
    const kind = mappedTarget === "relationship" ? "text" : mappedTarget;
    if (!kind) return `"${mapping.targetField}" is not a supported ${entityType.replaceAll("_", " ")} ontology field.`;
    const columnType = column.type.toLowerCase();
    const isCompatible = kind === "number"
      ? ["numbers", "numeric", "formula", "rating"].includes(columnType)
      : kind === "date"
        ? ["date", "timeline"].includes(columnType)
        : kind === "boolean"
          ? ["checkbox", "boolean", "status", "dropdown", "text", "long_text"].includes(columnType)
          : kind === "json"
            ? ["text", "long_text", "rich_text"].includes(columnType)
            : ["text", "long_text", "rich_text", "status", "dropdown", "color", "people", "email", "phone", "link"].includes(columnType);
    if (!isCompatible) {
      return `The ${kind} mapping for "${mapping.targetField}" cannot use Monday column "${column.title}" (${column.type}).`;
    }
  }
  if (entityType === "project" && hasNativeProjectField && !methodology) {
    return "Choose Waterfall or SAFe explicitly before mapping native project plan fields.";
  }
  return null;
}

function webhookBaseUrl(): string {
  const raw = process.env.MONDAY_WEBHOOK_PUBLIC_BASE_URL?.trim();
  if (!raw) throw new Error("Set MONDAY_WEBHOOK_PUBLIC_BASE_URL to the published HTTPS app origin before registering Monday webhooks.");
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("MONDAY_WEBHOOK_PUBLIC_BASE_URL is not a valid URL."); }
  if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash ||
      url.hostname.endsWith(".replit.dev") || url.hostname.endsWith(".picard.replit.dev")) {
    throw new Error("Monday callbacks require the published HTTPS app origin, not a development preview URL.");
  }
  return url.origin;
}

export function registerMondayWebhookAdminRoutes(app: Express) {
  const admin = accessPolicy.requireRoles("admin");
  app.get("/api/admin/monday-vro/setup", admin, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      const token = getMondayApiToken();
      if (!token) {
        res.status(503).json({ error: "The Monday API token is not configured in Replit Secrets." });
        return;
      }
      const [adapters, boards] = await Promise.all([
        storage.getMcpAdapters(),
        new MondayClient({ apiKey: token }).getBoards(),
      ]);
      const mondayAdapters = adapters
        .filter(adapter => adapter.adapterType === "monday")
        .map(adapter => {
          let mapping: unknown = null;
          try {
            const configuration = JSON.parse(adapter.configuration || "{}") as Record<string, unknown>;
            mapping = configuration.mondayVroMapping || null;
          } catch {
            // Keep malformed adapter configuration visible without exposing it.
          }
          return { id: adapter.id, name: adapter.name, status: adapter.status, mapping };
        });
      const adapterIds = new Set(mondayAdapters.map(adapter => adapter.id));
      const endpoints = (await storage.getWebhookEndpoints())
        .filter(endpoint => endpoint.mcpAdapterId && adapterIds.has(endpoint.mcpAdapterId))
        .map(endpoint => ({
          id: endpoint.id,
          name: endpoint.name,
          enabled: endpoint.isEnabled === "true",
          endpointPath: endpoint.endpointPath,
          eventTypes: endpoint.eventTypes,
          createdAt: endpoint.createdAt,
        }));
      res.json({
        tokenConfigured: true,
        callbackConfigured: Boolean(process.env.MONDAY_WEBHOOK_PUBLIC_BASE_URL),
        adapters: mondayAdapters,
        boards: boards.map(board => ({ id: board.id, name: board.name, state: board.state, kind: board.board_kind })),
        endpoints,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load Monday API setup.";
      res.status(502).json({ error: message });
    }
  });

  app.get("/api/admin/monday-vro/boards/:boardId/columns", admin, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      const token = getMondayApiToken();
      if (!token) {
        res.status(503).json({ error: "The Monday API token is not configured in Replit Secrets." });
        return;
      }
      const board = await new MondayClient({ apiKey: token }).getBoard(req.params.boardId);
      const columns = await new MondayClient({ apiKey: token }).getBoardColumns(board.id);
      res.json({ board: { id: board.id, name: board.name }, columns });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to read Monday board columns.";
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/admin/monday-vro/preview", admin, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      const parsed = registrationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid Monday mapping preview request.", details: parsed.error.issues });
        return;
      }
      const request = parsed.data;
      if (request.methodology && Object.values(request.itemLinks || {}).some(link => link.entityType !== "project")) {
        res.status(400).json({ error: "Project methodology mappings cannot override rows to a different VRO entity type." });
        return;
      }
      const token = getMondayApiToken();
      if (!token) {
        res.status(503).json({ error: "The Monday API token is not configured in Replit Secrets." });
        return;
      }
      const adapters = await storage.getMcpAdapters();
      if (!adapters.some(adapter => adapter.id === request.adapterId && adapter.adapterType === "monday")) {
        res.status(404).json({ error: "The selected Monday API adapter was not found." });
        return;
      }
      const client = new MondayClient({ apiKey: token });
      const [board, mondayColumns, itemPreview] = await Promise.all([
        client.getBoard(request.boardId),
        client.getBoardColumns(request.boardId),
        client.getItemsForPreview(request.boardId),
      ]);
      if (Object.keys(request.columns).some(columnId => !mondayColumns.some(column => column.id === columnId))) {
        res.status(400).json({ error: "At least one mapped column does not exist on the selected Monday board." });
        return;
      }
      const mappingError = validateMappedColumns(request.columns, mondayColumns, request.entityType, request.methodology);
      if (mappingError) {
        res.status(400).json({ error: mappingError });
        return;
      }
      const preview = await buildMondayMappingPreview({
        boardId: board.id,
        boardName: board.name,
        entityType: request.entityType,
        methodology: request.methodology,
        columns: request.columns,
        mondayColumns,
        items: itemPreview.items,
        limited: itemPreview.limited,
        sourceLimit: MONDAY_PREVIEW_MAX_ITEMS,
      }, (entityType, reference) => resolveVroCanonicalReferenceReadOnly(configId, entityType, reference));
      res.json(preview);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to preview the Monday mapping.";
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/admin/monday-vro/webhooks/register", admin, async (req, res) => {
    let endpointId: string | undefined;
    let adapterIdForRollback: string | undefined;
    let originalAdapterConfiguration: string | null | undefined;
    const remoteWebhookIds: string[] = [];
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      const request = registrationSchema.parse(req.body);
      if (request.methodology && Object.values(request.itemLinks || {}).some(link => link.entityType !== "project")) {
        res.status(400).json({ error: "Project methodology mappings cannot override rows to a different VRO entity type." });
        return;
      }
      const token = getMondayApiToken();
      if (!token) {
        res.status(503).json({ error: "The Monday API token is not configured in Replit Secrets." });
        return;
      }
      const baseUrl = webhookBaseUrl();
      const adapters = await storage.getMcpAdapters();
      const adapter = adapters.find(candidate => candidate.id === request.adapterId && candidate.adapterType === "monday");
      if (!adapter) {
        res.status(404).json({ error: "The selected Monday API adapter was not found." });
        return;
      }
      const client = new MondayClient({ apiKey: token });
      const [board, availableColumns] = await Promise.all([
        client.getBoard(request.boardId),
        client.getBoardColumns(request.boardId),
      ]);
      const knownColumns = new Set(availableColumns.map(column => column.id));
      const requestedColumns = Object.keys(request.columns);
      if (requestedColumns.some(id => !knownColumns.has(id))) {
        res.status(400).json({ error: "At least one mapped column does not exist on the selected Monday board." });
        return;
      }
      const mappingError = validateMappedColumns(request.columns, availableColumns, request.entityType, request.methodology);
      if (mappingError) {
        res.status(400).json({ error: mappingError });
        return;
      }

      const existingEndpoints = await storage.getWebhookEndpoints(adapter.sourceSystemId || undefined);
      const alreadyRegistered = existingEndpoints.some(endpoint => {
        if (endpoint.mcpAdapterId !== adapter.id || endpoint.isEnabled !== "true") return false;
        try {
          return JSON.parse(endpoint.eventTypes || "{}").boardId === request.boardId;
        } catch {
          return false;
        }
      });
      if (alreadyRegistered) {
        res.status(409).json({ error: "This board already has an active VRO webhook. Disconnect it before registering a replacement." });
        return;
      }

      const adapterConfig = (() => {
        try { return JSON.parse(adapter.configuration || "{}") as Record<string, unknown>; }
        catch { throw new Error("The Monday adapter configuration is not valid JSON; no VRO mapping was saved."); }
      })();
      originalAdapterConfiguration = adapter.configuration;
      adapterIdForRollback = adapter.id;
      adapterConfig.mondayVroMapping = {
        configId,
        boardId: request.boardId,
        entityType: request.entityType,
        ...(request.methodology ? { methodology: request.methodology } : {}),
        columns: request.columns,
        itemLinks: request.itemLinks || {},
        version: new Date().toISOString(),
      };
      await storage.updateMcpAdapter(adapter.id, { configuration: JSON.stringify(adapterConfig) });

      const secret = randomBytes(32).toString("base64url");
      const secretHash = createHash("sha256").update(secret).digest("hex");
      const endpoint = await storage.createWebhookEndpoint({
        name: `Allianz VRO — ${board.name}`,
        description: "Authenticated Monday-to-VRO temporal update feed.",
        sourceSystemId: adapter.sourceSystemId,
        mcpAdapterId: adapter.id,
        endpointPath: "/api/monday-webhook/pending",
        secretToken: secretHash,
        isEnabled: "true",
        eventTypes: JSON.stringify({ boardId: request.boardId, columns: requestedColumns }),
      });
      endpointId = endpoint.id;
      const endpointPath = `/api/monday-webhook/${endpoint.id}`;
      await storage.updateWebhookEndpoint(endpoint.id, { endpointPath });
      const callbackUrl = `${baseUrl}${endpointPath}/${secret}`;

      for (const columnId of requestedColumns) {
        const registered = await registerMondayBoardWebhook(
          (query, variables) => client.graphql(query, variables),
          { boardId: request.boardId, url: callbackUrl, columnId },
        );
        remoteWebhookIds.push(registered.id);
      }

      await storage.updateWebhookEndpoint(endpoint.id, {
        eventTypes: JSON.stringify({ boardId: request.boardId, webhookIds: remoteWebhookIds, columns: requestedColumns }),
      });
      res.status(201).json({
        status: "registered",
        boardId: request.boardId,
        boardName: board.name,
        endpointId: endpoint.id,
        mappedColumnIds: requestedColumns,
        webhookCount: remoteWebhookIds.length,
      });
    } catch (error) {
      if (remoteWebhookIds.length) {
        const token = getMondayApiToken();
        if (token) {
          const client = new MondayClient({ apiKey: token });
          for (const id of remoteWebhookIds) {
            try {
              await client.graphql(`mutation DeleteVROWebhook($webhookId: ID!) { delete_webhook(id: $webhookId) { id } }`, { webhookId: id });
            } catch {
              console.error("[Monday VRO] A partially registered webhook could not be removed.");
            }
          }
        }
      }
      if (endpointId) {
        try { await storage.deleteWebhookEndpoint(endpointId); } catch { /* Leave the failed endpoint visible for admin repair. */ }
      }
      if (adapterIdForRollback) {
        try { await storage.updateMcpAdapter(adapterIdForRollback, { configuration: originalAdapterConfiguration || "{}" }); }
        catch { console.error("[Monday VRO] Failed to restore the prior Monday field mapping after registration rollback."); }
      }
      const message = error instanceof Error ? error.message : "Monday webhook registration failed.";
      const status = /MONDAY_WEBHOOK_PUBLIC_BASE_URL|published HTTPS/i.test(message) ? 412 :
        error instanceof z.ZodError ? 400 : /not found/i.test(message) ? 404 : 502;
      res.status(status).json({ error: message });
    }
  });

  app.delete("/api/admin/monday-vro/webhooks/:endpointId", admin, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      const endpoint = await storage.getWebhookEndpoint(req.params.endpointId);
      if (!endpoint?.mcpAdapterId) {
        res.status(404).json({ error: "Monday webhook endpoint not found." });
        return;
      }
      const adapters = await storage.getMcpAdapters();
      const adapter = adapters.find(candidate => candidate.id === endpoint.mcpAdapterId && candidate.adapterType === "monday");
      if (!adapter) {
        res.status(404).json({ error: "The webhook is not attached to a Monday API adapter." });
        return;
      }
      const token = getMondayApiToken();
      if (!token) {
        res.status(503).json({ error: "The Monday API token is not configured in Replit Secrets." });
        return;
      }
      let registration: { boardId?: string; webhookIds?: string[] } = {};
      try { registration = JSON.parse(endpoint.eventTypes || "{}"); } catch { /* Unknown remote hooks cannot be deleted safely. */ }
      if (!registration.webhookIds?.length) {
        res.status(409).json({ error: "This endpoint has no recorded Monday webhook IDs, so it cannot be safely disconnected automatically." });
        return;
      }
      const client = new MondayClient({ apiKey: token });
      for (const webhookId of registration.webhookIds) {
        await client.graphql(`mutation DeleteVROWebhook($webhookId: ID!) { delete_webhook(id: $webhookId) { id } }`, { webhookId });
      }
      await storage.deleteWebhookEndpoint(endpoint.id);
      try {
        const configuration = JSON.parse(adapter.configuration || "{}") as Record<string, unknown>;
        const mapping = configuration.mondayVroMapping as { boardId?: string } | undefined;
        if (mapping?.boardId === registration.boardId) {
          delete configuration.mondayVroMapping;
          await storage.updateMcpAdapter(adapter.id, { configuration: JSON.stringify(configuration) });
        }
      } catch {
        // Remote subscription and endpoint are already removed; malformed config is left for admin repair.
      }
      res.json({ status: "disconnected", endpointId: endpoint.id });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Monday webhook disconnect failed.";
      res.status(502).json({ error: message });
    }
  });
}

