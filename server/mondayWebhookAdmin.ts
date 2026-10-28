import type { Express } from "express";
import { createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import {
  VRO_IMPORTABLE_ENTITY_TYPES,
  VRO_SAFE_ENTITY_TYPES,
  VRO_WATERFALL_ENTITY_TYPES,
  type VroImportableEntityType,
} from "@shared/vroOntology";
import { getExplicitRequestConfigId, storage } from "./storage";
import { db } from "./db";
import { accessPolicy, authenticatedUserId } from "./roleMiddleware";
import { isAllianzVroCompany } from "./vroAgentStore";
import {
  getMondayApiToken,
  MondayClient,
  MONDAY_PREVIEW_MAX_ITEMS,
  type MondayConnectionIdentity,
} from "./mondayClient";
import {
  ensureMondayWorkFormForAdapter,
  registerMondayBoardWebhook,
  type MondayWorkFormQuestion,
} from "./mondayWorkForms";
import { getVroMappedTarget, resolveVroCanonicalReferenceReadOnly } from "./vroMappingService";
import { buildMondayMappingPreview } from "./mondayMappingPreview";
import { ensureMondayVroTemporalFactSchema } from "./mondayWebhookProcessor";
import {
  mondayReviewSourceRevisionMatches,
  resolveMondayVroReviewDecisionColumns,
  syncSavedMondayVroReviewDecision,
  validateMondayOpportunityReviewSnapshot,
} from "./mondayVroReviewDecision";
import {
  previewVroTemporalGraphReset,
  resetVroTemporalGraphForConfig,
  VRO_GRAPH_RESET_CONFIRMATION,
  VroTemporalGraphPreviewChangedError,
} from "./vroTemporalGraphAdmin";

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

export function summarizeVerifiedMondayAccount(identity: MondayConnectionIdentity) {
  if (!identity.account?.id) {
    throw new Error("Monday authenticated the user but did not return an account identity.");
  }
  return {
    verified: true as const,
    userId: identity.userId,
    userName: identity.userName,
    accountId: identity.account.id,
    accountName: identity.account.name,
  };
}

const registrationSchema = z.object({
  adapterId: z.string().min(1).max(100),
  boardId: z.string().min(1).max(100),
  entityType: z.enum(VRO_IMPORTABLE_ENTITY_TYPES),
  methodology: z.enum(["waterfall", "safe"]).optional(),
  columns: z.record(z.object({
    targetField: z.string().trim().min(1).max(100),
  }).strict()).refine(columns => Object.keys(columns).length > 0 && Object.keys(columns).length <= 20),
  includeItemCreated: z.boolean().optional().default(false),
  itemLinks: z.record(z.object({
    entityType: z.enum(VRO_IMPORTABLE_ENTITY_TYPES),
    entityId: z.string().min(1).max(200),
  }).strict()).optional(),
}).strict();

export const opportunityWorkFormQuestions: MondayWorkFormQuestion[] = [
  { key: "opportunityTitle", title: "Project Opportunity title", type: "ShortText", required: true },
  { key: "basicDescription", title: "Basic Description", type: "LongText", required: true },
  {
    key: "businessSegment",
    title: "Business Segment",
    type: "SingleSelect",
    required: true,
    options: [
      "Asia Pacific (Property-Casualty)", "Corporate and Other", "Asset Management",
      "German Speaking Countries, Central Europe (Life/Health)",
      "Western & Southern Europe (Life/Health)", "Asia Pacific (Life/Health)",
      "Global Insurance Lines, Anglo Markets, Iberia, Latin America, Africa (Life/Health)",
      "Property-Casualty", "Life/Health",
      "German Speaking Countries, Central Europe (Property-Casualty)",
      "Western & Southern Europe, Allianz Direct, Allianz Partners (Property-Casualty)",
      "Global Insurance Lines, Anglo Markets, Iberia, Latin America, Africa (Property-Casualty)",
      "USA (Life/Health)", "Not sure yet",
    ],
  },
  {
    key: "opportunityType",
    title: "Opportunity Type",
    type: "SingleSelect",
    required: true,
    options: ["Innovation", "Revenue generation", "Cost reduction", "Efficiency", "Not sure yet"],
  },
  {
    key: "financialCurrency",
    title: "Financial Currency",
    type: "SingleSelect",
    required: false,
    options: ["USD", "EUR", "GBP", "Other", "Not sure yet"],
  },
  {
    key: "valueUnit",
    title: "Value Unit",
    type: "SingleSelect",
    required: false,
    options: ["currency per year", "policies per year", "claims per year", "hours per year", "percentage points", "Other", "Not sure yet"],
  },
  { key: "reportingPeriod", title: "Reporting Period", type: "ShortText", required: false },
  {
    key: "lineOfBusiness",
    title: "Line of Business",
    type: "SingleSelect",
    required: false,
    options: ["Commercial P&C", "Personal Lines", "Life & Health", "Reinsurance", "Claims Operations", "Underwriting"],
  },
  {
    key: "strategicOpportunity",
    title: "Strategic Opportunity",
    type: "SingleSelect",
    required: false,
    options: ["Yes", "No", "Not sure yet"],
  },
  {
    key: "regulatoryNature",
    title: "Regulatory Nature",
    type: "SingleSelect",
    required: false,
    options: ["Yes", "No", "Not sure yet"],
  },
  { key: "estimatedAnnualValue", title: "Estimated Annual Value", type: "Number", required: false, description: "Indicative annual benefit. Include the currency and reporting period when known." },
  { key: "estimatedImplementationCost", title: "Estimated Implementation Cost", type: "Number", required: false, description: "Indicative cost only; this is not an approved budget." },
  { key: "indicativeInvestmentAsk", title: "Indicative Investment Ask", type: "Number", required: false, description: "Requested investment for review; this is not an approved budget." },
  { key: "indicativeRoi", title: "Indicative ROI", type: "Number", required: false },
  { key: "valueRealizationStatement", title: "Value Realization Statement", type: "LongText", required: false },
  { key: "valueRealizationMetrics", title: "Value Realization Metrics", type: "LongText", required: false },
  { key: "supportingDocuments", title: "Supporting Documents", type: "File", required: false },
];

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
  const allowDevelopmentPreview = process.env.NODE_ENV !== "production" &&
    process.env.MONDAY_WEBHOOK_ALLOW_DEV_BASE_URL === "true";
  const raw = (allowDevelopmentPreview
    ? process.env.MONDAY_WEBHOOK_DEV_BASE_URL || process.env.MONDAY_WEBHOOK_PUBLIC_BASE_URL
    : process.env.MONDAY_WEBHOOK_PUBLIC_BASE_URL)?.trim();
  if (!raw) throw new Error(allowDevelopmentPreview
    ? "Set MONDAY_WEBHOOK_DEV_BASE_URL to an HTTPS development origin before registering a test webhook."
    : "Set MONDAY_WEBHOOK_PUBLIC_BASE_URL to the published HTTPS app origin before registering Monday webhooks.");
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("The configured Monday webhook base URL is not valid."); }
  const previewHost = url.hostname.endsWith(".replit.dev") || url.hostname.endsWith(".picard.replit.dev");
  if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash ||
      (previewHost && !allowDevelopmentPreview)) {
    throw new Error("Monday callbacks require an HTTPS app origin. Development preview URLs require explicit non-production opt-in.");
  }
  return url.origin;
}

export function registerMondayWebhookAdminRoutes(app: Express) {
  const admin = accessPolicy.requireRoles("admin");
  const reviewer = accessPolicy.requireRoles("admin", "editor");
  app.get("/api/vro/monday-integration/opportunity-reviews", reviewer, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      await ensureMondayVroTemporalFactSchema();
      const result = await db.execute(sql`
        SELECT review.id, review.board_id, review.item_id, review.item_name,
          review.source_revision, review.mapping_version, review.ontology_version,
          review.candidate_snapshot, review.gatekeeper_output, review.status, review.approved_entity_id,
          review.graph_projection_status, review.created_at
        FROM monday_vro_opportunity_reviews review
        WHERE review.config_id=${configId}
          AND (
            review.status='pending_review'
            OR (
              review.status='approved'
              AND review.graph_projection_status='succeeded'
              AND review.approved_entity_id IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM business_case_lifecycles lifecycle
                WHERE lifecycle.config_id=review.config_id
                  AND lifecycle.business_case_id=review.approved_entity_id
              )
            )
          )
        ORDER BY review.created_at DESC
        LIMIT 100
      `);
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ reviews: result.rows });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not load Monday opportunity reviews." });
    }
  });
  app.post("/api/vro/monday-integration/opportunity-reviews/:id/approve", reviewer, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      const reviewId = z.string().uuid().parse(req.params.id);
      const { note } = z.object({ note: z.string().trim().min(5).max(1000) }).strict().parse(req.body);
      const reviewerId = authenticatedUserId(req);
      if (!reviewerId) {
        res.status(401).json({ error: "Sign in to record a review decision." });
        return;
      }
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      await ensureMondayVroTemporalFactSchema();
      const stagedResult = await db.execute(sql`
        SELECT board_id, item_id, candidate_snapshot,
          candidate_snapshot #>> '{evidence,sourceUpdatedAt}' AS source_updated_at
        FROM monday_vro_opportunity_reviews
        WHERE id=${reviewId} AND config_id=${configId} AND status='pending_review'
      `);
      const staged = stagedResult.rows[0] as {
        board_id: string;
        item_id: string;
        candidate_snapshot: unknown;
        source_updated_at: string | null;
      } | undefined;
      if (!staged) {
        res.status(409).json({ error: "This submission is no longer pending review." });
        return;
      }
      const validationErrors = validateMondayOpportunityReviewSnapshot(staged.candidate_snapshot);
      if (validationErrors.length) {
        res.status(400).json({ error: "The Opportunity intake is incomplete.", details: validationErrors });
        return;
      }
      const token = getMondayApiToken();
      if (!token) {
        res.status(503).json({ error: "The Monday source could not be re-verified. No review decision was recorded." });
        return;
      }
      const latestItem = await new MondayClient({ apiKey: token }).getItem(staged.board_id, staged.item_id);
      if (!mondayReviewSourceRevisionMatches(staged.source_updated_at, latestItem.updated_at, false)) {
        res.status(409).json({ error: "The Monday submission changed after it was staged. Wait for the refreshed review, then try again." });
        return;
      }
      const result = await db.execute(sql`
        UPDATE monday_vro_opportunity_reviews
        SET status='approved', decision_note=${note}, reviewed_by=${reviewerId},
          reviewed_at=now(), decision_sync_status='pending', decision_sync_error=NULL,
          decision_synced_at=NULL, graph_projection_status='pending', graph_projection_error=NULL,
          graph_projected_at=NULL, approved_entity_id=COALESCE(approved_entity_id, gen_random_uuid()::text),
          updated_at=now()
        WHERE id=${reviewId} AND config_id=${configId} AND status='pending_review'
        RETURNING id, approved_entity_id
      `);
      const approved = result.rows[0] as { id: string; approved_entity_id: string } | undefined;
      if (!approved) {
        res.status(409).json({ error: "This submission is no longer pending review." });
        return;
      }
      const decisionSync = await syncSavedMondayVroReviewDecision(configId, reviewId);
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ ok: true, reviewId, approvedEntityId: approved.approved_entity_id, decisionSync });
    } catch (error) {
      res.status(error instanceof z.ZodError ? 400 : 500).json({
        error: error instanceof Error ? error.message : "Could not approve the Opportunity submission.",
      });
    }
  });
  app.post("/api/vro/monday-integration/opportunity-reviews/:id/reject", reviewer, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      const reviewId = z.string().uuid().parse(req.params.id);
      const { note } = z.object({ note: z.string().trim().min(5).max(1000) }).strict().parse(req.body);
      const reviewerId = authenticatedUserId(req);
      if (!reviewerId) {
        res.status(401).json({ error: "Sign in to record a review decision." });
        return;
      }
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      await ensureMondayVroTemporalFactSchema();
      const stagedResult = await db.execute(sql`
        SELECT board_id, item_id, candidate_snapshot
        FROM monday_vro_opportunity_reviews
        WHERE id=${reviewId} AND config_id=${configId} AND status='pending_review'
      `);
      const staged = stagedResult.rows[0] as {
        board_id: string;
        item_id: string;
        candidate_snapshot: { evidence?: { sourceUpdatedAt?: string | null } };
      } | undefined;
      if (!staged) {
        res.status(409).json({ error: "This submission is no longer pending review." });
        return;
      }
      const token = getMondayApiToken();
      if (!token) {
        res.status(503).json({ error: "The Monday source could not be re-verified. No review decision was recorded." });
        return;
      }
      const latestItem = await new MondayClient({ apiKey: token }).getItem(staged.board_id, staged.item_id);
      const stagedUpdatedAt = staged.candidate_snapshot?.evidence?.sourceUpdatedAt;
      if (!stagedUpdatedAt || !latestItem.updated_at ||
          !Number.isFinite(Date.parse(stagedUpdatedAt)) ||
          !Number.isFinite(Date.parse(latestItem.updated_at)) ||
          Date.parse(stagedUpdatedAt) !== Date.parse(latestItem.updated_at)) {
        res.status(409).json({ error: "The Monday submission changed after it was staged. Wait for the refreshed review, then try again." });
        return;
      }
      const result = await db.execute(sql`
        UPDATE monday_vro_opportunity_reviews
        SET status='rejected', decision_note=${note}, reviewed_by=${reviewerId},
          reviewed_at=now(), decision_sync_status='pending', decision_sync_error=NULL,
          decision_synced_at=NULL, updated_at=now()
        WHERE id=${reviewId} AND config_id=${configId} AND status='pending_review'
        RETURNING id
      `);
      if (!result.rows.length) {
        res.status(409).json({ error: "This submission is no longer pending review." });
        return;
      }
      const decisionSync = await syncSavedMondayVroReviewDecision(configId, reviewId);
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ ok: true, reviewId, decisionSync });
    } catch (error) {
      res.status(error instanceof z.ZodError ? 400 : 500).json({
        error: error instanceof Error ? error.message : "Could not record the review decision.",
      });
    }
  });
  app.get("/api/vro/monday-integration/decision-syncs", reviewer, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      await ensureMondayVroTemporalFactSchema();
      const result = await db.execute(sql`
        SELECT id, item_name, item_id, status, decision_sync_status, decision_sync_error,
          graph_projection_status, graph_projection_error, reviewed_at
        FROM monday_vro_opportunity_reviews
        WHERE config_id=${configId} AND status IN ('approved', 'rejected')
          AND (
            decision_sync_status IN ('pending', 'failed')
            OR (status='approved' AND graph_projection_status IN ('pending', 'failed'))
          )
        ORDER BY reviewed_at DESC NULLS LAST
        LIMIT 100
      `);
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ decisions: result.rows });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Could not load decision mirrors." });
    }
  });
  app.post("/api/vro/monday-integration/opportunity-reviews/:id/sync", reviewer, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      const reviewId = z.string().uuid().parse(req.params.id);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      await ensureMondayVroTemporalFactSchema();
      const decisionSync = await syncSavedMondayVroReviewDecision(configId, reviewId);
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ ok: decisionSync.status === "synced", reviewId, decisionSync });
    } catch (error) {
      res.status(error instanceof z.ZodError ? 400 : 500).json({
        error: error instanceof Error ? error.message : "Could not retry the Monday decision mirror.",
      });
    }
  });
  app.get("/api/vro/monday-integration/graph-reset-preview", admin, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      if (process.env.NODE_ENV === "production") {
        res.status(403).json({ error: "Graph deletion is disabled in production." });
        return;
      }
      const preview = await previewVroTemporalGraphReset(configId);
      res.setHeader("Cache-Control", "private, no-store");
      res.json({
        ...preview,
        confirmationPhrase: VRO_GRAPH_RESET_CONFIRMATION,
        scope: "Allianz development workspace",
        reversible: false,
        preservedData: ["Monday submissions and source items", "saved mappings", "review decisions and source snapshots"],
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : "Could not preview the VRO graph reset.",
      });
    }
  });
  app.post("/api/vro/monday-integration/graph-reset", admin, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      if (process.env.NODE_ENV === "production") {
        res.status(403).json({ error: "Graph deletion is disabled in production." });
        return;
      }
      const actorId = authenticatedUserId(req);
      if (!actorId) {
        res.status(401).json({ error: "Sign in as a tenant admin to reset the graph." });
        return;
      }
      const body = z.object({
        confirmationPhrase: z.literal(VRO_GRAPH_RESET_CONFIRMATION),
        expectedPreview: z.object({
          counts: z.object({
            entities: z.number().int().nonnegative(),
            entityVersions: z.number().int().nonnegative(),
            facts: z.number().int().nonnegative(),
            relationships: z.number().int().nonnegative(),
          }).strict(),
          approvedReviewsToRequeue: z.number().int().nonnegative(),
        }).strict(),
      }).strict().parse(req.body);
      const result = await resetVroTemporalGraphForConfig(configId, body.expectedPreview, actorId);
      res.setHeader("Cache-Control", "private, no-store");
      res.json({
        ok: true,
        deleted: result.counts,
        approvedReviewsQueuedForReprojection: result.approvedReviewsToRequeue,
        message: "The tenant graph projection was cleared. Source records and saved decisions were preserved.",
      });
    } catch (error) {
      if (error instanceof VroTemporalGraphPreviewChangedError) {
        res.status(409).json({ error: error.message, currentPreview: error.currentPreview });
        return;
      }
      res.status(error instanceof z.ZodError ? 400 : 500).json({
        error: error instanceof Error ? error.message : "Could not reset the VRO graph.",
      });
    }
  });
  app.get("/api/vro/monday-integration/setup", admin, async (req, res) => {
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
          let workForm: {
            boardId: string;
            state: string;
            updatedAt: string;
            formUrl: string;
          } | null = null;
          try {
            const configuration = JSON.parse(adapter.configuration || "{}") as Record<string, unknown>;
            mapping = configuration.mondayVroMapping || null;
            const savedForm = configuration.workForm as { boardId?: unknown; state?: unknown; updatedAt?: unknown; formToken?: unknown } | undefined;
            if (savedForm && typeof savedForm.boardId === "string" && typeof savedForm.formToken === "string") {
              workForm = {
                boardId: savedForm.boardId,
                state: typeof savedForm.state === "string" ? savedForm.state : "unknown",
                updatedAt: typeof savedForm.updatedAt === "string" ? savedForm.updatedAt : "",
                formUrl: `https://forms.monday.com/forms/${encodeURIComponent(savedForm.formToken)}`,
              };
            }
          } catch {
            // Keep malformed adapter configuration visible without exposing it.
          }
          return { id: adapter.id, name: adapter.name, status: adapter.status, mapping, workForm };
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
        callbackConfigured: Boolean(
          process.env.MONDAY_WEBHOOK_PUBLIC_BASE_URL ||
          (process.env.NODE_ENV !== "production" && process.env.MONDAY_WEBHOOK_ALLOW_DEV_BASE_URL === "true" &&
            process.env.MONDAY_WEBHOOK_DEV_BASE_URL),
        ),
        callbackMode: process.env.NODE_ENV !== "production" &&
          process.env.MONDAY_WEBHOOK_ALLOW_DEV_BASE_URL === "true" &&
          Boolean(process.env.MONDAY_WEBHOOK_DEV_BASE_URL)
          ? "development-test" : "published",
        adapters: mondayAdapters,
        boards: boards.map(board => ({
          id: board.id,
          name: board.name,
          state: board.state,
          kind: board.board_kind,
          workspaceId: board.workspace?.id || null,
          workspaceName: board.workspace?.name || null,
        })),
        endpoints,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load Monday API setup.";
      res.status(502).json({ error: message });
    }
  });

  app.post("/api/vro/monday-integration/verify-connection", admin, async (req, res) => {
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
      const identity = await new MondayClient({ apiKey: token }).verifyConnection();
      res.json({
        ...summarizeVerifiedMondayAccount(identity),
        verifiedAt: new Date().toISOString(),
      });
    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : "Could not verify the Monday account identity.",
      });
    }
  });

  app.post("/api/vro/monday-integration/workforms/setup", admin, async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
        res.status(403).json({ error: "Select the Allianz VRO workspace." });
        return;
      }
      const request = z.object({ adapterId: z.string().min(1).max(100) }).strict().parse(req.body);
      const token = getMondayApiToken();
      if (!token) {
        res.status(503).json({ error: "The Monday API token is not configured in Replit Secrets." });
        return;
      }
      const adapters = await storage.getMcpAdapters();
      const adapter = adapters.find(candidate => candidate.id === request.adapterId && candidate.adapterType === "monday");
      if (!adapter) {
        res.status(404).json({ error: "The selected Monday API adapter was not found." });
        return;
      }
      const client = new MondayClient({ apiKey: token });
      const intakeBoards = (await client.getBoards()).filter(board =>
        board.name.trim().toLowerCase() === "allianz project opportunity intake",
      );
      if (intakeBoards.length !== 1 || !intakeBoards[0].workspace?.id) {
        res.status(409).json({ error: "The Allianz Project Opportunity Intake board must resolve to exactly one Monday workspace." });
        return;
      }
      const mapping = await ensureMondayWorkFormForAdapter(adapter.id, {
        idempotencyKey: `${configId}:project-opportunity-intake:workform-v1`,
        workspaceId: intakeBoards[0].workspace.id,
        destinationName: "Allianz VRO Project Opportunity WorkForm Responses",
        questions: opportunityWorkFormQuestions,
      });
      resolveMondayVroReviewDecisionColumns(await client.getBoardColumns(mapping.boardId));
      res.json({
        state: mapping.state,
        boardId: mapping.boardId,
        mappedQuestionCount: Object.keys(mapping.questionIds).length,
        formUrl: `https://forms.monday.com/forms/${encodeURIComponent(mapping.formToken)}`,
        activation: "unverified",
        decisionMirror: "verified",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to set up the Allianz VRO WorkForm.";
      const status = error instanceof z.ZodError ? 400 :
        typeof error === "object" && error !== null && "status" in error && typeof error.status === "number"
          ? error.status : 502;
      res.status(status).json({ error: message });
    }
  });

  app.get("/api/vro/monday-integration/boards/:boardId/columns", admin, async (req, res) => {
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

  app.post("/api/vro/monday-integration/preview", admin, async (req, res) => {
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

  app.post("/api/vro/monday-integration/webhooks/register", admin, async (req, res) => {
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
        reviewRequired: request.entityType === "opportunity",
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
        eventTypes: JSON.stringify({
          boardId: request.boardId,
          columns: requestedColumns,
          includeItemCreated: request.includeItemCreated,
        }),
      });
      endpointId = endpoint.id;
      const endpointPath = `/api/monday-webhook/${endpoint.id}`;
      await storage.updateWebhookEndpoint(endpoint.id, { endpointPath });
      const callbackUrl = `${baseUrl}${endpointPath}/${secret}`;

      if (request.includeItemCreated) {
        const createdItemWebhook = await registerMondayBoardWebhook(
          (query, variables) => client.graphql(query, variables),
          { boardId: request.boardId, url: callbackUrl, event: "create_item" },
        );
        remoteWebhookIds.push(createdItemWebhook.id);
      }
      const changeWebhook = await registerMondayBoardWebhook(
        (query, variables) => client.graphql(query, variables),
        { boardId: request.boardId, url: callbackUrl, event: "change_column_value" },
      );
      remoteWebhookIds.push(changeWebhook.id);

      await storage.updateWebhookEndpoint(endpoint.id, {
        eventTypes: JSON.stringify({
          boardId: request.boardId,
          webhookIds: remoteWebhookIds,
          columns: requestedColumns,
          includeItemCreated: request.includeItemCreated,
        }),
      });
      res.status(201).json({
        status: "registered",
        boardId: request.boardId,
        boardName: board.name,
        endpointId: endpoint.id,
        mappedColumnIds: requestedColumns,
        webhookCount: remoteWebhookIds.length,
        itemCreatedWebhookRegistered: request.includeItemCreated,
        changeWebhookRegistered: true,
        mappedColumnCount: requestedColumns.length,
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

  app.delete("/api/vro/monday-integration/webhooks/:endpointId", admin, async (req, res) => {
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

