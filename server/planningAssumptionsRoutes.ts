import type { Express, Request } from "express";
import { accessPolicy, authenticatedUserId } from "./roleMiddleware";
import { getExplicitRequestConfigId } from "./storage";
import {
  databasePlanningAssumptionsStore,
  type PlanningAssumptionsStore,
} from "./planningAssumptionsStore";
import { planningAssumptionsSchema } from "@shared/planningAssumptions";

type TenantResolver = (req: Request) => Promise<string>;

export function registerPlanningAssumptionsRoutes(
  app: Express,
  options: {
    resolveTenant?: TenantResolver;
    store?: PlanningAssumptionsStore;
  } = {},
): void {
  const resolveTenant = options.resolveTenant ?? getExplicitRequestConfigId;
  const store = options.store ?? databasePlanningAssumptionsStore;

  app.get("/api/planning-assumptions", async (req, res) => {
    try {
      const configId = await resolveTenant(req);
      const snapshot = await store.load(configId);
      const access = await accessPolicy.capabilities(req);
      res.json({ ...snapshot, canEdit: access.canEdit && access.configId === configId });
    } catch (error) {
      const tenantError = error instanceof Error && /valid x-config-id/i.test(error.message);
      if (!tenantError) console.error("Load planning assumptions error:", error);
      res.status(tenantError ? 400 : 500).json({
        error: tenantError ? "A valid tenant scope is required" : "Failed to load planning assumptions",
      });
    }
  });

  app.put(
    "/api/planning-assumptions",
    accessPolicy.requireRoles("admin", "editor"),
    async (req, res) => {
      try {
        const configId = await resolveTenant(req);
        const parsed = planningAssumptionsSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: "Planning assumptions are invalid",
            details: parsed.error.issues.map((issue) => issue.message),
          });
          return;
        }
        const userId = authenticatedUserId(req);
        if (!userId) {
          res.status(401).json({ error: "Sign in is required to save planning assumptions" });
          return;
        }
        const snapshot = await store.save(configId, userId, parsed.data);
        res.json({ ...snapshot, canEdit: true });
      } catch (error) {
        const tenantError = error instanceof Error && /valid x-config-id/i.test(error.message);
        if (!tenantError) console.error("Save planning assumptions error:", error);
        res.status(tenantError ? 400 : 500).json({
          error: tenantError ? "A valid tenant scope is required" : "Failed to save planning assumptions",
        });
      }
    },
  );
}
