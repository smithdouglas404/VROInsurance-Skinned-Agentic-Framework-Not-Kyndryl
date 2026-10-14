import { and, eq } from "drizzle-orm";
import { mnaChecklistItems } from "@shared/schema";
import { mnaChecklistTemplates } from "@shared/mnaImoTemplates";
import { db } from "./db";

export async function ensureMnaImoTemplates(configId: string, dealId: string) {
  await db.insert(mnaChecklistItems).values(mnaChecklistTemplates.map((row) => ({
    ...row, configId, dealId, status: "not_started",
    dataClassification: "template_suggestion", targetStatus: "template_suggestion",
  }))).onConflictDoNothing();
}

export async function listMnaImoItems(configId: string, dealId: string) {
  return db.select().from(mnaChecklistItems).where(and(
    eq(mnaChecklistItems.configId, configId), eq(mnaChecklistItems.dealId, dealId),
  ));
}

export function summarizeMnaChecklist(items: Array<{ phase: string; status: string }>) {
  const done = (status: string) => status === "complete" || status === "waived";
  return {
    dueDiligenceTotal: items.filter((row) => row.phase === "due_diligence").length,
    dueDiligenceComplete: items.filter((row) => row.phase === "due_diligence" && done(row.status)).length,
    integrationTotal: items.filter((row) => row.phase === "post_merger").length,
    integrationComplete: items.filter((row) => row.phase === "post_merger" && done(row.status)).length,
    blocked: items.filter((row) => row.status === "blocked").length,
  };
}
