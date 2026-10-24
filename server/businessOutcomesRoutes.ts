import type { Express } from "express";
import type { IStorage, TenantRequestLike } from "./storage";
import { aggregateBusinessOutcomes } from "./businessOutcomes";
import type { BusinessOutcomeInputs } from "./businessOutcomes";
import { applyRecordedOutcomeEvidence } from "@shared/businessOutcomeRecordedEvidence";
import type { OutcomePeriod, OutcomeRecord } from "@shared/businessOutcomeRecords";
import type { Division, DivisionOkr } from "@shared/schema";
import { z } from "zod";
import type { AllianzFinancialScenario } from "../shared/allianzFinancialScenario";
import type { Project } from "../shared/schema";
import type { PlanningScenario } from "@shared/planningAssumptions";
import { buildVroObjectiveProjects } from "@shared/vroObjectives";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import {
  allianzReportObjectives, buildAllianzCoreRoeBridge, buildAllianzPcUnderwritingBridge,
} from "./allianzReportOkrs";

interface BusinessOutcomesRouteDependencies {
  storage: Pick<
    IStorage,
    "getVroMetrics" | "getBusinessCases" | "getOkrsWithKeyResults" | "getKpis" | "getProjects" | "getDivisions" | "getDivisionOkrs"
  >;
  getExplicitRequestConfigId(req: TenantRequestLike): Promise<string>;
  listOutcomeRecords?(configId: string): Promise<OutcomeRecord[]>;
  loadFinancialScenarios?(configId: string, projects: Project[]): Promise<AllianzFinancialScenario[]>;
  loadApprovedValueCases?(configId: string): Promise<BusinessCaseLifecycle[]>;
  loadPlanningScenario?(configId: string): Promise<PlanningScenario | null>;
}

const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
});
const periodSchema = z.object({
  periodStart: calendarDate,
  periodEnd: calendarDate,
}).refine((period) => period.periodStart <= period.periodEnd);

function finiteNumber(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const normalized = String(value).trim().replace(/,/g, "");
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return null;
  const numeric = Number(normalized);
  return Number.isFinite(numeric) ? numeric : null;
}

function mapSourceBackedDivisionOkr(
  division: Pick<Division, "id" | "name">,
  okr: DivisionOkr,
  configId: string,
): BusinessOutcomeInputs["okrs"][number] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(okr.keyResults || "");
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;

  const keyResults = parsed.flatMap((entry, index) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    const current = finiteNumber(item.progress);
    const source = typeof item.source === "string" ? item.source.trim() : "";
    if (item.progressReported !== true || current === null || !source) return [];
    const target = finiteNumber(item.target);
    const unit = typeof item.unit === "string" ? item.unit : null;
    const result = String(item.result ?? item.description ?? item.name ?? `Key result ${index + 1}`);
    return [{
      id: `${okr.id}-key-result-${index + 1}`,
      metricName: result,
      description: result,
      currentValue: String(current),
      targetValue: target === null ? null : String(target),
      unit,
      improvementDirection: "higher" as const,
      ...(target !== null && target > 0 ? { progressBasis: "target-attainment" as const } : {}),
      dataSource: source,
      dataSourceUrl: typeof item.sourceUrl === "string" ? item.sourceUrl : null,
      reportingPeriod: typeof item.period === "string" ? item.period : null,
    }];
  });
  if (!keyResults.length) return null;

  const firstSource = keyResults.find((keyResult) => keyResult.dataSource);
  return {
    id: `division-okr-${okr.id}`,
    configId,
    objective: `${division.name} — ${okr.objective}`,
    dataSource: firstSource?.dataSource,
    dataSourceUrl: firstSource?.dataSourceUrl,
    reportingPeriod: firstSource?.reportingPeriod,
    href: `/division/${encodeURIComponent(division.id)}`,
    keyResults,
  };
}

export function registerBusinessOutcomesRoutes(
  app: Express,
  dependencies: BusinessOutcomesRouteDependencies,
): void {
  app.get("/api/vro-objectives", async (req, res) => {
    try {
      const configId = await dependencies.getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID) {
        res.status(404).json({ error: "The VRO objective model is available in the Allianz workspace." });
        return;
      }
      const [projects, cases, divisions, approvedCases] = await Promise.all([
        dependencies.storage.getProjects(configId),
        dependencies.storage.getBusinessCases(configId),
        dependencies.storage.getDivisions(configId),
        dependencies.loadApprovedValueCases?.(configId) ?? Promise.resolve([]),
      ]);
      const scenarios = await dependencies.loadFinancialScenarios?.(configId, projects) ?? [];
      const objectiveProjects = buildVroObjectiveProjects(configId, projects, cases, scenarios, approvedCases);
      const divisionNames = new Map(divisions.filter(d => d.configId === configId).map(d => [d.id, d.name]));
      res.json({
        configId, currency: "EUR", period: "Annual run-rate",
        projects: objectiveProjects.map(p => ({ ...p, divisionName: p.divisionId ? divisionNames.get(p.divisionId) : undefined })),
        coverage: { totalProjects: projects.length, modeledProjects: objectiveProjects.length },
        reportObjectives: allianzReportObjectives,
        underwritingBridge: buildAllianzPcUnderwritingBridge(),
        coreRoeBridge: buildAllianzCoreRoeBridge(),
        inputBasis: {
          financial: "Saved project return assumptions and approved Business Case inputs",
          operating: "Operating model defaults; inspect and vary in the Value Driver Tree",
          capitalizationYears: 5,
          formula: "Cash-converted FTE efficiency + third-party spend reduction − tech run costs − amortization",
        },
      });
    } catch (error) {
      const invalidScope = error instanceof Error && /valid x-config-id tenant header is required/i.test(error.message);
      if (!invalidScope) console.error("VRO objective model failed:", error);
      res.status(invalidScope ? 400 : 500).json({ error: invalidScope ? "A valid tenant scope is required" : "Failed to load VRO objectives" });
    }
  });
  app.get("/api/business-outcomes", async (req, res) => {
    try {
      const configId = await dependencies.getExplicitRequestConfigId(req);
      const [metrics, businessCases, okrs, kpis, projects, divisions, planningScenario] = await Promise.all([
        dependencies.storage.getVroMetrics(undefined, configId),
        dependencies.storage.getBusinessCases(configId),
        dependencies.storage.getOkrsWithKeyResults(configId),
        dependencies.storage.getKpis(undefined, undefined, configId),
        dependencies.storage.getProjects(configId),
        dependencies.storage.getDivisions(configId),
        dependencies.loadPlanningScenario?.(configId) ?? Promise.resolve(null),
      ]);
      const divisionOkrs = (await Promise.all(divisions.map(async (division) => {
        const records = await dependencies.storage.getDivisionOkrs(division.id);
        return records
          .filter((record) => record.configId === configId)
          .map((record) => mapSourceBackedDivisionOkr(division, record, configId))
          .filter((record): record is BusinessOutcomeInputs["okrs"][number] => record !== null);
      }))).flat();
      const base = aggregateBusinessOutcomes({
        configId,
        metrics,
        businessCases,
        okrs: [...okrs, ...divisionOkrs],
        kpis,
        projects,
        financialScenarios: await dependencies.loadFinancialScenarios?.(configId, projects),
        planningScenario: planningScenario ?? undefined,
      });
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