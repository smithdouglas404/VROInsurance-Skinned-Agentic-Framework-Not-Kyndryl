import { eq } from "drizzle-orm";
import { db } from "./db";
import { businessCaseLifecycles } from "@shared/schema";
import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";

export async function loadApprovedVroLifecycleCases(configId: string): Promise<BusinessCaseLifecycle[]> {
  const rows = await db.select({ state: businessCaseLifecycles.state }).from(businessCaseLifecycles)
    .where(eq(businessCaseLifecycles.configId, configId));
  return rows.map(row => row.state as BusinessCaseLifecycle).filter(state => state?.configId === configId &&
    state.stage === "converted" && !!state.projectId && Array.isArray(state.decisions) &&
    state.decisions.some(decision => decision.gate === "investment" && decision.decision === "approve"));
}
