import type { Express, Request } from "express";
import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import multer from "multer";
import { PDFParse } from "pdf-parse";
import {
  mnaAuditEvents,
  mnaDeals,
  mnaEvidenceSources,
  mnaMilestones,
  mnaOpportunities,
  mnaRisks,
  mnaValueEntries,
  mnaVendorRows,
  mnaWorkstreams,
} from "@shared/schema";
import { calculateMnaDealMetrics, normalizeMnaVendorName } from "@shared/mnaMetrics";
import { db } from "./db";
import { authenticatedUserId, requireRole } from "./roleMiddleware";
import { getRequestConfigId } from "./storage";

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
  stage: z.enum(["diligence", "signing", "day_1", "integration", "optimization", "complete"]).default("integration"),
  status: z.enum(["active", "paused", "complete"]).default("active"),
  currency: currencySchema.default("USD"),
  dealValue: moneySchema,
  synergyTarget: z.number().finite().min(0).default(0),
  announcedAt: dateStringSchema,
  closeDate: dateStringSchema,
  description: z.string().max(8000).nullable().optional(),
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
  synergyType: z.enum(["cost", "revenue"]).default("cost"),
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
  description: z.string().max(8000).nullable().optional(),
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

router.get("/api/mna/deals", async (req, res) => {
  try {
    const configId = await getRequestConfigId(req);
    const [deals, opportunities, values, risks] = await Promise.all([
      db.select().from(mnaDeals).where(eq(mnaDeals.configId, configId)).orderBy(desc(mnaDeals.updatedAt)),
      db.select().from(mnaOpportunities).where(eq(mnaOpportunities.configId, configId)),
      db.select().from(mnaValueEntries).where(eq(mnaValueEntries.configId, configId)),
      db.select().from(mnaRisks).where(eq(mnaRisks.configId, configId)),
    ]);
    res.json(deals.map((deal) => ({
      ...deal,
      metrics: calculateMnaDealMetrics({
        synergyTarget: deal.synergyTarget,
        opportunities: opportunities.filter((row) => row.dealId === deal.id),
        valueEntries: values.filter((row) => row.dealId === deal.id),
        risks: risks.filter((row) => row.dealId === deal.id),
      }),
    })));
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
      synergyTarget: String(parsed.data.synergyTarget),
      announcedAt: parseDate(parsed.data.announcedAt),
      closeDate: parseDate(parsed.data.closeDate),
      description: parsed.data.description ?? null,
      configId,
      createdBy: actor,
    }).returning();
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
    if (parsed.data.synergyTarget !== undefined) patch.synergyTarget = String(parsed.data.synergyTarget);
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
    const patch: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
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
          evidenceNote: [entry.evidenceNote, `Imported from ${filename}, row ${entry.sourceRow}.`].filter(Boolean).join(" "),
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
      metadata = { headers: csvRows[0], importedVendorCount: parsedVendorRows.length, truncated: content.length > 1_000_000 };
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
    metadata = { truncated: textResult.text.length > 1_000_000 };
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

export function registerMnaRoutes(app: Express) {
  app.use(router);
}
