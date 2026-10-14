import type { Request, Router } from "express";
import { createHash } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { getRequestConfigId } from "./storage";
import { authenticatedUserId, requireRole } from "./roleMiddleware";
import { mnaDeals, mnaEvidenceSources, mnaFinanceReconciliationRows as rows, mnaOpportunities, mnaValueEntries, mnaAuditEvents } from "@shared/schema";
import { reconcileFinanceRow, validFinanceDate, moneyCents } from "@shared/mnaReconciliation";

const importSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  csvText: z.string().min(1).max(1_000_000),
  dataClassification: z.enum(["owner_entered", "public_source", "modeled_demo"]).default("owner_entered"),
}).strict();
const patchSchema = z.object({
  opportunityId: z.string().min(1).max(200).nullable().optional(),
  amount: z.string().refine(v => moneyCents(v) !== null, "Enter a valid amount with at most two decimal places.").optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  entryType: z.enum(["realized_savings", "integration_cost", "dissynergy", "adjustment"]).optional(),
  periodStart: z.string().refine(validFinanceDate).optional(), periodEnd: z.string().refine(validFinanceDate).optional(),
  ledgerReference: z.string().trim().min(1).max(300).optional(),
  fxRate: z.string().trim().max(30).nullable().optional(),
  fxSource: z.string().trim().max(500).nullable().optional(),
  fxEffectiveDate: z.string().trim().max(10).nullable().optional(),
  note: z.string().trim().max(4000).nullable().optional(),
}).strict();
type Refresh = (input: { configId: string; dealId: string; triggerType: string; triggerEntityType: string; triggerEntityId: string; triggeredBy: string | null }) => Promise<unknown>;
export function registerMnaReconciliationRoutes(router: Router, parseCsv: (text: string) => string[][], refresh?: Refresh) {
  const scope = (configId: string, dealId: string) => and(eq(rows.configId, configId), eq(rows.dealId, dealId));
  async function context(req: Request) {
    const configId = await getRequestConfigId(req), dealId = req.params.dealId;
    const [deal] = await db.select().from(mnaDeals).where(and(eq(mnaDeals.configId, configId), eq(mnaDeals.id, dealId)));
    return { configId, dealId, deal };
  }
  router.get("/api/mna/deals/:dealId/reconciliation", async (req, res) => {
    try {
      const { configId, dealId, deal } = await context(req);
      if (!deal) return res.status(404).json({ error: "Deal not found." });
      const [records, opportunities, ledger, sources] = await Promise.all([
        db.select().from(rows).where(scope(configId, dealId)).orderBy(asc(rows.createdAt), asc(rows.sourceRow)),
        db.select().from(mnaOpportunities).where(and(eq(mnaOpportunities.configId, configId), eq(mnaOpportunities.dealId, dealId))),
        db.select().from(mnaValueEntries).where(and(eq(mnaValueEntries.configId, configId), eq(mnaValueEntries.dealId, dealId))),
        db.select({ id: mnaEvidenceSources.id, filename: mnaEvidenceSources.filename }).from(mnaEvidenceSources).where(and(eq(mnaEvidenceSources.configId, configId), eq(mnaEvidenceSources.dealId, dealId))),
      ]);
      res.json({ dealCurrency: deal.currency, opportunities: opportunities.map(o => ({ id: o.id, title: o.title, status: o.status })),
        rows: records.map(row => ({ ...row, filename: sources.find(s => s.id === row.sourceId)?.filename || "Source unavailable", ...reconcileFinanceRow(row, opportunities, ledger, deal.currency) })) });
    } catch (error) { console.error("[M&A] Reconciliation list failed", error); res.status(500).json({ error: "Could not load reconciliation." }); }
  });
  router.post("/api/mna/deals/:dealId/reconciliation/import", requireRole("admin", "editor"), async (req, res) => {
    try {
      const { configId, dealId, deal } = await context(req);
      if (!deal) return res.status(404).json({ error: "Deal not found." });
      const parsed = importSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Provide filename, CSV text (maximum 1 MB), and a valid classification." });
      const input = parsed.data, records = parseCsv(input.csvText);
      if (records.length < 2 || records.length > 5001) return res.status(400).json({ error: "Import between 1 and 5,000 CSV data records." });
      const headers = records[0].map(v => v.trim().toLowerCase().replace(/[\s-]+/g, "_"));
      if (!headers.includes("amount") || !headers.includes("currency") || new Set(headers).size !== headers.length) return res.status(400).json({ error: "CSV requires unique headers including amount and currency." });
      const digest = createHash("sha256").update(input.csvText).digest("hex");
      const result = await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`finance-import:${configId}:${dealId}:${digest}`}))`);
        const [existing] = await tx.select().from(mnaEvidenceSources).where(and(eq(mnaEvidenceSources.configId, configId), eq(mnaEvidenceSources.dealId, dealId), eq(mnaEvidenceSources.sourceKind, "finance_reconciliation_csv"), sql`${mnaEvidenceSources.sourceMetadata}->>'sha256' = ${digest}`));
        if (existing) return { sourceId: existing.id, imported: existing.rowCount, alreadyImported: true };
        const opportunities = await tx.select().from(mnaOpportunities).where(and(eq(mnaOpportunities.configId, configId), eq(mnaOpportunities.dealId, dealId)));
        const [source] = await tx.insert(mnaEvidenceSources).values({
          configId, dealId, filename: input.filename, mimeType: "text/csv", sourceKind: "finance_reconciliation_csv", sourceSide: "finance",
          extractedText: input.csvText, rowCount: records.length - 1, dataClassification: input.dataClassification,
          sourceMetadata: { sha256: digest, headers, connector: "durable_csv_import", complete: true }, createdBy: authenticatedUserId(req),
        }).returning();
        const values = records.slice(1).map((cells, index) => {
          const raw = Object.fromEntries(headers.map((header, column) => [header, cells[column]?.trim() || ""]));
          const token = raw.opportunity_id || raw.opportunity || raw.opportunity_title || "";
          const matches = opportunities.filter(o => o.id === token || o.title.trim().toLowerCase() === token.toLowerCase());
          return { configId, dealId, sourceId: source.id, sourceRow: index + 2, rawRecord: raw,
            amount: raw.amount, currency: raw.currency.toUpperCase(), entryType: raw.entry_type || raw.type || "",
            periodStart: raw.period_start || "", periodEnd: raw.period_end || "", ledgerReference: raw.ledger_reference || raw.gl_reference || "",
            opportunityId: matches.length === 1 ? matches[0].id : null, fxRate: raw.fx_rate || null, fxSource: raw.fx_source || null,
            fxEffectiveDate: raw.fx_effective_date || null, note: raw.note || raw.evidence_note || null };
        });
        // Bounded batches remain in one transaction; even invalid rows are retained.
        for (let offset = 0; offset < values.length; offset += 200) await tx.insert(rows).values(values.slice(offset, offset + 200));
        await tx.insert(mnaAuditEvents).values({ configId, dealId, entityType: "reconciliation", entityId: source.id, action: "import", actorId: authenticatedUserId(req),
          details: { filename: input.filename, rowCount: values.length, ledgerEntriesCreated: 0, sha256: digest, dataClassification: input.dataClassification } });
        return { sourceId: source.id, imported: values.length, alreadyImported: false };
      });
      res.json(result);
    } catch (error) { console.error("[M&A] Reconciliation import failed", error); res.status(500).json({ error: "Could not persist reconciliation import; no partial import was saved." }); }
  });
  router.patch("/api/mna/deals/:dealId/reconciliation/:rowId", requireRole("admin", "editor"), async (req, res) => {
    try {
      const { configId, dealId, deal } = await context(req);
      if (!deal) return res.status(404).json({ error: "Deal not found." });
      const parsed = patchSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.issues.map(i => i.message).join("; ") });
      const result = await db.transaction(async tx => {
        const [before] = await tx.select().from(rows).where(and(scope(configId, dealId), eq(rows.id, req.params.rowId))).for("update");
        if (!before) return { status: 404, error: "Reconciliation row not found." };
        if (before.postedEntryId) return { status: 409, error: "Posted rows are immutable. Review the pending ledger entry instead." };
        if (parsed.data.opportunityId) {
          const [opportunity] = await tx.select({ id: mnaOpportunities.id }).from(mnaOpportunities).where(and(eq(mnaOpportunities.id, parsed.data.opportunityId), eq(mnaOpportunities.configId, configId), eq(mnaOpportunities.dealId, dealId)));
          if (!opportunity) return { status: 400, error: "Opportunity must belong to this deal." };
        }
        const [after] = await tx.update(rows).set({ ...parsed.data, updatedAt: new Date() }).where(eq(rows.id, before.id)).returning();
        await tx.insert(mnaAuditEvents).values({ configId, dealId, entityType: "reconciliation", entityId: before.id, action: "review", actorId: authenticatedUserId(req), details: { before, after } });
        return { status: 200, row: after };
      });
      res.status(result.status).json(result.error ? { error: result.error } : result.row);
    } catch (error) { console.error("[M&A] Reconciliation review failed", error); res.status(500).json({ error: "Review was not saved." }); }
  });
  router.post("/api/mna/deals/:dealId/reconciliation/:rowId/post", requireRole("admin", "editor"), async (req, res) => {
    try {
      const { configId, dealId, deal } = await context(req);
      if (!deal) return res.status(404).json({ error: "Deal not found." });
      const result = await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`finance-post:${configId}:${dealId}`}))`);
        const [lockedDeal] = await tx.select().from(mnaDeals).where(and(eq(mnaDeals.id, dealId), eq(mnaDeals.configId, configId))).for("update");
        if (!lockedDeal) return { status: 404, error: "Deal not found." };
        const [row] = await tx.select().from(rows).where(and(scope(configId, dealId), eq(rows.id, req.params.rowId))).for("update");
        if (!row) return { status: 404, error: "Reconciliation row not found." };
        if (row.postedEntryId) return { status: 200, id: row.postedEntryId, alreadyPosted: true };
        const opportunities = await tx.select().from(mnaOpportunities).where(and(eq(mnaOpportunities.configId, configId), eq(mnaOpportunities.dealId, dealId)));
        const ledger = await tx.select().from(mnaValueEntries).where(and(eq(mnaValueEntries.configId, configId), eq(mnaValueEntries.dealId, dealId)));
        const evaluated = reconcileFinanceRow(row, opportunities, ledger, lockedDeal.currency);
        if (!evaluated.canPost || evaluated.convertedAmount === null) return { status: 409, error: evaluated.issues.join(" ") || "Existing ledger transaction must be reviewed, not duplicated." };
        const [source] = await tx.select().from(mnaEvidenceSources).where(and(eq(mnaEvidenceSources.id, row.sourceId), eq(mnaEvidenceSources.configId, configId), eq(mnaEvidenceSources.dealId, dealId)));
        if (!source) return { status: 409, error: "The original source is unavailable." };
        const fx = row.currency === lockedDeal.currency ? "No FX applied." : `FX ${row.currency}→${lockedDeal.currency}: ${row.fxRate}, source ${row.fxSource}, effective ${row.fxEffectiveDate}.`;
        const [entry] = await tx.insert(mnaValueEntries).values({
          configId, dealId, opportunityId: row.opportunityId, entryType: row.entryType, amount: evaluated.convertedAmount, currency: lockedDeal.currency,
          periodStart: new Date(row.periodStart), periodEnd: new Date(row.periodEnd), ledgerReference: row.ledgerReference,
          verificationStatus: "pending", evidenceSourceId: source.id, submittedBy: authenticatedUserId(req),
          evidenceNote: `${source.dataClassification === "modeled_demo" ? "Illustrative modeled data, not company-reported. " : ""}${source.filename}, CSV record ${row.sourceRow}. Original ${row.amount} ${row.currency}. ${fx} ${row.note || ""}`,
        }).returning();
        await tx.update(rows).set({ postedEntryId: entry.id, updatedAt: new Date() }).where(eq(rows.id, row.id));
        await tx.insert(mnaAuditEvents).values({ configId, dealId, entityType: "value_entry", entityId: entry.id, action: "reconciliation_submitted", actorId: authenticatedUserId(req),
          details: { reconciliationRowId: row.id, sourceId: row.sourceId, sourceRow: row.sourceRow, originalAmount: row.amount, originalCurrency: row.currency,
            amount: entry.amount, currency: entry.currency, fxRate: row.fxRate, fxSource: row.fxSource, fxEffectiveDate: row.fxEffectiveDate, verificationStatus: "pending" } });
        return { status: 200, id: entry.id, alreadyPosted: false };
      });
      if (result.id && !result.alreadyPosted && refresh) void Promise.resolve().then(() => refresh({ configId, dealId, triggerType: "value_entry:reconciliation_submitted", triggerEntityType: "value_entry", triggerEntityId: result.id!, triggeredBy: authenticatedUserId(req) })).catch(error => console.error("[M&A] Reconciliation saved; insight refresh failed", error instanceof Error ? error.message : error));
      res.status(result.status).json(result.error ? { error: result.error } : result);
    } catch (error) { console.error("[M&A] Reconciliation post failed", error); res.status(500).json({ error: "Submission failed; no ledger entry was committed." }); }
  });
}
