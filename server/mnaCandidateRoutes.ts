import type { Request, Router } from "express";
import { and, asc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "./db";
import { appendVroSourceProjections, buildVroMnaDuplicateCandidateProjections } from "./vroTemporalGraph";
import { getRequestConfigId } from "./storage";
import { authenticatedUserId, requireRole } from "./roleMiddleware";
import { mnaDeals, mnaEvidenceSources, mnaVendorRows, mnaSynergyCandidates, mnaOpportunities, mnaAuditEvents } from "@shared/schema";
import { extractMnaCandidates, mapMnaCsvRecords } from "@shared/mnaCandidateExtraction";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";

type Audit = (req: Request, configId: string, dealId: string, entityType: string, entityId: string, action: string, details?: Record<string, unknown>) => Promise<unknown>;
const reviewSchema = z.object({
  decision: z.enum(["accept", "edit", "reject"]),
  confirmedVendor: z.string().trim().min(2).max(500).optional(),
  title: z.string().trim().min(2).max(300).optional(),
  proposedAnnualSavings: z.number().finite().min(0).max(1e15).nullable().optional(),
  reviewNote: z.string().trim().min(4).max(4000).optional(),
}).strict();

type InsightRefresh = (input: { configId: string; dealId: string; triggerType: string; triggerEntityType: string; triggerEntityId: string; triggeredBy: string | null }) => Promise<unknown>;
export function registerMnaCandidateRoutes(router: Router, audit: Audit, parseCsv: (text: string) => string[][], refreshInsights?: InsightRefresh) {
  async function context(req: Request) {
    const configId = await getRequestConfigId(req), dealId = req.params.dealId;
    const [deal] = await db.select().from(mnaDeals).where(and(eq(mnaDeals.configId, configId), eq(mnaDeals.id, dealId))).limit(1);
    return { configId, dealId, deal };
  }
  async function sourcesFor(configId: string, dealId: string) {
    const sources = await db.select().from(mnaEvidenceSources).where(and(eq(mnaEvidenceSources.configId, configId), eq(mnaEvidenceSources.dealId, dealId)));
    return sources.filter(s => s.sourceSide !== "finance" && s.sourceKind !== "finance_csv").map(source => {
      const metadata = (source.sourceMetadata || {}) as Record<string, unknown>;
      if (source.sourceKind === "vendor_csv" && !Array.isArray(metadata.records)) {
        const mapped = mapMnaCsvRecords(parseCsv(source.extractedText));
        return { ...source, sourceMetadata: { ...metadata, ...mapped, truncated: Boolean(metadata.truncated) || mapped.truncated } };
      }
      return source;
    });
  }
  router.get("/api/mna/deals/:dealId/candidates", async (req, res) => {
    try {
      const { configId, dealId, deal } = await context(req);
      if (!deal) return res.status(404).json({ error: "Deal not found." });
      const [candidates, sources] = await Promise.all([
        db.select().from(mnaSynergyCandidates).where(and(eq(mnaSynergyCandidates.configId, configId), eq(mnaSynergyCandidates.dealId, dealId))).orderBy(asc(mnaSynergyCandidates.createdAt)),
        sourcesFor(configId, dealId),
      ]);
      const warnings = sources.flatMap(source => {
        const m = source.sourceMetadata as { pages?: unknown[]; records?: unknown[]; truncated?: boolean };
        return [
          ...(!m.pages?.length && !m.records?.length ? [`${source.filename}: no page/row-mapped text. Re-upload; scanned PDFs need OCR first.`] : []),
          ...(m.truncated ? [`${source.filename}: retained source text is truncated; coverage is partial.`] : []),
        ];
      });
      res.json({ candidates, warnings });
    } catch (error) { console.error("[M&A] Candidate list failed", error); res.status(500).json({ error: "Could not load candidate reviews." }); }
  });
  router.post("/api/mna/deals/:dealId/candidates/scan", requireRole("admin", "editor"), async (req, res) => {
    try {
      const { configId, dealId, deal } = await context(req);
      if (!deal) return res.status(404).json({ error: "Deal not found." });
      const [sources, vendors] = await Promise.all([
        sourcesFor(configId, dealId),
        db.select().from(mnaVendorRows).where(and(eq(mnaVendorRows.configId, configId), eq(mnaVendorRows.dealId, dealId))).orderBy(asc(mnaVendorRows.id)),
      ]);
      const result = extractMnaCandidates(sources, vendors);
      let created = 0;
      const scanRunId = randomUUID();
      if (result.candidates.length) {
        const rows = await db.insert(mnaSynergyCandidates).values(result.candidates.map(c => ({ ...c, configId, dealId, currency: deal.currency }))).onConflictDoNothing().returning({ id: mnaSynergyCandidates.id });
        created = rows.length;
      }
      await audit(req, configId, dealId, "candidate", dealId, "evidence_scanned", { created, warnings: result.warnings, method: "deterministic_source_text_and_fuzzy_names", savingsInferred: false });
      let graphProjection: { status: "projected" | "failed" | "not_applicable" | "no_duplicate_candidates"; message?: string } = { status: "not_applicable" };
      if (configId === ALLIANZ_VRO_CONFIG_ID) {
        const projections = buildVroMnaDuplicateCandidateProjections({
          configId,
          dealId,
          deal: {
            id: deal.id,
            name: deal.name,
            acquirer: deal.acquirer,
            target: deal.target,
            transactionSide: deal.transactionSide,
            stage: deal.stage,
            status: deal.status,
            dataClassification: deal.dataClassification,
          },
          sourceEventId: scanRunId,
          updatedAt: new Date(),
          candidates: result.candidates,
        });
        const hasDuplicateCandidates = result.candidates.some(candidate => ["vendor_overlap", "duplicate_service"].includes(candidate.kind));
        try {
          await appendVroSourceProjections(projections);
          graphProjection = { status: hasDuplicateCandidates ? "projected" : "no_duplicate_candidates" };
        } catch (error) {
          console.error("[M&A] Candidate scan saved; graph projection failed:", error);
          graphProjection = { status: "failed", message: "Candidate scan was saved, but graph projection did not complete." };
        }
      }
      res.json({ created, warnings: result.warnings, graphProjection });
    } catch (error) { console.error("[M&A] Candidate scan failed", error); res.status(500).json({ error: "Could not scan the source files." }); }
  });
  router.post("/api/mna/deals/:dealId/candidates/:candidateId/review", requireRole("admin", "editor"), async (req, res) => {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid review. Provide a valid title, vendor, non-negative savings estimate and review note.", details: parsed.error.issues });
    const input = parsed.data;
    if (input.decision !== "edit" && !input.reviewNote) return res.status(400).json({ error: "A human review note is required." });
    if (input.decision === "accept" && !input.confirmedVendor) return res.status(400).json({ error: "Explicitly confirm the vendor identity before accepting." });
    try {
      const { configId, dealId, deal } = await context(req);
      if (!deal) return res.status(404).json({ error: "Deal not found." });
      const result = await db.transaction(async tx => {
        const [candidate] = await tx.select().from(mnaSynergyCandidates).where(and(eq(mnaSynergyCandidates.configId, configId), eq(mnaSynergyCandidates.dealId, dealId), eq(mnaSynergyCandidates.id, req.params.candidateId))).for("update");
        if (!candidate) return { status: 404, error: "Candidate not found." };
        if (candidate.status !== "pending") return { status: 409, error: "This candidate has already been reviewed." };
        if (input.decision === "accept" && candidate.currency !== deal.currency) return { status: 409, error: "The deal currency changed since this scan. Reject the stale candidate and upload/scan the source again in the current currency before proposing an amount. No FX conversion is inferred." };
        // Revalidate every cited source under the same tenant and deal; never accept orphan/foreign evidence.
        const sourceIds = [...new Set(candidate.references.map(ref => ref.sourceId))];
        const available = await tx.select({ id: mnaEvidenceSources.id, dataClassification: mnaEvidenceSources.dataClassification }).from(mnaEvidenceSources).where(and(eq(mnaEvidenceSources.configId, configId), eq(mnaEvidenceSources.dealId, dealId)));
        if (!sourceIds.length || sourceIds.some(id => !available.some(s => s.id === id))) return { status: 409, error: "Supporting evidence is missing; re-upload and scan again." };
        const title = input.title ?? candidate.title;
        const amount = input.proposedAnnualSavings === undefined ? candidate.proposedAnnualSavings : input.proposedAnnualSavings === null ? null : String(input.proposedAnnualSavings);
        let opportunityId: string | null = null;
        if (input.decision === "accept") {
          const evidenceClassification = available.filter(source => sourceIds.includes(source.id));
          const modeled = deal.dataClassification === "synthetic_demo" || evidenceClassification.some(source => ["modeled_demo", "synthetic_demo"].includes(source.dataClassification));
          const [opportunity] = await tx.insert(mnaOpportunities).values({
            configId, dealId, title, description: `${candidate.description}\nHuman-confirmed vendor: ${input.confirmedVendor}\n${modeled ? "Illustrative modeled demonstration assumption" : "Owner planning assumption"}, not company-reported, approved or realized savings.`,
            status: "identified", synergyType: "cost", currency: deal.currency,
            targetRunRate: amount ?? "0", forecastRunRate: amount ?? "0", confidencePct: 0,
            evidenceSourceId: sourceIds[0],
            evidenceSummary: JSON.stringify({ candidateId: candidate.id, references: candidate.references, sourceClassifications: evidenceClassification, reviewNote: input.reviewNote, estimateProvided: amount !== null }),
            dataClassification: modeled ? "modeled_demo" : "owner_entered", createdBy: authenticatedUserId(req),
          }).returning({ id: mnaOpportunities.id });
          opportunityId = opportunity.id;
        }
        const [updated] = await tx.update(mnaSynergyCandidates).set({
          title, proposedAnnualSavings: amount, confirmedVendor: input.confirmedVendor ?? candidate.confirmedVendor,
          reviewNote: input.reviewNote ?? candidate.reviewNote,
          status: input.decision === "accept" ? "accepted" : input.decision === "reject" ? "rejected" : "pending",
          reviewedBy: authenticatedUserId(req), reviewedAt: input.decision === "edit" ? null : new Date(),
          opportunityId, updatedAt: new Date(),
        }).where(and(eq(mnaSynergyCandidates.configId, configId), eq(mnaSynergyCandidates.id, candidate.id))).returning();
        // Both audit records are atomic with acceptance. No fallible audit write
        // may run after commit and falsely report an already-saved review failed.
        await tx.insert(mnaAuditEvents).values([
          { configId, dealId, entityType: "candidate", entityId: candidate.id, action: input.decision, actorId: authenticatedUserId(req),
            details: { before: candidate, after: updated, humanReview: true, approvedOrRealizedSavingsCreated: false } },
          ...(opportunityId ? [{ configId, dealId, entityType: "opportunity", entityId: opportunityId, action: "candidate_accepted", actorId: authenticatedUserId(req),
            details: { candidateId: candidate.id, status: "identified", financeApproval: false } }] : []),
        ]);
        return { status: 200, candidate: updated };
      });
      if ("error" in result) return res.status(result.status).json({ error: result.error });
      let graphProjection: { status: "projected" | "failed" | "not_applicable"; message?: string } = { status: "not_applicable" };
      if (configId === ALLIANZ_VRO_CONFIG_ID && result.candidate
        && ["vendor_overlap", "duplicate_service"].includes(result.candidate.kind)) {
        const projections = buildVroMnaDuplicateCandidateProjections({
          configId,
          dealId,
          deal: {
            id: deal.id,
            name: deal.name,
            acquirer: deal.acquirer,
            target: deal.target,
            transactionSide: deal.transactionSide,
            stage: deal.stage,
            status: deal.status,
            dataClassification: deal.dataClassification,
          },
          sourceEventId: `candidate-review:${result.candidate.id}:${new Date(result.candidate.updatedAt).toISOString()}`,
          updatedAt: result.candidate.updatedAt,
          candidates: [result.candidate],
        });
        if (projections.length) {
          try {
            await appendVroSourceProjections(projections);
            graphProjection = { status: "projected" };
          } catch (error) {
            console.error("[M&A] Candidate review saved; graph projection failed:", error);
            graphProjection = { status: "failed", message: "Candidate review was saved, but graph history did not update." };
          }
        }
      }
      if (result.candidate?.opportunityId && refreshInsights) {
        // Insight refresh is asynchronous and cannot change the committed result.
        void Promise.resolve().then(() => refreshInsights({
          configId, dealId, triggerType: "opportunity:candidate_accepted",
          triggerEntityType: "opportunity", triggerEntityId: result.candidate!.opportunityId!,
          triggeredBy: authenticatedUserId(req),
        })).catch(error => console.error("[M&A] Review saved; insight refresh could not be queued:", error instanceof Error ? error.message : error));
      }
      res.status(200).json({ ...result.candidate, graphProjection });
    } catch (error) { console.error("[M&A] Candidate review failed", error); res.status(500).json({ error: "Could not save the candidate review." }); }
  });
}
