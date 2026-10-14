import { and, eq, like, notInArray } from "drizzle-orm";
import { z } from "zod";
import { mnaChecklistItems, mnaWorkstreams, mnaOpportunities, mnaRisks } from "@shared/schema";
import { db } from "./db";

type Store = Pick<typeof db, "select" | "insert" | "update">;
export class MnaOperationalProposalError extends Error {}
const common = { targetId: z.string().min(1), evidenceIds: z.array(z.string()).min(1).max(6) };
const ownerPayload = z.object({ ...common, proposedOwner: z.string().trim().min(1).max(160), expectedOwner: z.string().nullable() }).strict();
const evidencePayload = z.object({
  ...common, requestText: z.string().trim().min(8).max(1000), expectedStatus: z.string(),
  expectedEvidenceSourceId: z.string().nullable(), expectedEvidenceNote: z.string().nullable(),
}).strict();

export async function eligibleMnaOwners(configId: string, dealId: string, store: Store = db): Promise<string[]> {
  const rows = await Promise.all([mnaWorkstreams, mnaOpportunities, mnaRisks, mnaChecklistItems].map(table =>
    store.select({ owner: table.owner }).from(table).where(and(eq(table.configId, configId), eq(table.dealId, dealId)))));
  return [...new Set(rows.flat().map(row => row.owner?.trim()).filter((v): v is string => !!v && v.length <= 160))].sort();
}

export async function prepareMnaOperationalAction(input: {
  configId: string; dealId: string; actionType: string; targetId: string;
  proposedOwner: string; requestText: string; evidenceIds: string[];
}, store: Store = db) {
  if (input.actionType === "assign_workstream_owner") {
    const [target] = await store.select().from(mnaWorkstreams).where(and(
      eq(mnaWorkstreams.configId, input.configId), eq(mnaWorkstreams.dealId, input.dealId), eq(mnaWorkstreams.id, input.targetId),
    )).limit(1);
    if (!target || target.owner === input.proposedOwner || !(await eligibleMnaOwners(input.configId, input.dealId, store)).includes(input.proposedOwner)) {
      throw new MnaOperationalProposalError("Choose a different owner already identified in this deal.");
    }
    return ownerPayload.parse({ targetId: target.id, proposedOwner: input.proposedOwner, expectedOwner: target.owner, evidenceIds: input.evidenceIds });
  }
  if (input.actionType === "request_checklist_evidence") {
    const [target] = await store.select().from(mnaChecklistItems).where(and(
      eq(mnaChecklistItems.configId, input.configId), eq(mnaChecklistItems.dealId, input.dealId), eq(mnaChecklistItems.id, input.targetId),
    )).limit(1);
    if (!target || ["complete", "waived"].includes(target.status) || target.templateKey.startsWith("agent-evidence-")) {
      throw new MnaOperationalProposalError("Evidence requests require an existing, open, non-request checklist item.");
    }
    return evidencePayload.parse({
      targetId: target.id, requestText: input.requestText, evidenceIds: input.evidenceIds,
      expectedStatus: target.status, expectedEvidenceSourceId: target.evidenceSourceId, expectedEvidenceNote: target.evidenceNote,
    });
  }
  throw new Error("Unsupported operational action.");
}

/** Called only inside the inbox-decision transaction; never by HOOTL execution. */
export async function applyMnaOperationalAction(input: {
  configId: string; dealId: string; actionType: string; payload: unknown; inboxId: string; actorId: string | null;
}, store: Store) {
  if (input.actionType === "assign_workstream_owner") {
    const payload = ownerPayload.parse(input.payload);
    const [current] = await store.select().from(mnaWorkstreams).where(and(
      eq(mnaWorkstreams.configId, input.configId), eq(mnaWorkstreams.dealId, input.dealId), eq(mnaWorkstreams.id, payload.targetId),
    )).limit(1).for("update");
    if (!current || current.owner !== payload.expectedOwner) throw new Error("Workstream ownership changed. Reject this stale proposal and request fresh analysis.");
    if (current.owner === payload.proposedOwner || !(await eligibleMnaOwners(input.configId, input.dealId, store)).includes(payload.proposedOwner)) {
      throw new Error("The proposed owner is no longer an eligible owner in this deal.");
    }
    await store.update(mnaWorkstreams).set({ owner: payload.proposedOwner, updatedAt: new Date() }).where(and(
      eq(mnaWorkstreams.configId, input.configId), eq(mnaWorkstreams.dealId, input.dealId), eq(mnaWorkstreams.id, current.id),
    ));
    return { entityType: "workstream", entityId: current.id, entityName: current.name,
      beforeState: { owner: current.owner }, afterState: { owner: payload.proposedOwner } };
  }
  if (input.actionType === "request_checklist_evidence") {
    const payload = evidencePayload.parse(input.payload);
    const [current] = await store.select().from(mnaChecklistItems).where(and(
      eq(mnaChecklistItems.configId, input.configId), eq(mnaChecklistItems.dealId, input.dealId), eq(mnaChecklistItems.id, payload.targetId),
    )).limit(1).for("update");
    if (!current || ["complete", "waived"].includes(current.status) || current.templateKey.startsWith("agent-evidence-") ||
      current.status !== payload.expectedStatus || current.evidenceSourceId !== payload.expectedEvidenceSourceId || current.evidenceNote !== payload.expectedEvidenceNote) {
      throw new Error("The checklist evidence or status changed. Reject this stale proposal and request fresh analysis.");
    }
    const prefix = `agent-evidence-${current.id}-`;
    const [open] = await store.select({ id: mnaChecklistItems.id }).from(mnaChecklistItems).where(and(
      eq(mnaChecklistItems.configId, input.configId), eq(mnaChecklistItems.dealId, input.dealId),
      like(mnaChecklistItems.templateKey, `${prefix}%`), notInArray(mnaChecklistItems.status, ["complete", "waived"]),
    )).limit(1);
    if (open) throw new Error("An open evidence request already exists for this checklist item.");
    const [created] = await store.insert(mnaChecklistItems).values({
      configId: input.configId, dealId: input.dealId, templateKey: `${prefix}${input.inboxId}`, phase: current.phase,
      section: current.section, title: `Evidence request: ${current.title}`, description: `${payload.requestText}\n\nSource checklist item: ${current.id}`,
      owner: current.owner, ownerRole: current.ownerRole, priority: current.priority, dueDate: current.dueDate,
      status: "not_started", dataClassification: "owner_entered", createdBy: input.actorId,
      successMeasure: "Attach supporting evidence and review before marking this request complete.",
    }).returning();
    return { entityType: "checklist", entityId: created.id, entityName: created.title,
      beforeState: { sourceChecklistItemId: current.id, evidenceRequest: null },
      afterState: { sourceChecklistItemId: current.id, createdChecklistItemId: created.id, status: created.status, requestText: payload.requestText } };
  }
  throw new Error("This action cannot be applied by the M&A agent.");
}
