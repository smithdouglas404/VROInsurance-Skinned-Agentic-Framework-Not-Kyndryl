import type { Express, Request } from "express";
import { Router } from "express";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import multer from "multer";
import { PDFParse } from "pdf-parse";
import {
  mnaAgentRules,
  mnaAuditEvents,
  mnaDeals,
  mnaEvidenceSources,
  mnaMilestones,
  mnaOpportunities,
  mnaRisks,
  mnaValueEntries,
  mnaVendorRows,
  mnaWorkstreams,
  mnaChecklistItems,
  mnaValuationModels,
} from "@shared/schema";
import { calculateMnaValuation, mnaValuationAssumptionsSchema } from "@shared/mnaValuation";
import { imoCadence, mnaRiskTemplates } from "@shared/mnaImoTemplates";
import { ensureMnaImoTemplates, listMnaImoItems, summarizeMnaChecklist } from "./mnaImo";
import { calculateMnaDealMetrics, normalizeMnaVendorName } from "@shared/mnaMetrics";
import { isValidMnaRuleKey } from "@shared/mnaAgentPolicy";
import { db } from "./db";
import { registerMnaCandidateRoutes } from "./mnaCandidateRoutes";
import { mapMnaCsvRecords } from "@shared/mnaCandidateExtraction";
import { authenticatedUserId, requireRole } from "./roleMiddleware";
import { getRequestConfigId } from "./storage";
import {
  answerMnaQuestion,
  decideMnaAgentInbox,
  listMnaAgentInbox,
  listMnaAgentWorkspace,
  queueMnaAgentRun,
  resumeQueuedMnaAgentRuns,
} from "./mnaAgent";

const router = Router();
const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
const MAX_CSV_ROWS = 5000;

function actorId(req: Request): string | null {
  try {
    return authenticatedUserId(req) || null;
  } catch {
    return null;
  }
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

async function findDeal(configId: string, dealId: string) {
  const [deal] = await db.select().from(mnaDeals)
    .where(and(eq(mnaDeals.configId, configId), eq(mnaDeals.id, dealId)))
    .limit(1);
  return deal ?? null;
}

async function recordAudit(
  req: Request,
  configId: string,
  dealId: string,
  entityType: string,
  entityId: string,
  action: string,
  details: Record<string, unknown> = {},
) {
  await db.insert(mnaAuditEvents).values({
    configId,
    dealId,
    entityType,
    entityId,
    action,
    actorId: actorId(req),
    details,
  });
  if (["deal", "workstream", "milestone", "opportunity", "value_entry", "risk", "evidence", "checklist", "valuation"].includes(entityType)) {
    try {
      await queueMnaAgentRun({
        configId,
        dealId,
        triggerType: `${entityType}:${action}`,
        triggerEntityType: entityType,
        triggerEntityId: entityId,
        triggeredBy: actorId(req),
      });
    } catch (error) {
      console.error("[M&A Agent] Could not queue an insight refresh:", error instanceof Error ? error.message : error);
    }
  }
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(field.trim());
      field = "";
    } else if (char === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

function normalizedHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

const moneySchema = z.number().finite().min(0).nullable().optional();
const dateStringSchema = z.string().nullable().optional().refine(
  (value) => !value || Number.isFinite(new Date(value).getTime()),
  "Enter a valid date.",
);
const currencySchema = z.string().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase());

const createDealSchema = z.object({
  name: z.string().trim().min(2).max(200),
  acquirer: z.string().trim().min(2).max(160),
  target: z.string().trim().min(2).max(160),
  transactionSide: z.enum(["buy_side", "sell_side", "merger", "unspecified"]).default("unspecified"),
  stage: z.enum(["sourcing", "screening", "diligence", "valuation", "signing", "regulatory_review", "closing", "day_1", "integration", "optimization", "complete"]).default("integration"),
  status: z.enum(["active", "paused", "complete"]).default("active"),
  currency: currencySchema.default("USD"),
  dealValue: moneySchema,
  synergyTarget: moneySchema,
  announcedAt: dateStringSchema,
  closeDate: dateStringSchema,
  description: z.string().max(8000).nullable().optional(),
  dataClassification: z.enum(["owner_entered", "public_source", "modeled_demo"]).default("owner_entered"),
});

const patchDealSchema = createDealSchema.partial();

const createWorkstreamSchema = z.object({
  name: z.string().trim().min(2).max(200),
  owner: z.string().trim().max(200).nullable().optional(),
  status: z.enum(["not_started", "in_progress", "blocked", "complete"]).default("not_started"),
  progress: z.number().int().min(0).max(100).default(0),
  startDate: dateStringSchema,
  dueDate: dateStringSchema,
  description: z.string().max(8000).nullable().optional(),
});

const patchWorkstreamSchema = createWorkstreamSchema.partial();
const createMilestoneSchema = z.object({
  workstreamId: z.string().min(1),
  name: z.string().trim().min(2).max(200),
  status: z.enum(["not_started", "in_progress", "blocked", "complete"]).default("not_started"),
  dueDate: dateStringSchema,
  description: z.string().max(8000).nullable().optional(),
});
const patchMilestoneSchema = createMilestoneSchema.omit({ workstreamId: true }).partial();

const createOpportunitySchema = z.object({
  workstreamId: z.string().nullable().optional(),
  title: z.string().trim().min(2).max(240),
  description: z.string().max(8000).nullable().optional(),
  dataClassification: z.enum(["owner_entered", "public_source", "modeled_demo"]).default("owner_entered"),
  synergyType: z.enum(["cost", "revenue"]).default("cost"),
  owner: z.string().trim().max(200).nullable().optional(),
  category: z.string().trim().max(200).nullable().optional(),
  baselineCost: moneySchema,
  validatedRunRate: moneySchema,
  achievedRunRate: moneySchema,
  realizedRevenue: moneySchema,
  grossMarginPct: z.number().finite().min(0).max(100).nullable().optional(),
  targetPhase: z.string().trim().max(200).nullable().optional(),
  realizationSchedule: z.array(z.object({
    period: z.string().trim().min(1).max(80),
    costPct: z.number().finite().min(0).max(100),
    revenuePct: z.number().finite().min(0).max(100),
    ctaPct: z.number().finite().min(0).max(100),
  })).max(20).nullable().optional(),
  currency: currencySchema.default("USD"),
  targetRunRate: z.number().finite().min(0).default(0),
  forecastRunRate: z.number().finite().min(0).default(0),
  confidencePct: z.number().int().min(0).max(100).default(50),
  oneTimeCost: z.number().finite().min(0).default(0),
  firstBenefitDate: dateStringSchema,
  evidenceSummary: z.string().max(8000).nullable().optional(),
  evidenceSourceId: z.string().nullable().optional(),
});
const patchOpportunitySchema = createOpportunitySchema.partial();

function opportunityExtras(value: Record<string, unknown>) {
  const numberString = (key: string) => value[key] === undefined ? undefined : value[key] == null ? null : String(value[key]);
  return {
    baselineCost: numberString("baselineCost"), validatedRunRate: numberString("validatedRunRate"),
    achievedRunRate: numberString("achievedRunRate"), realizedRevenue: numberString("realizedRevenue"),
    grossMarginPct: numberString("grossMarginPct"),
  };
}

const createValueEntrySchema = z.object({
  opportunityId: z.string().nullable().optional(),
  entryType: z.enum(["baseline", "forecast", "realized_savings", "integration_cost", "dissynergy", "adjustment"]),
  periodStart: dateStringSchema,
  periodEnd: dateStringSchema,
  amount: z.number().finite(),
  currency: currencySchema.default("USD"),
  evidenceSourceId: z.string().nullable().optional(),
  evidenceNote: z.string().trim().max(4000).nullable().optional(),
  ledgerReference: z.string().trim().max(300).nullable().optional(),
});
const patchValueEntrySchema = z.object({
  opportunityId: z.string().nullable().optional(),
});

const createRiskSchema = z.object({
  workstreamId: z.string().nullable().optional(),
  title: z.string().trim().min(2).max(240),
  templateKey: z.string().trim().max(100).nullable().optional(),
  category: z.string().trim().max(100).nullable().optional(),
  probability: z.enum(["low", "medium", "high"]).nullable().optional(),
  leadingIndicators: z.string().max(8000).nullable().optional(),
  owner: z.string().trim().max(200).nullable().optional(),
  escalationTier: z.number().int().min(1).max(3).nullable().optional(),
  description: z.string().max(8000).nullable().optional(),
  dataClassification: z.enum(["owner_entered", "public_source", "modeled_demo"]).default("owner_entered"),
  severity: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  status: z.enum(["open", "mitigating", "accepted", "closed"]).default("open"),
  valueAtRisk: z.number().finite().min(0).default(0),
  currency: currencySchema.default("USD"),
  dueDate: dateStringSchema,
  mitigation: z.string().max(8000).nullable().optional(),
});
const patchRiskSchema = createRiskSchema.partial();

const sourceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SOURCE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    const name = (file.originalname || "").toLowerCase();
    const accepted = file.mimetype === "application/pdf" || file.mimetype === "text/csv"
      || name.endsWith(".pdf") || name.endsWith(".csv");
    if (accepted) callback(null, true);
    else callback(new Error("Upload a PDF or CSV file."));
  },
}).single("file");

router.get("/api/mna/agent/rules", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    const rules = await db.select().from(mnaAgentRules)
      .where(eq(mnaAgentRules.configId, configId))
      .orderBy(asc(mnaAgentRules.ruleKey), desc(mnaAgentRules.version));
    res.json(rules);
  } catch (error) {
    console.error("[M&A Agent] List rules failed:", error);
    res.status(500).json({ error: "Could not load M&A agent rules." });
  }
});

router.post("/api/mna/agent/rules", requireRole("admin", "editor"), async (req, res) => {
  const parsed = z.object({
    ruleKey: z.string().trim().min(2).max(48),
    name: z.string().trim().min(2).max(200),
    instructions: z.string().trim().min(10).max(5000),
    autonomyMode: z.enum(["hitl", "hootl"]).default("hitl"),
    changeNote: z.string().trim().max(500).nullable().optional(),
    activate: z.boolean().default(true),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid M&A agent rule.", details: parsed.error.issues });
  if (!isValidMnaRuleKey(parsed.data.ruleKey)) {
    return res.status(400).json({ error: "Rule key must start with a lowercase letter and contain only lowercase letters, numbers, or hyphens." });
  }
  try {
    const configId = await getRequestConfigId(req);
    const rule = await db.transaction(async (tx) => {
      const versions = await tx.select({ version: mnaAgentRules.version }).from(mnaAgentRules).where(and(
        eq(mnaAgentRules.configId, configId),
        eq(mnaAgentRules.ruleKey, parsed.data.ruleKey),
      )).orderBy(desc(mnaAgentRules.version)).limit(1);
      const version = (versions[0]?.version ?? 0) + 1;
      if (parsed.data.activate) {
        await tx.update(mnaAgentRules).set({ status: "superseded" }).where(and(
          eq(mnaAgentRules.configId, configId),
          eq(mnaAgentRules.ruleKey, parsed.data.ruleKey),
          eq(mnaAgentRules.status, "active"),
        ));
      }
      const [created] = await tx.insert(mnaAgentRules).values({
        configId,
        ruleKey: parsed.data.ruleKey,
        version,
        name: parsed.data.name,
        instructions: parsed.data.instructions,
        autonomyMode: parsed.data.autonomyMode,
        status: parsed.data.activate ? "active" : "draft",
        changeNote: parsed.data.changeNote ?? null,
        createdBy: actorId(req),
        activatedAt: parsed.data.activate ? new Date() : null,
      }).returning();
      return created;
    });
    if (rule.status === "active") {
      const deals = await db.select({ id: mnaDeals.id }).from(mnaDeals).where(eq(mnaDeals.configId, configId));
      await Promise.all(deals.map((deal) => queueMnaAgentRun({
        configId,
        dealId: deal.id,
        triggerType: `rule_activated:${rule.ruleKey}:v${rule.version}`,
        triggerEntityType: "agent_rule",
        triggerEntityId: rule.id,
        triggeredBy: actorId(req),
      }).catch((error) => console.error("[M&A Agent] Could not queue a rule refresh:", error))));
    }
    res.status(201).json(rule);
  } catch (error) {
    console.error("[M&A Agent] Create rule version failed:", error);
    res.status(500).json({ error: "Could not save this M&A agent rule version." });
  }
});

router.post("/api/mna/agent/rules/:ruleId/activate", requireRole("admin", "editor"), async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    const selected = await db.transaction(async (tx) => {
      const [rule] = await tx.select().from(mnaAgentRules).where(and(
        eq(mnaAgentRules.configId, configId),
        eq(mnaAgentRules.id, req.params.ruleId),
      )).limit(1);
      if (!rule) return null;
      await tx.update(mnaAgentRules).set({ status: "superseded" }).where(and(
        eq(mnaAgentRules.configId, configId),
        eq(mnaAgentRules.ruleKey, rule.ruleKey),
        eq(mnaAgentRules.status, "active"),
      ));
      const [activated] = await tx.update(mnaAgentRules).set({
        status: "active",
        activatedAt: new Date(),
      }).where(and(
        eq(mnaAgentRules.configId, configId),
        eq(mnaAgentRules.id, rule.id),
      )).returning();
      return activated;
    });
    if (!selected) return res.status(404).json({ error: "M&A agent rule version not found." });
    const deals = await db.select({ id: mnaDeals.id }).from(mnaDeals).where(eq(mnaDeals.configId, configId));
    await Promise.all(deals.map((deal) => queueMnaAgentRun({
      configId,
      dealId: deal.id,
      triggerType: `rule_activated:${selected.ruleKey}:v${selected.version}`,
      triggerEntityType: "agent_rule",
      triggerEntityId: selected.id,
      triggeredBy: actorId(req),
    }).catch((error) => console.error("[M&A Agent] Could not queue a rule refresh:", error))));
    res.json(selected);
  } catch (error) {
    console.error("[M&A Agent] Activate rule version failed:", error);
    res.status(500).json({ error: "Could not activate this M&A agent rule version." });
  }
});

router.get("/api/mna/agent/inbox", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    res.json(await listMnaAgentInbox(configId));
  } catch (error) {
    console.error("[M&A Agent] List inbox failed:", error);
    res.status(500).json({ error: "Could not load the M&A agent inbox." });
  }
});

router.post("/api/mna/agent/inbox/:itemId/decision", requireRole("admin", "editor"), async (req, res) => {
  const parsed = z.object({
    decision: z.enum(["approve", "reject", "acknowledge", "undo"]),
    note: z.string().trim().max(4000).nullable().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choose approve, reject, acknowledge, or undo." });
  try {
    const configId = await getRequestConfigId(req);
    const item = await decideMnaAgentInbox({
      configId,
      inboxId: req.params.itemId,
      decision: parsed.data.decision,
      actorId: actorId(req),
      note: parsed.data.note ?? null,
    });
    res.json(item);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the inbox decision.";
    const status = /not found/i.test(message) ? 404 : /changed|another reviewer|no longer|awaiting|safely undone/i.test(message) ? 409 : 400;
    res.status(status).json({ error: message });
  }
});

router.get("/api/mna/deals/:dealId/agent", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    const workspace = await listMnaAgentWorkspace(configId, req.params.dealId);
    if (!workspace) return res.status(404).json({ error: "Deal not found." });
    res.json(workspace);
  } catch (error) {
    console.error("[M&A Agent] Load agent workspace failed:", error);
    res.status(500).json({ error: "Could not load M&A agent insights." });
  }
});

router.post("/api/mna/deals/:dealId/agent/refresh", requireRole("admin", "editor"), async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    if (!await findDeal(configId, req.params.dealId)) return res.status(404).json({ error: "Deal not found." });
    const run = await queueMnaAgentRun({
      configId,
      dealId: req.params.dealId,
      triggerType: "manual_refresh",
      triggeredBy: actorId(req),
    });
    res.status(202).json(run);
  } catch (error) {
    console.error("[M&A Agent] Queue manual refresh failed:", error);
    res.status(500).json({ error: "Could not start the M&A agent analysis." });
  }
});

router.post("/api/mna/deals/:dealId/agent/questions", requireRole("admin", "editor"), async (req, res) => {
  const parsed = z.object({ question: z.string().trim().min(4).max(2000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a question of at least four characters." });
  try {
    const configId = await getRequestConfigId(req);
    const question = await answerMnaQuestion({
      configId,
      dealId: req.params.dealId,
      question: parsed.data.question,
      askedBy: actorId(req),
    });
    res.status(201).json(question);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Deal not found")) return res.status(404).json({ error: message });
    console.error("[M&A Agent] Question failed:", message);
    if (message.includes("unsupported numeric claim")) {
      return res.status(502).json({ error: "The AI response included an unsupported number, so it was not saved. Retry with a more focused question." });
    }
    if (message.includes("unsupported overdue claim")) {
      return res.status(502).json({ error: "The AI response misclassified a due date, so it was not saved. Retry or check the deal's current timing records." });
    }
    res.status(503).json({ error: "The configured M&A AI provider could not answer right now. Check the provider configuration and retry." });
  }
});

router.get("/api/mna/deals", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    const [deals, opportunities, values, risks] = await Promise.all([
      db.select().from(mnaDeals).where(eq(mnaDeals.configId, configId)).orderBy(desc(mnaDeals.updatedAt)),
      db.select().from(mnaOpportunities).where(eq(mnaOpportunities.configId, configId)),
      db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId)),
      db.select().from(mnaRisks).where(eq(mnaRisks.configId, configId)),
    ]);
    res.json(deals.map((deal) => {
      const dealOpportunities = opportunities.filter((row) => row.dealId === deal.id);
      return {
        ...deal,
        modeledOpportunityCount: dealOpportunities.filter((row) => row.dataClassification === "modeled_demo").length,
        metrics: calculateMnaDealMetrics({
          synergyTarget: deal.synergyTarget,
          opportunities: dealOpportunities,
          valueEntries: values.filter((row) => row.dealId === deal.id),
          risks: risks.filter((row) => row.dealId === deal.id),
        }),
      };
    }));
  } catch (error) {
    console.error("[M&A] List deals failed:", error);
    res.status(500).json({ error: "Could not load M&A deals." });
  }
});

router.post("/api/mna/deals", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = createDealSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid deal details.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const actor = actorId(req);
    const [deal] = await db.insert(mnaDeals).values({
      ...parsed.data,
      dealValue: parsed.data.dealValue == null ? null : String(parsed.data.dealValue),
      synergyTarget: parsed.data.synergyTarget == null ? null : String(parsed.data.synergyTarget),
      announcedAt: parseDate(parsed.data.announcedAt),
      closeDate: parseDate(parsed.data.closeDate),
      description: parsed.data.description ?? null,
      configId,
      createdBy: actor,
    }).returning();
    await ensureMnaImoTemplates(configId, deal.id);
    await recordAudit(req, configId, deal.id, "deal", deal.id, "created", { name: deal.name });
    res.status(201).json(deal);
  } catch (error) {
    console.error("[M&A] Create deal failed:", error);
    res.status(500).json({ error: "Could not create the deal." });
  }
});

router.get("/api/mna/deals/:dealId", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    const deal = await findDeal(configId, req.params.dealId);
    if (!deal) return res.status(404).json({ error: "Deal not found." });
    const [workstreams, milestones, opportunities, values, sources, vendorRows, risks, auditEvents] = await Promise.all([
      db.select().from(mnaWorkstreams).where(and(eq(mnaWorkstreams.configId, configId), eq(mnaWorkstreams.dealId, deal.id))),
      db.select().from(mnaMilestones).where(and(eq(mnaMilestones.configId, configId), eq(mnaMilestones.dealId, deal.id))),
      db.select().from(mnaOpportunities).where(and(eq(mnaOpportunities.configId, configId), eq(mnaOpportunities.dealId, deal.id))),
      db.select().from(mnaValueEntries).where(and(eq(mnaValueEntries.configId, configId), eq(mnaValueEntries.dealId, deal.id))).orderBy(desc(mnaValueEntries.createdAt)),
      db.select().from(mnaEvidenceSources).where(and(eq(mnaEvidenceSources.configId, configId), eq(mnaEvidenceSources.dealId, deal.id))).orderBy(desc(mnaEvidenceSources.createdAt)),
      db.select().from(mnaVendorRows).where(and(eq(mnaVendorRows.configId, configId), eq(mnaVendorRows.dealId, deal.id))),
      db.select().from(mnaRisks).where(and(eq(mnaRisks.configId, configId), eq(mnaRisks.dealId, deal.id))),
      db.select().from(mnaAuditEvents).where(and(eq(mnaAuditEvents.configId, configId), eq(mnaAuditEvents.dealId, deal.id))).orderBy(desc(mnaAuditEvents.createdAt)).limit(100),
    ]);
    const metrics = calculateMnaDealMetrics({ synergyTarget: deal.synergyTarget, opportunities, valueEntries: values, risks });
    const overdueMilestones = milestones.filter((item) =>
      item.status !== "complete" && item.dueDate && item.dueDate.getTime() < Date.now(),
    );
    res.json({
      deal,
      metrics: { ...metrics, overdueMilestoneCount: overdueMilestones.length },
      workstreams,
      milestones,
      opportunities,
      valueEntries: values,
      evidenceSources: sources.map(({ extractedText, ...source }) => ({ ...source, preview: extractedText.slice(0, 1800) })),
      risks,
      auditEvents,
    });
  } catch (error) {
    console.error("[M&A] Get deal failed:", error);
    res.status(500).json({ error: "Could not load this deal." });
  }
});

router.patch("/api/mna/deals/:dealId", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = patchDealSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid deal updates.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const current = await findDeal(configId, req.params.dealId);
    if (!current) return res.status(404).json({ error: "Deal not found." });
    if (parsed.data.currency && parsed.data.currency !== current.currency) {
      const [opportunity] = await db.select({ id: mnaOpportunities.id }).from(mnaOpportunities).where(and(
        eq(mnaOpportunities.configId, configId), eq(mnaOpportunities.dealId, current.id),
      )).limit(1);
      const [entry] = await db.select({ id: mnaValueEntries.id }).from(mnaValueEntries).where(and(
        eq(mnaValueEntries.configId, configId), eq(mnaValueEntries.dealId, current.id),
      )).limit(1);
      const [risk] = await db.select({ id: mnaRisks.id }).from(mnaRisks).where(and(
        eq(mnaRisks.configId, configId), eq(mnaRisks.dealId, current.id),
      )).limit(1);
      if (opportunity || entry || risk) {
        return res.status(409).json({ error: "Deal currency cannot change after financial records exist. Add an FX conversion process before changing the currency." });
      }
    }
    const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (parsed.data.dealValue !== undefined) patch.dealValue = parsed.data.dealValue == null ? null : String(parsed.data.dealValue);
    if (parsed.data.synergyTarget !== undefined) {
      patch.synergyTarget = parsed.data.synergyTarget == null ? null : String(parsed.data.synergyTarget);
    }
    if (parsed.data.announcedAt !== undefined) patch.announcedAt = parseDate(parsed.data.announcedAt);
    if (parsed.data.closeDate !== undefined) patch.closeDate = parseDate(parsed.data.closeDate);
    const [deal] = await db.update(mnaDeals).set(patch).where(and(
      eq(mnaDeals.id, current.id),
      eq(mnaDeals.configId, configId),
    )).returning();
    await recordAudit(req, configId, deal.id, "deal", deal.id, "updated", parsed.data);
    res.json(deal);
  } catch (error) {
    console.error("[M&A] Update deal failed:", error);
    res.status(500).json({ error: "Could not update the deal." });
  }
});

router.post("/api/mna/deals/:dealId/workstreams", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = createWorkstreamSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid workstream details.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    if (!await findDeal(configId, req.params.dealId)) return res.status(404).json({ error: "Deal not found." });
    const [workstream] = await db.insert(mnaWorkstreams).values({
      ...parsed.data,
      configId,
      dealId: req.params.dealId,
      owner: parsed.data.owner ?? null,
      startDate: parseDate(parsed.data.startDate),
      dueDate: parseDate(parsed.data.dueDate),
      description: parsed.data.description ?? null,
    }).returning();
    await recordAudit(req, configId, req.params.dealId, "workstream", workstream.id, "created", { name: workstream.name });
    res.status(201).json(workstream);
  } catch (error) {
    console.error("[M&A] Create workstream failed:", error);
    res.status(500).json({ error: "Could not create the workstream." });
  }
});

router.patch("/api/mna/deals/:dealId/workstreams/:workstreamId", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = patchWorkstreamSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid workstream updates.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const [current] = await db.select().from(mnaWorkstreams).where(and(
      eq(mnaWorkstreams.configId, configId),
      eq(mnaWorkstreams.dealId, req.params.dealId),
      eq(mnaWorkstreams.id, req.params.workstreamId),
    )).limit(1);
    if (!current) return res.status(404).json({ error: "Workstream not found." });
    const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (parsed.data.startDate !== undefined) patch.startDate = parseDate(parsed.data.startDate);
    if (parsed.data.dueDate !== undefined) patch.dueDate = parseDate(parsed.data.dueDate);
    const [updated] = await db.update(mnaWorkstreams).set(patch).where(and(
      eq(mnaWorkstreams.configId, configId),
      eq(mnaWorkstreams.dealId, req.params.dealId),
      eq(mnaWorkstreams.id, current.id),
    )).returning();
    await recordAudit(req, configId, req.params.dealId, "workstream", updated.id, "updated", parsed.data);
    res.json(updated);
  } catch (error) {
    console.error("[M&A] Update workstream failed:", error);
    res.status(500).json({ error: "Could not update the workstream." });
  }
});

router.post("/api/mna/deals/:dealId/milestones", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = createMilestoneSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid milestone details.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const [workstream] = await db.select({ id: mnaWorkstreams.id }).from(mnaWorkstreams).where(and(
      eq(mnaWorkstreams.configId, configId),
      eq(mnaWorkstreams.dealId, req.params.dealId),
      eq(mnaWorkstreams.id, parsed.data.workstreamId),
    )).limit(1);
    if (!workstream) return res.status(404).json({ error: "Workstream not found in this deal." });
    const [milestone] = await db.insert(mnaMilestones).values({
      ...parsed.data,
      configId,
      dealId: req.params.dealId,
      dueDate: parseDate(parsed.data.dueDate),
      completedAt: parsed.data.status === "complete" ? new Date() : null,
      description: parsed.data.description ?? null,
    }).returning();
    await recordAudit(req, configId, req.params.dealId, "milestone", milestone.id, "created", { name: milestone.name });
    res.status(201).json(milestone);
  } catch (error) {
    console.error("[M&A] Create milestone failed:", error);
    res.status(500).json({ error: "Could not create the milestone." });
  }
});

router.patch("/api/mna/deals/:dealId/milestones/:milestoneId", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = patchMilestoneSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid milestone updates.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const [current] = await db.select().from(mnaMilestones).where(and(
      eq(mnaMilestones.configId, configId),
      eq(mnaMilestones.dealId, req.params.dealId),
      eq(mnaMilestones.id, req.params.milestoneId),
    )).limit(1);
    if (!current) return res.status(404).json({ error: "Milestone not found." });
    const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (parsed.data.dueDate !== undefined) patch.dueDate = parseDate(parsed.data.dueDate);
    if (parsed.data.status === "complete") patch.completedAt = new Date();
    if (parsed.data.status && parsed.data.status !== "complete") patch.completedAt = null;
    const [updated] = await db.update(mnaMilestones).set(patch).where(and(
      eq(mnaMilestones.configId, configId),
      eq(mnaMilestones.dealId, req.params.dealId),
      eq(mnaMilestones.id, current.id),
    )).returning();
    await recordAudit(req, configId, req.params.dealId, "milestone", updated.id, "updated", parsed.data);
    res.json(updated);
  } catch (error) {
    console.error("[M&A] Update milestone failed:", error);
    res.status(500).json({ error: "Could not update the milestone." });
  }
});

router.post("/api/mna/deals/:dealId/opportunities", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = createOpportunitySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid synergy opportunity.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const deal = await findDeal(configId, req.params.dealId);
    if (!deal) return res.status(404).json({ error: "Deal not found." });
    if (parsed.data.currency !== deal.currency) return res.status(400).json({ error: `Opportunity currency must match the deal currency (${deal.currency}); FX conversion is not configured.` });
    if (parsed.data.workstreamId) {
      const [workstream] = await db.select({ id: mnaWorkstreams.id }).from(mnaWorkstreams).where(and(
        eq(mnaWorkstreams.configId, configId),
        eq(mnaWorkstreams.dealId, req.params.dealId),
        eq(mnaWorkstreams.id, parsed.data.workstreamId),
      )).limit(1);
      if (!workstream) return res.status(400).json({ error: "Select a workstream belonging to this deal." });
    }
    if (parsed.data.evidenceSourceId) {
      const [source] = await db.select({ id: mnaEvidenceSources.id }).from(mnaEvidenceSources).where(and(
        eq(mnaEvidenceSources.configId, configId),
        eq(mnaEvidenceSources.dealId, req.params.dealId),
        eq(mnaEvidenceSources.id, parsed.data.evidenceSourceId),
      )).limit(1);
      if (!source) return res.status(400).json({ error: "Evidence source does not belong to this deal." });
    }
    const [opportunity] = await db.insert(mnaOpportunities).values({
      ...parsed.data,
      ...opportunityExtras(parsed.data),
      configId,
      dealId: req.params.dealId,
      workstreamId: parsed.data.workstreamId ?? null,
      targetRunRate: String(parsed.data.targetRunRate),
      forecastRunRate: String(parsed.data.forecastRunRate),
      oneTimeCost: String(parsed.data.oneTimeCost),
      firstBenefitDate: parseDate(parsed.data.firstBenefitDate),
      evidenceSummary: parsed.data.evidenceSummary ?? null,
      evidenceSourceId: parsed.data.evidenceSourceId ?? null,
      createdBy: actorId(req),
    }).returning();
    await recordAudit(req, configId, req.params.dealId, "opportunity", opportunity.id, "created", { title: opportunity.title });
    res.status(201).json(opportunity);
  } catch (error) {
    console.error("[M&A] Create opportunity failed:", error);
    res.status(500).json({ error: "Could not create the synergy opportunity." });
  }
});

router.patch("/api/mna/deals/:dealId/opportunities/:opportunityId", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = patchOpportunitySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid opportunity updates.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const [current] = await db.select().from(mnaOpportunities).where(and(
      eq(mnaOpportunities.configId, configId),
      eq(mnaOpportunities.dealId, req.params.dealId),
      eq(mnaOpportunities.id, req.params.opportunityId),
    )).limit(1);
    if (!current) return res.status(404).json({ error: "Opportunity not found." });
    if (parsed.data.workstreamId) {
      const [workstream] = await db.select({ id: mnaWorkstreams.id }).from(mnaWorkstreams).where(and(
        eq(mnaWorkstreams.configId, configId),
        eq(mnaWorkstreams.dealId, req.params.dealId),
        eq(mnaWorkstreams.id, parsed.data.workstreamId),
      )).limit(1);
      if (!workstream) return res.status(400).json({ error: "Select a workstream belonging to this deal." });
    }
    const patch: Record<string, unknown> = { ...parsed.data, ...opportunityExtras(parsed.data), updatedAt: new Date() };
    if (parsed.data.targetRunRate !== undefined) patch.targetRunRate = String(parsed.data.targetRunRate);
    if (parsed.data.forecastRunRate !== undefined) patch.forecastRunRate = String(parsed.data.forecastRunRate);
    if (parsed.data.oneTimeCost !== undefined) patch.oneTimeCost = String(parsed.data.oneTimeCost);
    if (parsed.data.firstBenefitDate !== undefined) patch.firstBenefitDate = parseDate(parsed.data.firstBenefitDate);
    const [updated] = await db.update(mnaOpportunities).set(patch).where(and(
      eq(mnaOpportunities.configId, configId),
      eq(mnaOpportunities.dealId, req.params.dealId),
      eq(mnaOpportunities.id, current.id),
    )).returning();
    await recordAudit(req, configId, req.params.dealId, "opportunity", updated.id, "updated", parsed.data);
    res.json(updated);
  } catch (error) {
    console.error("[M&A] Update opportunity failed:", error);
    res.status(500).json({ error: "Could not update the opportunity." });
  }
});

router.post("/api/mna/deals/:dealId/opportunities/:opportunityId/decision", requireRole("admin", "editor"), async (req, res) => {
  try {
    const body = z.object({
      decision: z.enum(["approve", "reject", "reopen"]),
      note: z.string().trim().max(4000).nullable().optional(),
    }).safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "Choose approve, reject, or reopen." });
    const configId = await getRequestConfigId(req);
    const [current] = await db.select().from(mnaOpportunities).where(and(
      eq(mnaOpportunities.configId, configId),
      eq(mnaOpportunities.dealId, req.params.dealId),
      eq(mnaOpportunities.id, req.params.opportunityId),
    )).limit(1);
    if (!current) return res.status(404).json({ error: "Opportunity not found." });
    const nextStatus = body.data.decision === "approve"
      ? "approved"
      : body.data.decision === "reject" ? "rejected" : "under_review";
    const [updated] = await db.update(mnaOpportunities).set({ status: nextStatus, updatedAt: new Date() }).where(and(
      eq(mnaOpportunities.configId, configId),
      eq(mnaOpportunities.dealId, req.params.dealId),
      eq(mnaOpportunities.id, current.id),
    )).returning();
    await recordAudit(req, configId, req.params.dealId, "opportunity", updated.id, body.data.decision, { note: body.data.note ?? null, from: current.status, to: nextStatus });
    res.json(updated);
  } catch (error) {
    console.error("[M&A] Opportunity decision failed:", error);
    res.status(500).json({ error: "Could not save the opportunity decision." });
  }
});

router.post("/api/mna/deals/:dealId/value-entries", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = createValueEntrySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid value entry.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const deal = await findDeal(configId, req.params.dealId);
    if (!deal) return res.status(404).json({ error: "Deal not found." });
    if (parsed.data.currency !== deal.currency) return res.status(400).json({ error: `Value entry currency must match the deal currency (${deal.currency}); FX conversion is not configured.` });
    if (!parsed.data.evidenceSourceId && !parsed.data.evidenceNote && !parsed.data.ledgerReference) {
      return res.status(400).json({ error: "Add a source document, ledger reference, or evidence note before submitting a value entry." });
    }
    if (parsed.data.opportunityId) {
      const [opportunity] = await db.select({ id: mnaOpportunities.id }).from(mnaOpportunities).where(and(
        eq(mnaOpportunities.configId, configId),
        eq(mnaOpportunities.dealId, req.params.dealId),
        eq(mnaOpportunities.id, parsed.data.opportunityId),
      )).limit(1);
      if (!opportunity) return res.status(400).json({ error: "Opportunity does not belong to this deal." });
    }
    if (parsed.data.evidenceSourceId) {
      const [source] = await db.select({ id: mnaEvidenceSources.id }).from(mnaEvidenceSources).where(and(
        eq(mnaEvidenceSources.configId, configId),
        eq(mnaEvidenceSources.dealId, req.params.dealId),
        eq(mnaEvidenceSources.id, parsed.data.evidenceSourceId),
      )).limit(1);
      if (!source) return res.status(400).json({ error: "Evidence source does not belong to this deal." });
    }
    const [entry] = await db.insert(mnaValueEntries).values({
      ...parsed.data,
      configId,
      dealId: req.params.dealId,
      amount: String(parsed.data.amount),
      periodStart: parseDate(parsed.data.periodStart),
      periodEnd: parseDate(parsed.data.periodEnd),
      opportunityId: parsed.data.opportunityId ?? null,
      evidenceSourceId: parsed.data.evidenceSourceId ?? null,
      verificationStatus: "pending",
      submittedBy: actorId(req),
      approvedBy: null,
      approvedAt: null,
    }).returning();
    await recordAudit(req, configId, req.params.dealId, "value_entry", entry.id, "submitted", { amount: entry.amount, entryType: entry.entryType });
    res.status(201).json(entry);
  } catch (error) {
    console.error("[M&A] Create value entry failed:", error);
    res.status(500).json({ error: "Could not submit the value entry." });
  }
});

router.patch("/api/mna/deals/:dealId/value-entries/:entryId", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = patchValueEntrySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid value-entry update." });
    const configId = await getRequestConfigId(req);
    const [current] = await db.select().from(mnaValueEntries).where(and(
      eq(mnaValueEntries.configId, configId),
      eq(mnaValueEntries.dealId, req.params.dealId),
      eq(mnaValueEntries.id, req.params.entryId),
    )).limit(1);
    if (!current) return res.status(404).json({ error: "Value entry not found." });
    if (current.verificationStatus !== "pending") {
      return res.status(409).json({ error: "Only pending value entries can be linked to an opportunity." });
    }
    const opportunityId = parsed.data.opportunityId ?? null;
    if (opportunityId) {
      const [opportunity] = await db.select({ id: mnaOpportunities.id }).from(mnaOpportunities).where(and(
        eq(mnaOpportunities.configId, configId),
        eq(mnaOpportunities.dealId, req.params.dealId),
        eq(mnaOpportunities.id, opportunityId),
      )).limit(1);
      if (!opportunity) return res.status(400).json({ error: "Opportunity does not belong to this deal." });
    }
    const [updated] = await db.update(mnaValueEntries).set({ opportunityId }).where(and(
      eq(mnaValueEntries.configId, configId),
      eq(mnaValueEntries.dealId, req.params.dealId),
      eq(mnaValueEntries.id, current.id),
      eq(mnaValueEntries.verificationStatus, "pending"),
    )).returning();
    if (!updated) return res.status(409).json({ error: "This value entry changed while it was being updated." });
    await recordAudit(req, configId, req.params.dealId, "value_entry", updated.id, opportunityId ? "linked_to_opportunity" : "unlinked_from_opportunity", { opportunityId });
    res.json(updated);
  } catch (error) {
    console.error("[M&A] Value entry link update failed:", error);
    res.status(500).json({ error: "Could not update the value-entry opportunity link." });
  }
});

router.post("/api/mna/deals/:dealId/value-entries/:entryId/decision", requireRole("admin", "editor"), async (req, res) => {
  try {
    const body = z.object({
      decision: z.enum(["approve", "reject"]),
      note: z.string().trim().max(4000).nullable().optional(),
    }).safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: "Choose approve or reject." });
    const configId = await getRequestConfigId(req);
    const [current] = await db.select().from(mnaValueEntries).where(and(
      eq(mnaValueEntries.configId, configId),
      eq(mnaValueEntries.dealId, req.params.dealId),
      eq(mnaValueEntries.id, req.params.entryId),
    )).limit(1);
    if (!current) return res.status(404).json({ error: "Value entry not found." });
    if (current.verificationStatus !== "pending") {
      return res.status(409).json({ error: "This value entry has already been decided." });
    }
    if (body.data.decision === "approve" && !current.evidenceSourceId && !current.evidenceNote && !current.ledgerReference) {
      return res.status(400).json({ error: "An entry without evidence cannot be approved." });
    }
    const reviewer = actorId(req);
    const approved = body.data.decision === "approve";
    const [updated] = await db.update(mnaValueEntries).set({
      verificationStatus: approved ? "approved" : "rejected",
      approvedBy: approved ? reviewer : null,
      approvedAt: approved ? new Date() : null,
      evidenceNote: body.data.note ? [current.evidenceNote, body.data.note].filter(Boolean).join("\n\n") : current.evidenceNote,
    }).where(and(
      eq(mnaValueEntries.configId, configId),
      eq(mnaValueEntries.dealId, req.params.dealId),
      eq(mnaValueEntries.id, current.id),
      eq(mnaValueEntries.verificationStatus, "pending"),
    )).returning();
    if (!updated) return res.status(409).json({ error: "This value entry was decided by another reviewer." });
    await recordAudit(req, configId, req.params.dealId, "value_entry", updated.id, approved ? "approved" : "rejected", { note: body.data.note ?? null, actorId: reviewer });
    res.json(updated);
  } catch (error) {
    console.error("[M&A] Value entry decision failed:", error);
    res.status(500).json({ error: "Could not save the value decision." });
  }
});

router.post("/api/mna/deals/:dealId/risks", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = createRiskSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid risk details.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const deal = await findDeal(configId, req.params.dealId);
    if (!deal) return res.status(404).json({ error: "Deal not found." });
    if (parsed.data.currency !== deal.currency) return res.status(400).json({ error: `Risk currency must match the deal currency (${deal.currency}); FX conversion is not configured.` });
    if (parsed.data.workstreamId) {
      const [workstream] = await db.select({ id: mnaWorkstreams.id }).from(mnaWorkstreams).where(and(
        eq(mnaWorkstreams.configId, configId),
        eq(mnaWorkstreams.dealId, req.params.dealId),
        eq(mnaWorkstreams.id, parsed.data.workstreamId),
      )).limit(1);
      if (!workstream) return res.status(400).json({ error: "Select a workstream belonging to this deal." });
    }
    const [risk] = await db.insert(mnaRisks).values({
      ...parsed.data,
      configId,
      dealId: req.params.dealId,
      workstreamId: parsed.data.workstreamId ?? null,
      valueAtRisk: String(parsed.data.valueAtRisk),
      dueDate: parseDate(parsed.data.dueDate),
      description: parsed.data.description ?? null,
      mitigation: parsed.data.mitigation ?? null,
    }).returning();
    await recordAudit(req, configId, req.params.dealId, "risk", risk.id, "created", { title: risk.title, valueAtRisk: risk.valueAtRisk });
    res.status(201).json(risk);
  } catch (error) {
    console.error("[M&A] Create risk failed:", error);
    res.status(500).json({ error: "Could not create the risk." });
  }
});

router.patch("/api/mna/deals/:dealId/risks/:riskId", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = patchRiskSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid risk updates.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const [current] = await db.select().from(mnaRisks).where(and(
      eq(mnaRisks.configId, configId),
      eq(mnaRisks.dealId, req.params.dealId),
      eq(mnaRisks.id, req.params.riskId),
    )).limit(1);
    if (!current) return res.status(404).json({ error: "Risk not found." });
    const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
    if (parsed.data.valueAtRisk !== undefined) patch.valueAtRisk = String(parsed.data.valueAtRisk);
    if (parsed.data.dueDate !== undefined) patch.dueDate = parseDate(parsed.data.dueDate);
    const [updated] = await db.update(mnaRisks).set(patch).where(and(
      eq(mnaRisks.configId, configId),
      eq(mnaRisks.dealId, req.params.dealId),
      eq(mnaRisks.id, current.id),
    )).returning();
    await recordAudit(req, configId, req.params.dealId, "risk", updated.id, "updated", parsed.data);
    res.json(updated);
  } catch (error) {
    console.error("[M&A] Update risk failed:", error);
    res.status(500).json({ error: "Could not update the risk." });
  }
});

router.post("/api/mna/deals/:dealId/sources", requireRole("admin", "editor"), (req, res, next) => {
  sourceUpload(req, res, (error) => {
    if (!error) return next();
    res.status(error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE" ? 413 : 400)
      .json({ error: error.message || "Could not receive the source file." });
  });
}, async (req, res) => {
  let parser: PDFParse | null = null;
  try {
    if (!req.file) return res.status(400).json({ error: "Choose a PDF or CSV file." });
    const configId = await getRequestConfigId(req);
    const deal = await findDeal(configId, req.params.dealId);
    if (!deal) return res.status(404).json({ error: "Deal not found." });
    const side = String(req.body.sourceSide || "shared");
    if (!["acquirer", "target", "shared", "finance"].includes(side)) {
      return res.status(400).json({ error: "Choose acquirer, target, shared, or finance as the source side." });
    }
    const dataClassification = String(req.body.dataClassification || "owner_entered");
    if (!["owner_entered", "public_source", "modeled_demo"].includes(dataClassification)) {
      return res.status(400).json({ error: "Choose owner-entered, public-source, or modeled-demo classification." });
    }
    const provenancePrefix = dataClassification === "modeled_demo"
      ? "Illustrative modeled demo data—not company-reported. "
      : dataClassification === "public_source" ? "Public-source record. " : "";
    const filename = req.file.originalname.slice(0, 255);
    const isCsv = filename.toLowerCase().endsWith(".csv") || req.file.mimetype === "text/csv";
    let extractedText = "";
    let pageCount: number | null = null;
    let csvRows: string[][] = [];
    let metadata: Record<string, unknown> = {};
    if (isCsv) {
      const content = req.file.buffer.toString("utf8");
      if (content.includes("\u0000")) return res.status(400).json({ error: "The CSV file is not plain text." });
      csvRows = parseCsv(content);
      if (csvRows.length < 2) return res.status(400).json({ error: "The CSV needs a header row and at least one data row." });
      if (csvRows.length - 1 > MAX_CSV_ROWS) return res.status(413).json({ error: `CSV uploads are limited to ${MAX_CSV_ROWS} rows.` });
      const headers = csvRows[0].map(normalizedHeader);
      if (side === "finance") {
        const typeIndex = headers.findIndex((header) => ["entry_type", "type"].includes(header));
        const amountIndex = headers.findIndex((header) => ["amount", "value", "actual_amount"].includes(header));
        const periodStartIndex = headers.findIndex((header) => ["period_start", "start_date", "period"].includes(header));
        const periodEndIndex = headers.findIndex((header) => ["period_end", "end_date"].includes(header));
        const ledgerIndex = headers.findIndex((header) => ["ledger_reference", "gl_reference", "reference"].includes(header));
        const noteIndex = headers.findIndex((header) => ["evidence_note", "memo", "description"].includes(header));
        const currencyIndex = headers.findIndex((header) => header === "currency");
        const acceptedTypes = new Set(["baseline", "forecast", "realized_savings", "integration_cost", "dissynergy", "adjustment"]);
        if (typeIndex < 0 || amountIndex < 0) {
          return res.status(400).json({ error: "Finance CSV needs entry_type and amount columns. Optional columns: period_start, period_end, currency, ledger_reference, evidence_note." });
        }
        const entries = csvRows.slice(1).map((cells, index) => {
          const entryType = (cells[typeIndex] || "").trim().toLowerCase();
          const rawAmount = (cells[amountIndex] || "").replace(/[,$\s]/g, "");
          const amount = Number(rawAmount);
          return {
            entryType,
            amount,
            periodStart: periodStartIndex >= 0 ? (cells[periodStartIndex] || "").trim() : "",
            periodEnd: periodEndIndex >= 0 ? (cells[periodEndIndex] || "").trim() : "",
            currency: currencyIndex >= 0 ? (cells[currencyIndex] || "USD").trim().toUpperCase() : "USD",
            ledgerReference: ledgerIndex >= 0 ? (cells[ledgerIndex] || "").trim() : "",
            evidenceNote: noteIndex >= 0 ? (cells[noteIndex] || "").trim() : "",
            sourceRow: index + 2,
          };
        }).filter((entry) => entry.entryType || entry.amount !== 0);
        if (entries.length === 0 || entries.length > MAX_CSV_ROWS) {
          return res.status(400).json({ error: "Finance CSV must contain between 1 and 5,000 value rows." });
        }
        if (entries.some((entry) => !acceptedTypes.has(entry.entryType) || !Number.isFinite(entry.amount) || !/^[A-Z]{3}$/.test(entry.currency))) {
          return res.status(400).json({ error: "Each finance row needs a supported entry_type, a numeric amount, and a three-letter currency code." });
        }
        if (entries.some((entry) => entry.currency !== deal.currency)) {
          return res.status(400).json({ error: `Finance CSV currency must match the deal currency (${deal.currency}); FX conversion is not configured.` });
        }
        const sourceText = content.slice(0, 1_000_000);
        const sourceMetadata = { headers: csvRows[0], importedValueEntryCount: entries.length, truncated: content.length > 1_000_000 };
        const [source] = await db.insert(mnaEvidenceSources).values({
          configId,
          dealId: req.params.dealId,
          filename,
          mimeType: "text/csv",
          sourceSide: "finance",
          sourceKind: "finance_csv",
          extractedText: sourceText,
          rowCount: entries.length,
          sourceMetadata,
          dataClassification,
          createdBy: actorId(req),
        }).returning();
        await db.insert(mnaValueEntries).values(entries.map((entry) => ({
          configId,
          dealId: req.params.dealId,
          opportunityId: null,
          entryType: entry.entryType,
          amount: String(entry.amount),
          periodStart: parseDate(entry.periodStart),
          periodEnd: parseDate(entry.periodEnd),
          currency: entry.currency,
          verificationStatus: "pending",
          evidenceSourceId: source.id,
          evidenceNote: [provenancePrefix + (entry.evidenceNote || ""), `Imported from ${filename}, row ${entry.sourceRow}.`].filter(Boolean).join(" "),
          ledgerReference: entry.ledgerReference || null,
          submittedBy: actorId(req),
          approvedBy: null,
          approvedAt: null,
        })));
        await recordAudit(req, configId, req.params.dealId, "evidence", source.id, "finance_csv_imported", { filename, rowCount: entries.length });
        return res.status(201).json({ ...source, preview: source.extractedText.slice(0, 1800), importedValueEntryCount: entries.length });
      }
      const vendorIndex = headers.findIndex((header) => ["vendor", "vendor_name", "supplier", "supplier_name"].includes(header));
      const spendIndex = headers.findIndex((header) => ["annual_spend", "annual_amount", "spend", "amount"].includes(header));
      const categoryIndex = headers.findIndex((header) => ["category", "spend_category", "service_category"].includes(header));
      const currencyIndex = headers.findIndex((header) => header === "currency");
      if (vendorIndex < 0) {
        return res.status(400).json({ error: "CSV needs a vendor, vendor_name, supplier, or supplier_name column." });
      }
      const parsedVendorRows = csvRows.slice(1).map((cells, index) => {
        const vendorName = (cells[vendorIndex] || "").trim();
        const rawSpend = spendIndex >= 0 ? (cells[spendIndex] || "").replace(/[,$\s]/g, "") : "";
        const annualSpend = rawSpend ? Number(rawSpend) : null;
        return {
          vendorName,
          normalizedVendor: normalizeMnaVendorName(vendorName),
          category: categoryIndex >= 0 ? (cells[categoryIndex] || "").trim() || null : null,
          annualSpend,
          currency: currencyIndex >= 0 ? (cells[currencyIndex] || "USD").trim().toUpperCase() : "USD",
          sourceRow: index + 2,
        };
      }).filter((row) => row.vendorName.length > 0);
      if (parsedVendorRows.length === 0) return res.status(400).json({ error: "No vendor names were found in the CSV." });
      if (parsedVendorRows.some((row) => row.annualSpend !== null && (!Number.isFinite(row.annualSpend) || row.annualSpend < 0))) {
        return res.status(400).json({ error: "A spend value is invalid. Use non-negative numbers in the spend column." });
      }
      if (parsedVendorRows.some((row) => !/^[A-Z]{3}$/.test(row.currency))) {
        return res.status(400).json({ error: "Currency cells must use three-letter codes such as USD or CAD." });
      }
      extractedText = content.slice(0, 1_000_000);
      const mappedRows = mapMnaCsvRecords(csvRows);
      metadata = { headers: csvRows[0], importedVendorCount: parsedVendorRows.length, records: mappedRows.records, truncated: content.length > 1_000_000 || mappedRows.truncated };
      const [source] = await db.insert(mnaEvidenceSources).values({
        configId,
        dealId: req.params.dealId,
        filename,
        mimeType: "text/csv",
        sourceSide: side,
        sourceKind: side === "finance" ? "finance_csv" : "vendor_csv",
        extractedText,
        rowCount: parsedVendorRows.length,
        sourceMetadata: metadata,
        dataClassification,
        createdBy: actorId(req),
      }).returning();
      if (side !== "finance") {
        await db.insert(mnaVendorRows).values(parsedVendorRows.map((row) => ({
          ...row,
          configId,
          dealId: req.params.dealId,
          evidenceSourceId: source.id,
          sourceSide: side,
          annualSpend: row.annualSpend === null ? null : String(row.annualSpend),
        })));
      }
      await recordAudit(req, configId, req.params.dealId, "evidence", source.id, "uploaded", { filename, sourceSide: side, rowCount: source.rowCount });
      return res.status(201).json({ ...source, preview: source.extractedText.slice(0, 1800) });
    }

    parser = new PDFParse({ data: req.file.buffer });
    const textResult = await parser.getText();
    pageCount = textResult.pages?.length || null;
    extractedText = textResult.text.slice(0, 1_000_000).trim();
    let remainingPageText = 1_000_000;
    const pages = textResult.pages.map((page) => {
      const text = page.text.slice(0, remainingPageText);
      remainingPageText -= text.length;
      return { page: page.num, text };
    }).filter(page => page.text.trim());
    metadata = { pages, truncated: textResult.text.length > 1_000_000 || remainingPageText === 0 };
    const [source] = await db.insert(mnaEvidenceSources).values({
      configId,
      dealId: req.params.dealId,
      filename,
      mimeType: "application/pdf",
      sourceSide: side,
      sourceKind: "pdf_document",
      extractedText,
      pageCount,
      sourceMetadata: metadata,
      dataClassification,
      createdBy: actorId(req),
    }).returning();
    await recordAudit(req, configId, req.params.dealId, "evidence", source.id, "uploaded", { filename, sourceSide: side, pageCount });
    res.status(201).json({ ...source, preview: source.extractedText.slice(0, 1800) });
  } catch (error) {
    console.error("[M&A] Upload source failed:", error);
    res.status(500).json({ error: "Could not process this source file." });
  } finally {
    await parser?.destroy().catch(() => undefined);
  }
});

router.get("/api/mna/deals/:dealId/sources/:sourceId", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    const [source] = await db.select().from(mnaEvidenceSources).where(and(
      eq(mnaEvidenceSources.configId, configId),
      eq(mnaEvidenceSources.dealId, req.params.dealId),
      eq(mnaEvidenceSources.id, req.params.sourceId),
    )).limit(1);
    if (!source) return res.status(404).json({ error: "Source not found." });
    res.json(source);
  } catch (error) {
    console.error("[M&A] Get source failed:", error);
    res.status(500).json({ error: "Could not load the source." });
  }
});

router.get("/api/mna/deals/:dealId/vendor-matches", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    if (!await findDeal(configId, req.params.dealId)) return res.status(404).json({ error: "Deal not found." });
    const rows = await db.select().from(mnaVendorRows).where(and(
      eq(mnaVendorRows.configId, configId),
      eq(mnaVendorRows.dealId, req.params.dealId),
    ));
    const groups = new Map<string, { key: string; acquirer: typeof rows; target: typeof rows }>();
    for (const row of rows) {
      if (!["acquirer", "target"].includes(row.sourceSide)) continue;
      const key = row.normalizedVendor;
      if (!key) continue;
      const group = groups.get(key) ?? { key, acquirer: [], target: [] };
      if (row.sourceSide === "acquirer") group.acquirer.push(row);
      if (row.sourceSide === "target") group.target.push(row);
      groups.set(key, group);
    }
    const matches = [...groups.values()]
      .filter((group) => group.acquirer.length > 0 && group.target.length > 0)
      .map((group) => ({
        normalizedVendor: group.key,
        matchType: "normalized_exact",
        reviewRequired: true,
        acquirerRows: group.acquirer.map((row) => ({
          id: row.id, vendorName: row.vendorName, category: row.category,
          annualSpend: row.annualSpend, currency: row.currency,
          sourceRow: row.sourceRow, evidenceSourceId: row.evidenceSourceId,
        })),
        targetRows: group.target.map((row) => ({
          id: row.id, vendorName: row.vendorName, category: row.category,
          annualSpend: row.annualSpend, currency: row.currency,
          sourceRow: row.sourceRow, evidenceSourceId: row.evidenceSourceId,
        })),
      }));
    res.json({ matches, matchedVendorCount: matches.length, candidatesNeedReview: true });
  } catch (error) {
    console.error("[M&A] Vendor match failed:", error);
    res.status(500).json({ error: "Could not compare the uploaded vendor files." });
  }
});

router.get("/api/mna/deals/:dealId/export.csv", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    const deal = await findDeal(configId, req.params.dealId);
    if (!deal) return res.status(404).json({ error: "Deal not found." });
    const [opportunities, values, risks, workstreams] = await Promise.all([
      db.select().from(mnaOpportunities).where(and(eq(mnaOpportunities.configId, configId), eq(mnaOpportunities.dealId, deal.id))),
      db.select().from(mnaValueEntries).where(and(eq(mnaValueEntries.configId, configId), eq(mnaValueEntries.dealId, deal.id))),
      db.select().from(mnaRisks).where(and(eq(mnaRisks.configId, configId), eq(mnaRisks.dealId, deal.id))),
      db.select().from(mnaWorkstreams).where(and(eq(mnaWorkstreams.configId, configId), eq(mnaWorkstreams.dealId, deal.id))),
    ]);
    const q = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const lines = [
      ["record_type", "name", "status", "owner_or_type", "target_run_rate", "forecast_run_rate", "amount", "currency", "evidence"].map(q).join(","),
      ...workstreams.map((row) => ["workstream", row.name, row.status, row.owner, "", "", "", deal.currency, row.description].map(q).join(",")),
      ...opportunities.map((row) => ["opportunity", row.title, row.status, row.synergyType, row.targetRunRate, row.forecastRunRate, row.oneTimeCost, row.currency, row.evidenceSummary].map(q).join(",")),
      ...values.map((row) => ["value_entry", row.entryType, row.verificationStatus, row.ledgerReference, "", "", row.amount, row.currency, row.evidenceNote].map(q).join(",")),
      ...risks.map((row) => ["risk", row.title, row.status, row.severity, "", "", row.valueAtRisk, row.currency, row.mitigation].map(q).join(",")),
    ];
    res.type("text/csv").attachment(`mna-${deal.id}-value-realization.csv`).send(lines.join("\n"));
  } catch (error) {
    console.error("[M&A] Export failed:", error);
    res.status(500).json({ error: "Could not export the deal report." });
  }
});

const imoItemSchema = z.object({
  phase: z.enum(["due_diligence", "post_merger"]),
  section: z.string().trim().min(1).max(200),
  title: z.string().trim().min(2).max(240),
  description: z.string().max(8000).optional(),
  ownerRole: z.string().trim().max(200).nullable().optional(),
  owner: z.string().trim().max(200).nullable().optional(),
  status: z.enum(["not_started", "requested", "in_progress", "blocked", "complete", "waived"]).optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).optional(),
  targetWindow: z.string().max(200).nullable().optional(),
  dueDate: dateStringSchema,
  evidenceNote: z.string().trim().max(8000).nullable().optional(),
  evidenceSourceId: z.string().nullable().optional(),
  successMeasure: z.string().max(2000).nullable().optional(),
  proposedTarget: z.string().max(2000).nullable().optional(),
  targetStatus: z.enum(["template_suggestion", "approved", "rejected"]).optional(),
}).strict();

router.get("/api/mna/deals/:dealId/imo", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    if (!await findDeal(configId, req.params.dealId)) return res.status(404).json({ error: "Deal not found." });
    await ensureMnaImoTemplates(configId, req.params.dealId);
    const items = await listMnaImoItems(configId, req.params.dealId);
    res.json({ items, summary: summarizeMnaChecklist(items), riskTemplates: mnaRiskTemplates, cadence: imoCadence });
  } catch (error) {
    console.error("[M&A IMO] Load failed:", error);
    res.status(500).json({ error: "Could not load the integration office." });
  }
});

async function validImoEvidence(configId: string, dealId: string, sourceId?: string | null) {
  if (!sourceId) return true;
  const [source] = await db.select({ id: mnaEvidenceSources.id }).from(mnaEvidenceSources).where(and(
    eq(mnaEvidenceSources.configId, configId), eq(mnaEvidenceSources.dealId, dealId), eq(mnaEvidenceSources.id, sourceId),
  )).limit(1);
  return Boolean(source);
}

router.post("/api/mna/deals/:dealId/imo/items", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = imoItemSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid checklist item.", details: parsed.error.issues });
    const configId = await getRequestConfigId(req);
    if (!await findDeal(configId, req.params.dealId)) return res.status(404).json({ error: "Deal not found." });
    if (["complete", "waived"].includes(parsed.data.status || "") && !parsed.data.evidenceNote) return res.status(400).json({ error: "Record completion or waiver evidence before closing this item." });
    if (!await validImoEvidence(configId, req.params.dealId, parsed.data.evidenceSourceId)) return res.status(400).json({ error: "Evidence must belong to this deal." });
    const [item] = await db.insert(mnaChecklistItems).values({
      ...parsed.data, configId, dealId: req.params.dealId, templateKey: `custom-${randomUUID()}`,
      dueDate: parseDate(parsed.data.dueDate), createdBy: actorId(req), dataClassification: "owner_entered",
    }).returning();
    await recordAudit(req, configId, req.params.dealId, "checklist", item.id, "created", { title: item.title, phase: item.phase });
    res.status(201).json(item);
  } catch (error) {
    console.error("[M&A IMO] Create failed:", error);
    res.status(500).json({ error: "Could not add the checklist item." });
  }
});

router.patch("/api/mna/deals/:dealId/imo/items/:itemId", requireRole("admin", "editor"), async (req, res) => {
  try {
    const parsed = imoItemSchema.partial().safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data || {}).length) return res.status(400).json({ error: "Invalid checklist update.", details: parsed.success ? [] : parsed.error.issues });
    const configId = await getRequestConfigId(req);
    const condition = and(eq(mnaChecklistItems.configId, configId), eq(mnaChecklistItems.dealId, req.params.dealId), eq(mnaChecklistItems.id, req.params.itemId));
    const [current] = await db.select().from(mnaChecklistItems).where(condition).limit(1);
    if (!current) return res.status(404).json({ error: "Checklist item not found." });
    const next = { ...current, ...parsed.data };
    if (["complete", "waived"].includes(next.status) && !next.evidenceNote?.trim()) return res.status(400).json({ error: "Record completion or waiver evidence before closing this item." });
    if (next.targetStatus === "approved" && (!next.proposedTarget?.trim() || !next.owner?.trim() || !next.evidenceNote?.trim())) return res.status(400).json({ error: "Approving a target requires its value, accountable owner and approval evidence." });
    if (!await validImoEvidence(configId, req.params.dealId, parsed.data.evidenceSourceId)) return res.status(400).json({ error: "Evidence must belong to this deal." });
    const patch = { ...parsed.data, dueDate: parsed.data.dueDate === undefined ? current.dueDate : parseDate(parsed.data.dueDate), updatedAt: new Date() };
    const [item] = await db.update(mnaChecklistItems).set(patch).where(condition).returning();
    await recordAudit(req, configId, req.params.dealId, "checklist", item.id, "updated", {
      before: { status: current.status, owner: current.owner, dueDate: current.dueDate, targetStatus: current.targetStatus },
      changes: parsed.data,
    });
    res.json(item);
  } catch (error) {
    console.error("[M&A IMO] Update failed:", error);
    res.status(500).json({ error: "Could not update the checklist item." });
  }
});

router.get("/api/mna/deals/:dealId/valuation", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    if (!await findDeal(configId, req.params.dealId)) return res.status(404).json({ error: "Deal not found." });
    const models = await db.select().from(mnaValuationModels).where(and(
      eq(mnaValuationModels.configId, configId), eq(mnaValuationModels.dealId, req.params.dealId),
    )).orderBy(desc(mnaValuationModels.version));
    res.json({ models });
  } catch (error) {
    console.error("[M&A valuation] Load failed:", error);
    res.status(500).json({ error: "Could not load valuation versions." });
  }
});

router.post("/api/mna/deals/:dealId/valuation", requireRole("admin", "editor"), async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(200), assumptions: mnaValuationAssumptionsSchema }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid valuation inputs.", details: parsed.error.issues });
  try {
    const configId = await getRequestConfigId(req);
    const deal = await findDeal(configId, req.params.dealId);
    if (!deal) return res.status(404).json({ error: "Deal not found." });
    const calculation = { ...calculateMnaValuation(parsed.data.assumptions), currency: deal.currency };
    const model = await db.transaction(async (tx) => {
      // Serializes model versions for this tenant/deal, including concurrent saves.
      await tx.execute(sql`SELECT id FROM mna_deals WHERE id=${deal.id} AND config_id=${configId} FOR UPDATE`);
      const [latest] = await tx.select().from(mnaValuationModels).where(and(
        eq(mnaValuationModels.configId, configId), eq(mnaValuationModels.dealId, deal.id),
      )).orderBy(desc(mnaValuationModels.version)).limit(1);
      const [saved] = await tx.insert(mnaValuationModels).values({
        configId, dealId: deal.id, version: (latest?.version || 0) + 1,
        name: parsed.data.name, assumptions: parsed.data.assumptions, calculation, createdBy: actorId(req),
      }).returning();
      return saved;
    });
    await recordAudit(req, configId, deal.id, "valuation", model.id, "version_created", { version: model.version, name: model.name });
    res.status(201).json(model);
  } catch (error) {
    console.error("[M&A valuation] Save failed:", error);
    res.status(500).json({ error: "Could not save the valuation model." });
  }
});

export function registerMnaRoutes(app: Express) {
  registerMnaCandidateRoutes(router, recordAudit, parseCsv, queueMnaAgentRun);
  app.use(router);
  void resumeQueuedMnaAgentRuns().catch((error) => {
    console.error("[M&A Agent] Could not resume queued analysis runs:", error instanceof Error ? error.message : error);
  });
}
