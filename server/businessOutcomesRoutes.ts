import type { Express } from "express";
import type { IStorage, TenantRequestLike } from "./storage";
import { aggregateBusinessOutcomes } from "./businessOutcomes";
import { applyRecordedOutcomeEvidence } from "@shared/businessOutcomeRecordedEvidence";
import type { OutcomePeriod, OutcomeRecord } from "@shared/businessOutcomeRecords";
import { z } from "zod";

interface BusinessOutcomesRouteDependencies {
  storage: Pick<IStorage, "getVroMetrics" | "getBusinessCases" | "getOkrsWithKeyResults" | "getKpis" | "getProjects">;
  getExplicitRequestConfigId(req: TenantRequestLike): Promise<string>;
  listOutcomeRecords?(configId: string): Promise<OutcomeRecord[]>;
}

const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
});
const periodSchema = z.object({
  periodStart: calendarDate,
  periodEnd: calendarDate,
}).refine((period) => period.periodStart <= period.periodEnd);

export function registerBusinessOutcomesRoutes(
  app: Express,
  dependencies: BusinessOutcomesRouteDependencies,
): void {
  app.get("/api/business-outcomes", async (req, res) => {
    try {
      const configId = await dependencies.getExplicitRequestConfigId(req);
      const [metrics, businessCases, okrs, kpis, projects] = await Promise.all([
        dependencies.storage.getVroMetrics(undefined, configId),
        dependencies.storage.getBusinessCases(configId),
        dependencies.storage.getOkrsWithKeyResults(configId),
        dependencies.storage.getKpis(undefined, undefined, configId),
        dependencies.storage.getProjects(configId),
      ]);
      const base = aggregateBusinessOutcomes({ configId, metrics, businessCases, okrs, kpis, projects });
      if (!dependencies.listOutcomeRecords || req.query?.recorded === "false") {
        res.json(base);
        return;
      }
      const hasStart = typeof req.query?.periodStart === "string";
      const hasEnd = typeof req.query?.periodEnd === "string";
      if (hasStart !== hasEnd) {
        res.status(400).json({ error: "Both periodStart and periodEnd are required" });
        return;
      }
      let period: OutcomePeriod | undefined;
      if (hasStart && hasEnd) {
        const parsed = periodSchema.safeParse({
          periodStart: req.query.periodStart,
          periodEnd: req.query.periodEnd,
        });
        if (!parsed.success) {
          res.status(400).json({ error: "A valid outcome period is required" });
          return;
        }
        period = parsed.data;
      }
      const records = await dependencies.listOutcomeRecords(configId);
      res.json(applyRecordedOutcomeEvidence(base, records, period));
    } catch (error) {
      const invalidScope = error instanceof Error && /valid x-config-id tenant header is required/i.test(error.message);
      if (!invalidScope) console.error("Get business outcomes error:", error);
      res.status(invalidScope ? 400 : 500).json({
        error: invalidScope ? "A valid tenant scope is required" : "Failed to get business outcomes",
      });
    }
  });
}