import { randomUUID } from "node:crypto";
import type { Express, Request, RequestHandler, Response } from "express";
import { createProjectKpiSchema, projectKpiFieldsSchema, updateProjectKpiSchema } from "@shared/schema";
import type { IStorage } from "./storage";
import { buildKpiCoverage } from "./kpiCoverage";
import { mapDivisionKpiToDbKpi } from "./kpiMapping";
import { authenticatedUserId } from "./accessPolicy";

interface KpiRouteDependencies {
  storage: Pick<IStorage, "getKpis" | "getDivisionKpisByConfig" | "getCompanyOverview" |
    "getProjects" | "getProject" | "getDivisions" | "scoped">;
  getRequestConfigId: (req: Request) => Promise<string>;
  requireEditor: RequestHandler;
  requireHistoryReader: RequestHandler;
}

// Evaluate the shared tenant editor policy without sending a denial to the
// public demo read response. Capability discovery and writes use the same guard.
export async function kpiEditCapability(req: Request, authenticate: RequestHandler): Promise<boolean> {
  return new Promise<boolean>((resolve, reject) => {
    const denied = () => { resolve(false); return response; };
    const response = {
      locals: {}, status: () => response, json: denied, send: denied, end: denied,
      sendStatus: denied, redirect: denied,
    } as unknown as Response;
    try {
      Promise.resolve(authenticate(req, response, (error?: unknown) => {
        if (error) reject(error);
        else resolve(true);
      })).catch(reject);
    } catch (error) {
      reject(error);
    }
  });
}

export function registerKpiRoutes(app: Express, deps: KpiRouteDependencies): void {
  const { storage, getRequestConfigId, requireEditor, requireHistoryReader } = deps;

  app.get("/api/kpis", async (req, res) => {
    try {
      const { projectId, businessUnitId } = req.query;
      if ((projectId !== undefined && typeof projectId !== "string") ||
          (businessUnitId !== undefined && typeof businessUnitId !== "string")) {
        return res.status(400).json({ error: "KPI filters must be strings" });
      }
      const cfgId = await getRequestConfigId(req);
      const [flatKpis, divisionKpis, overview, allProjects, divisions, canEdit, canViewHistory] = await Promise.all([
        storage.getKpis(undefined, undefined, cfgId),
        storage.getDivisionKpisByConfig(cfgId),
        storage.getCompanyOverview(cfgId),
        storage.getProjects(cfgId),
        storage.getDivisions(cfgId),
        kpiEditCapability(req, requireEditor),
        kpiEditCapability(req, requireHistoryReader),
      ]);
      // Preserve the curated flat business dataset when present: division
      // facts may be alternate representations of that same reported context.
      // Project entries alone must NOT switch off the division fallback.
      const ids = new Set(flatKpis.map((kpi) => kpi.id));
      const hasBusinessContext = flatKpis.some((kpi) => !kpi.projectId);
      const fallback = hasBusinessContext ? [] : divisionKpis.map(mapDivisionKpiToDbKpi)
        .filter((kpi) => !ids.has(kpi.id));
      const allKpis = [...flatKpis, ...fallback].filter((kpi) =>
        (!projectId || kpi.projectId === projectId) &&
        (!businessUnitId || kpi.businessUnitId === businessUnitId));
      const projects = allProjects.filter((project) =>
        (!projectId || project.id === projectId) &&
        (!businessUnitId || (project.divisionId ?? project.businessUnitId) === businessUnitId));
      const coverage = buildKpiCoverage({
        configId: cfgId, companyName: overview?.companyName, kpis: allKpis, projects, divisions,
      });
      res.json({ kpis: allKpis, coverage, canEdit, canViewHistory });
    } catch (error) {
      console.error("Get KPIs error:", error);
      res.status(500).json({ error: "Failed to get KPIs" });
    }
  });

  async function validateOwnership(
    cfgId: string, projectId: string, businessUnitId: string | null, res: Response,
  ): Promise<boolean> {
    const project = await storage.getProject(projectId, cfgId);
    if (!project || project.configId !== cfgId) {
      res.status(400).json({ error: "Project must belong to the selected tenant" });
      return false;
    }
    const divisionId = project.divisionId ?? project.businessUnitId ?? null;
    const divisions = await storage.getDivisions(cfgId);
    if (businessUnitId !== divisionId ||
        (divisionId !== null && !divisions.some((division) => division.id === divisionId && division.configId === cfgId))) {
      res.status(400).json({ error: "Business unit must match the project's valid tenant division" });
      return false;
    }
    return true;
  }

  app.post("/api/kpis", requireEditor, async (req, res) => {
    try {
      const parsed = createProjectKpiSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid project KPI", details: parsed.error.flatten() });
      }
      const cfgId = await getRequestConfigId(req);
      if (!await validateOwnership(cfgId, parsed.data.projectId, parsed.data.businessUnitId, res)) return;
      if (parsed.data.id && (await storage.getDivisionKpisByConfig(cfgId))
        .some((kpi) => kpi.id === parsed.data.id)) {
        return res.status(409).json({ error: "KPI id is already used by a reported business metric" });
      }
      const created = await storage.scoped(cfgId).createKpiWithHistory({
        ...parsed.data, id: parsed.data.id ?? randomUUID(),
      }, { actorId: authenticatedUserId(req), changeReason: "Initial project KPI recorded" });
      res.status(201).json({ success: true, kpi: created });
    } catch (error: any) {
      if (error?.code === "23505") return res.status(409).json({ error: "KPI id already exists" });
      console.error("Create KPI error:", error);
      res.status(500).json({ error: "Failed to create KPI" });
    }
  });

  app.patch("/api/kpis/:id", requireEditor, async (req, res) => {
    try {
      const parsed = updateProjectKpiSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid project KPI update", details: parsed.error.flatten() });
      }
      const cfgId = await getRequestConfigId(req);
      const existing = (await storage.getKpis(undefined, undefined, cfgId))
        .find((kpi) => kpi.id === req.params.id);
      if (!existing) return res.status(404).json({ error: "KPI not found" });
      if (!existing.projectId) {
        return res.status(400).json({ error: "Only existing project-owned KPIs can be edited" });
      }
      if (parsed.data.projectId !== undefined && parsed.data.projectId !== existing.projectId) {
        return res.status(400).json({ error: "KPI project ownership cannot be changed" });
      }
      const merged = projectKpiFieldsSchema.safeParse(Object.fromEntries(
        Object.keys(projectKpiFieldsSchema.shape).map((key) =>
          [key, key in parsed.data ? (parsed.data as any)[key] : (existing as any)[key]]),
      ));
      if (!merged.success) {
        return res.status(400).json({ error: "Invalid project KPI", details: merged.error.flatten() });
      }
      if (!await validateOwnership(cfgId, merged.data.projectId, merged.data.businessUnitId, res)) return;
      const { changeReason, ...updates } = parsed.data;
      const updated = await storage.scoped(cfgId).updateKpiWithHistory(req.params.id, updates, {
        actorId: authenticatedUserId(req), changeReason,
      });
      if (!updated) return res.status(404).json({ error: "KPI not found" });
      res.json({ success: true, kpi: updated });
    } catch (error) {
      console.error("Update KPI error:", error);
      res.status(500).json({ error: "Failed to update KPI" });
    }
  });

  app.get("/api/kpis/:id/history", requireHistoryReader, async (req, res) => {
    try {
      const cfgId = await getRequestConfigId(req);
      const existing = (await storage.getKpis(undefined, undefined, cfgId))
        .find(kpi => kpi.id === req.params.id && kpi.projectId);
      if (!existing) return res.status(404).json({ error: "KPI not found" });
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ history: await storage.scoped(cfgId).getKpiHistory(req.params.id) });
    } catch (error) {
      console.error("Get KPI history error:", error);
      res.status(500).json({ error: "Failed to get KPI history" });
    }
  });
}