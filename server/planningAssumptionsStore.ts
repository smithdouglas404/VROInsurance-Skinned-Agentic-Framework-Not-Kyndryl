import { eq } from "drizzle-orm";
import { db } from "./db";
import { planningAssumptions as planningAssumptionsTable, whiteLabelConfigs } from "@shared/schema";
import {
  DEFAULT_PLANNING_ASSUMPTIONS,
  calculatePlanningScenario,
  planningAssumptionsSchema,
  type PlanningAssumptions,
} from "@shared/planningAssumptions";

export interface PlanningAssumptionsSnapshot {
  assumptions: PlanningAssumptions;
  currency: string;
  scenario: ReturnType<typeof calculatePlanningScenario>;
  hasSavedAssumptions: boolean;
}

export interface PlanningAssumptionsStore {
  load(configId: string): Promise<PlanningAssumptionsSnapshot>;
  save(configId: string, userId: string, assumptions: PlanningAssumptions): Promise<PlanningAssumptionsSnapshot>;
}

export const databasePlanningAssumptionsStore: PlanningAssumptionsStore = {
  async load(configId) {
    const [company] = await db.select({
      id: whiteLabelConfigs.id,
      currency: whiteLabelConfigs.currency,
    }).from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId)).limit(1);
    if (!company) throw new Error("Tenant was not found");

    const [saved] = await db.select()
      .from(planningAssumptionsTable)
      .where(eq(planningAssumptionsTable.configId, configId))
      .limit(1);
    const assumptions = saved
      ? planningAssumptionsSchema.parse(saved.assumptions)
      : { ...DEFAULT_PLANNING_ASSUMPTIONS, benefitRamp: [...DEFAULT_PLANNING_ASSUMPTIONS.benefitRamp] as PlanningAssumptions["benefitRamp"] };
    const currency = (company.currency || "USD").trim().toUpperCase();
    return {
      assumptions,
      currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD",
      scenario: calculatePlanningScenario(assumptions, /^[A-Z]{3}$/.test(currency) ? currency : "USD"),
      hasSavedAssumptions: !!saved,
    };
  },

  async save(configId, userId, assumptions) {
    await db.insert(planningAssumptionsTable).values({
      configId,
      assumptions,
      updatedBy: userId,
    }).onConflictDoUpdate({
      target: planningAssumptionsTable.configId,
      set: { assumptions, updatedBy: userId, updatedAt: new Date() },
    });
    return this.load(configId);
  },
};
