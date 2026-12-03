import { randomUUID } from "node:crypto";
import type { Express, Request, RequestHandler, Response } from "express";
import {
  createOwnerEnteredKpiSchema,
  createProjectKpiSchema,
  ownerEnteredKpiBaseSchema,
  ownerEnteredKpiFieldsSchema,
  updateOwnerEnteredKpiSchema,
} from "@shared/schema";
import type { IStorage } from "./storage";
import { buildKpiCoverage, eligibleAllianzValueKpiProjects } from "./kpiCoverage";
import { mapDivisionKpiToDbKpi } from "./kpiMapping";
import { authenticatedUserId } from "./accessPolicy";
import { discloseTenantMetricEvidence } from "./metricEvidence";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { normalizeUnavailableMetricValue } from "@shared/reportedMetricValue";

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
      const fallback = hasBusinessContext ? [] : divisionKpis
        .filter((kpi) => String(kpi.status ?? "").trim().toLowerCase() !== "superseded")
        .map((kpi) => ({
        ...mapDivisionKpiToDbKpi(kpi),
        ...discloseTenantMetricEvidence(kpi, cfgId),
      }))
        .filter((kpi) => !ids.has(kpi.id));
      const eligibleProjectIds = cfgId === ALLIANZ_VRO_CONFIG_ID
        ? new Set(eligibleAllianzValueKpiProjects(allProjects).map((project) => project.id))
        : null;
      const allKpis = [...flatKpis, ...fallback].filter((kpi) =>
        String((kpi as { status?: string | null }).status ?? "").trim().toLowerCase() !== "superseded" &&
        (!eligibleProjectIds || !kpi.projectId || eligibleProjectIds.has(kpi.projectId)) &&
        (!projectId || kpi.projectId === projectId) &&
        (!businessUnitId || kpi.businessUnitId === businessUnitId))
        .map((kpi) => ({
          ...kpi,
          currentValue: normalizeUnavailableMetricValue(kpi.currentValue),
          baselineValue: normalizeUnavailableMetricValue(kpi.baselineValue),
          targetValue: normalizeUnavailableMetricValue(kpi.targetValue),
          unit: normalizeUnavailableMetricValue(kpi.unit),
          dataSource: normalizeUnavailableMetricValue(kpi.dataSource),
        }));
      const projectSource = eligibleProjectIds
        ? allProjects.filter((project) => eligibleProjectIds.has(project.id))
        : allProjects;
      const projects = projectSource.filter((project) =>
        (!projectId || project.id === projectId) &&
        (!businessUnitId || (project.divisionId ?? project.businessUnitId) === businessUnitId));
      const coverage = buildKpiCoverage({
        configId: cfgId, companyName: overview?.companyName, kpis: allKpis, projects, divisions,
      });
      res.json({
        kpis: allKpis,
        coverage,
        businessSegments: divisions.filter((division) => division.configId === cfgId)
          .map(({ id, name }) => ({ id, name })),
        canEdit,
        canViewHistory,
      });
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

  async function validateOwnerScope(
    cfgId: string,
    scope: "organization" | "business-segment" | "project",
    projectId: string | null,
    businessUnitId: string | null,
    res: Response,
  ): Promise<boolean> {
    if (scope === "project") {
      if (!projectId || !await validateOwnership(cfgId, projectId, businessUnitId, res)) return false;
      return true;
    }
    if (scope === "business-segment") {
      if (!businessUnitId) {
        res.status(400).json({ error: "Choose a business segment belonging to the active tenant." });
        return false;
      }
      const divisions = await storage.getDivisions(cfgId);
      if (!divisions.some((division) => division.id === businessUnitId && division.configId === cfgId)) {
        res.status(400).json({ error: "Business segment must belong to the active tenant." });
        return false;
      }
      return true;
    }
    return true;
  }

  app.post("/api/kpis", requireEditor, async (req, res) => {
    try {
      const modern = req.body?.scope === undefined
        ? null
        : createOwnerEnteredKpiSchema.safeParse(req.body);
      const legacy = modern === null ? createProjectKpiSchema.safeParse(req.body) : null;
      if ((modern && !modern.success) || (legacy && !legacy.success)) {
        const details = modern && !modern.success ? modern.error.flatten() : legacy && !legacy.success ? legacy.error.flatten() : undefined;
        return res.status(400).json({ error: "Invalid owner-entered KPI", details });
      }
      const parsed = modern?.success
        ? modern.data
        : legacy?.success
          ? { ...legacy.data, scope: "project" as const }
          : null;
      if (!parsed) return res.status(400).json({ error: "Invalid owner-entered KPI" });
      const cfgId = await getRequestConfigId(req);
      if (!await validateOwnerScope(cfgId, parsed.scope, parsed.projectId, parsed.businessUnitId, res)) return;
      if (parsed.id && (await storage.getDivisionKpisByConfig(cfgId))
        .some((kpi) => kpi.id === parsed.id)) {
        return res.status(409).json({ error: "KPI ID is already used by a source-fed business metric; source-fed records cannot be replaced in place." });
      }
      const { scope, ...fields } = parsed;
      const created = await storage.scoped(cfgId).createKpiWithHistory({
        ...fields,
        id: parsed.id ?? randomUUID(),
        entryOrigin: "owner_entered",
      }, {
        actorId: authenticatedUserId(req),
        changeReason: parsed.scope === "project" ? "Initial project KPI recorded" : "Initial owner-entered KPI recorded",
      });
      res.status(201).json({ success: true, kpi: created });
    } catch (error: any) {
      if (error?.code === "23505") return res.status(409).json({ error: "KPI id already exists" });
      console.error("Create KPI error:", error);
      res.status(500).json({ error: "Failed to create KPI" });
    }
  });

  app.patch("/api/kpis/:id", requireEditor, async (req, res) => {
    try {
      const parsed = updateOwnerEnteredKpiSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid owner-entered KPI update", details: parsed.error.flatten() });
      }
      const cfgId = await getRequestConfigId(req);
      const existing = (await storage.getKpis(undefined, undefined, cfgId))
        .find((kpi) => kpi.id === req.params.id);
      if (!existing) {
        const sourceMetric = (await storage.getDivisionKpisByConfig(cfgId))
          .some((kpi) => kpi.id === req.params.id);
        if (sourceMetric) {
          return res.status(400).json({
            error: "Source-fed KPI values are read-only. Submit a source correction for review; do not edit the reported record in place.",
          });
        }
        return res.status(404).json({ error: "KPI not found" });
      }
      if (existing.entryOrigin !== "owner_entered") {
        return res.status(400).json({
          error: "Source-fed KPI values are read-only. Submit a source correction for review; do not edit the reported record in place.",
        });
      }
      if (parsed.data.projectId !== undefined && parsed.data.projectId !== (existing.projectId ?? null)) {
        return res.status(400).json({ error: "KPI project ownership and project links cannot be changed." });
      }
      if (parsed.data.businessUnitId !== undefined && parsed.data.businessUnitId !== (existing.businessUnitId ?? null)) {
        return res.status(400).json({ error: "KPI organization/segment ownership cannot be changed." });
      }
      const scope = existing.projectId ? "project" : existing.businessUnitId ? "business-segment" : "organization";
      const merged = ownerEnteredKpiFieldsSchema.safeParse(Object.fromEntries(
        Object.keys(ownerEnteredKpiBaseSchema.shape).map((key) =>
          [key, key === "scope" ? scope : key in parsed.data ? (parsed.data as any)[key] : (existing as any)[key]]),
      ));
      if (!merged.success) {
        return res.status(400).json({ error: "Invalid owner-entered KPI", details: merged.error.flatten() });
      }
      if (!await validateOwnerScope(cfgId, scope, merged.data.projectId, merged.data.businessUnitId, res)) return;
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
        .find(kpi => kpi.id === req.params.id && kpi.entryOrigin === "owner_entered");
      if (!existing) return res.status(404).json({ error: "KPI not found" });
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ history: await storage.scoped(cfgId).getKpiHistory(req.params.id) });
    } catch (error) {
      console.error("Get KPI history error:", error);
      res.status(500).json({ error: "Failed to get KPI history" });
    }
  });
}