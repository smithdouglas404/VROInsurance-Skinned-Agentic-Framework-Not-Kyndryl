import type { Express } from "express";
import type { IStorage, TenantRequestLike } from "./storage";
import { aggregateBusinessOutcomes } from "./businessOutcomes";

interface BusinessOutcomesRouteDependencies {
  storage: Pick<IStorage, "getVroMetrics" | "getBusinessCases" | "getOkrsWithKeyResults" | "getKpis" | "getProjects">;
  getExplicitRequestConfigId(req: TenantRequestLike): Promise<string>;
}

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
      res.json(aggregateBusinessOutcomes({ configId, metrics, businessCases, okrs, kpis, projects }));
    } catch (error) {
      const invalidScope = error instanceof Error && /valid x-config-id tenant header is required/i.test(error.message);
      if (!invalidScope) console.error("Get business outcomes error:", error);
      res.status(invalidScope ? 400 : 500).json({
        error: invalidScope ? "A valid tenant scope is required" : "Failed to get business outcomes",
      });
    }
  });
}