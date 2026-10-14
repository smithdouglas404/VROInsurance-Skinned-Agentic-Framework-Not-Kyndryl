import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { mnaAgentRuns, mnaAuditEvents, notifications } from "@shared/schema";

// The provider has a 90-second timeout; five minutes also permits grounding
// and persistence. Old queued timestamps must not expire a newly claimed job.
export const MNA_RUN_TIMEOUT_MS = 5 * 60_000;
export const MNA_INTERRUPTED_MESSAGE = "Analysis interrupted: its worker exceeded the execution deadline or stopped. Existing findings and review items were retained. Nothing was retried automatically. Use Run analysis to retry; an interrupted provider call may already have been charged.";

export async function recoverStaleMnaAgentRuns(now = new Date(), configId?: string) {
  return db.transaction(async tx => {
    const recovered = await tx.update(mnaAgentRuns).set({
      status: "failed", error: MNA_INTERRUPTED_MESSAGE, completedAt: now,
    }).where(and(eq(mnaAgentRuns.status, "running"), configId ? eq(mnaAgentRuns.configId, configId) : undefined,
      sql`coalesce(${mnaAgentRuns.startedAt}, ${mnaAgentRuns.createdAt}) <= ${new Date(now.getTime() - MNA_RUN_TIMEOUT_MS)}`,
    )).returning();
    for (const run of recovered) {
      await tx.insert(mnaAuditEvents).values({
        configId: run.configId, dealId: run.dealId, entityType: "agent_run", entityId: run.id,
        action: "interrupted", actorId: "system",
        details: { reason: MNA_INTERRUPTED_MESSAGE, automaticRetry: false, retainedOutputs: true, startedAt: run.startedAt },
      });
      await tx.insert(notifications).values({
        configId: run.configId, userId: null, type: "mna_agent", title: "M&A analysis interrupted",
        message: MNA_INTERRUPTED_MESSAGE, severity: "warning", source: "mna-agent", sourceId: run.id,
        actionUrl: `/mna?dealId=${encodeURIComponent(run.dealId)}`, isRead: false, isDismissed: false,
      });
    }
    return recovered;
  });
}

let timer: ReturnType<typeof setInterval> | undefined;
export async function startMnaRunRecovery() {
  // Also catch jobs abandoned less than five minutes before startup: a single
  // startup sweep alone would leave those jobs running forever.
  if (!timer) {
    timer = setInterval(() => {
      void recoverStaleMnaAgentRuns().catch(error => console.error("[M&A Agent] Recovery sweep failed:", error));
    }, 60_000);
    timer.unref();
  }
  return recoverStaleMnaAgentRuns();
}
