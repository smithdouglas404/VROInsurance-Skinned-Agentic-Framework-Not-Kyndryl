import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import {
  capabilities,
  dependencies,
  epics,
  features,
  programIncrements,
  projects,
  risks,
  services,
  sprints,
  vroMetrics,
  whiteLabelConfigs,
} from "@shared/schema";

export const ALLIANZ_DEMO_CONFIG_ID = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";

const asNumber = (value: unknown): number | null => {
  const parsed = Number.parseFloat(String(value ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
};

const asDate = (value: Date | string | null | undefined): Date | null => {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const demoProject = (id: string): boolean => !id.includes("-modeled-work-");

function statusForWindow(
  startValue: Date | string | null,
  endValue: Date | string | null,
  now: Date,
  activeStatus: "active" | "executing",
): "planning" | "active" | "executing" | "complete" | null {
  const start = asDate(startValue);
  const end = asDate(endValue);
  if (!start && !end) return null;
  if (start && start.getTime() > now.getTime()) return "planning";
  if (end && end.getTime() < now.getTime()) return "complete";
  return activeStatus;
}

/**
 * Reconciles derived and explicitly synthetic Allianz demo data only.
 * Report-backed facts, authored financial assumptions, and the 22 proposed
 * work packages are intentionally preserved.
 */
export async function reconcileAllianzDemoData(configId: string) {
  if (configId !== ALLIANZ_DEMO_CONFIG_ID) {
    throw new Error("Allianz demo reconciliation is restricted to the Allianz tenant");
  }

  return db.transaction(async (tx) => {
    const [config] = await tx
      .select({ id: whiteLabelConfigs.id, companyName: whiteLabelConfigs.companyName })
      .from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, configId));
    if (!config || config.companyName?.trim().toLowerCase() !== "allianz") {
      throw new Error("Allianz demo reconciliation refused: tenant identity did not match");
    }
    await tx.execute(sql`select id from white_label_configs where id = ${configId} for update`);

    const [projectRows, epicRows, capabilityRows, serviceRows, featureRows, dependencyRows, riskRows, piRows, sprintRows, metricRows] =
      await Promise.all([
        tx.select().from(projects).where(eq(projects.configId, configId)),
        tx.select().from(epics).where(eq(epics.configId, configId)),
        tx.select().from(capabilities).where(eq(capabilities.configId, configId)),
        tx.select().from(services).where(eq(services.configId, configId)),
        tx.select().from(features).where(eq(features.configId, configId)),
        tx.select().from(dependencies).where(eq(dependencies.configId, configId)),
        tx.select().from(risks).where(eq(risks.configId, configId)),
        tx.select().from(programIncrements).where(eq(programIncrements.configId, configId)),
        tx.select().from(sprints).where(eq(sprints.configId, configId)),
        tx.select().from(vroMetrics).where(eq(vroMetrics.configId, configId)),
      ]);

    const result = {
      capabilitiesReconciled: 0,
      danglingServiceProjectsCleared: 0,
      unassessedRisksReopened: 0,
      programIncrementStatusesReconciled: 0,
      sprintStatusesReconciled: 0,
      modeledVroRollupsUpdated: 0,
      illustrativeVroMetricsLabeled: 0,
    };

    const projectIds = new Set(projectRows.map((row) => row.id));
    const projectById = new Map(projectRows.map((row) => [row.id, row]));
    const projectsInScope = projectRows.filter((row) => demoProject(row.id));
    const inScopeProjectIds = new Set(projectsInScope.map((row) => row.id));
    const epicById = new Map(epicRows.map((row) => [row.id, row]));

    // A capability's stream is its source-aligned scope. Never retain an epic
    // link that points into a different stream; use a same-stream epic when one
    // exists, otherwise leave the capability unlinked rather than inventing a
    // cross-stream relationship.
    for (const capability of capabilityRows) {
      if (!capability.valueStreamId || !capability.epicId) continue;
      const currentEpic = epicById.get(capability.epicId);
      if (currentEpic?.valueStreamId === capability.valueStreamId) continue;
      const sameStreamEpics = epicRows
        .filter((epic) => epic.valueStreamId === capability.valueStreamId)
        .sort((a, b) => {
          const typePreference =
            Number(a.type !== capability.type) - Number(b.type !== capability.type);
          return typePreference || a.id.localeCompare(b.id);
        });
      const nextEpicId = sameStreamEpics[0]?.id ?? null;
      await tx
        .update(capabilities)
        .set({ epicId: nextEpicId })
        .where(and(eq(capabilities.id, capability.id), eq(capabilities.configId, configId)));
      result.capabilitiesReconciled++;
    }

    // Services may stand alone, but a non-null project link must resolve inside
    // this tenant. Do not guess a replacement project from a service name.
    for (const service of serviceRows) {
      if (!service.projectId || projectIds.has(service.projectId)) continue;
      await tx
        .update(services)
        .set({ projectId: null })
        .where(and(eq(services.id, service.id), eq(services.configId, configId)));
      result.danglingServiceProjectsCleared++;
    }

    // An unassessed risk is not in a mitigated or resolved state. Re-open only
    // records whose own fields explicitly say assessment is still pending.
    for (const risk of riskRows) {
      const assessmentText = [risk.name, risk.probability, risk.impact, risk.mitigation, risk.owner]
        .filter(Boolean)
        .join(" ");
      if (!/not assessed|assessment pending|pending assessment/i.test(assessmentText)) continue;
      if ((risk.status ?? "").toLowerCase() === "open") continue;
      await tx
        .update(risks)
        .set({ status: "open" })
        .where(and(eq(risks.id, risk.id), eq(risks.configId, configId)));
      result.unassessedRisksReopened++;
    }

    const now = new Date();
    for (const pi of piRows) {
      const nextStatus = statusForWindow(pi.startDate, pi.endDate, now, "executing");
      if (!nextStatus || pi.status === nextStatus) continue;
      await tx
        .update(programIncrements)
        .set({ status: nextStatus })
        .where(and(eq(programIncrements.id, pi.id), eq(programIncrements.configId, configId)));
      result.programIncrementStatusesReconciled++;
    }
    for (const sprint of sprintRows) {
      const nextStatus = statusForWindow(sprint.startDate, sprint.endDate, now, "active");
      if (!nextStatus || sprint.status === nextStatus) continue;
      await tx
        .update(sprints)
        .set({ status: nextStatus })
        .where(and(eq(sprints.id, sprint.id), eq(sprints.configId, configId)));
      result.sprintStatusesReconciled++;
    }

    const managedSource = (source: string | null) =>
      source === "White-label onboarding for allianz" ||
      source?.startsWith("Modeled Allianz demo rollup —") === true ||
      source?.startsWith("Illustrative Allianz demo assumption —") === true;
    const metricBySuffix = (suffix: string) =>
      metricRows.find((metric) => metric.metricKey.endsWith(`-${suffix}`));
    const updateMetric = async (
      suffix: string,
      value: string,
      unit: string,
      label: string,
      source: string,
    ) => {
      const metric = metricBySuffix(suffix);
      if (!metric || !managedSource(metric.source)) return;
      if (
        metric.value === value &&
        metric.unit === unit &&
        metric.label === label &&
        metric.source === source
      ) {
        return;
      }
      await tx
        .update(vroMetrics)
        .set({ value, unit, label, source })
        .where(and(eq(vroMetrics.id, metric.id), eq(vroMetrics.configId, configId)));
      result.modeledVroRollupsUpdated++;
    };

    const activeCount = projectsInScope.filter((project) => project.status === "active").length;
    const completedCount = projectsInScope.filter((project) =>
      /^(completed|complete|done)$/i.test(project.status ?? ""),
    ).length;
    const inFlightFeatureCount = featureRows.filter(
      (feature) =>
        inScopeProjectIds.has(feature.projectId) &&
        /^(active|in-progress|in progress|doing)$/i.test(feature.status ?? ""),
    ).length;
    const scopedDependencies = dependencyRows.filter((dependency) =>
      inScopeProjectIds.has(dependency.projectId),
    );
    const greenDependencyCount = scopedDependencies.filter(
      (dependency) => (dependency.status ?? "").toLowerCase() === "green",
    ).length;

    await updateMetric(
      "active-projects",
      String(activeCount),
      `of ${projectsInScope.length} modeled projects`,
      "Active Projects",
      "Modeled Allianz demo rollup — current project status counts; proposed work packages excluded.",
    );
    await updateMetric(
      "biz-project-delivery",
      String(completedCount),
      `completed of ${projectsInScope.length} modeled projects`,
      "Completed Projects",
      "Modeled Allianz demo rollup — completed status count from in-scope project records; not reported company performance.",
    );
    await updateMetric(
      "features-in-flight",
      String(inFlightFeatureCount),
      "in-flight features; proposed work packages excluded",
      "Features In-Flight",
      "Modeled Allianz demo rollup — counts in-progress features linked to non-proposed projects.",
    );
    if (scopedDependencies.length) {
      await updateMetric(
        "dependency-health",
        `${greenDependencyCount}/${scopedDependencies.length}`,
        "green / all in-scope modeled dependencies",
        "Dependency Health",
        "Modeled Allianz demo rollup — green dependency records divided by all dependencies on non-proposed projects.",
      );
    }

    const budgetUnits = new Set(projectsInScope.map((project) => project.budgetUnit?.trim()).filter(Boolean));
    const budgets = projectsInScope.map((project) => asNumber(project.budgetTotal));
    if (budgetUnits.size === 1 && budgets.every((value): value is number => value != null)) {
      const budgetSum = budgets.reduce((sum, value) => sum + value, 0);
      const unit = [...budgetUnits][0]!;
      await updateMetric(
        "total-portfolio-value",
        budgetSum.toFixed(1),
        `${unit} planned project budgets`,
        "Total Planned Project Budget",
        `Modeled Allianz demo rollup — sum of ${projectsInScope.length} project budget fields; planned amount, not actual spend.`,
      );
    }

    const velocities = projectsInScope
      .filter((project) => (project.status ?? "").toLowerCase() !== "planning")
      .map((project) => asNumber(project.velocity))
      .filter((value): value is number => value != null);
    if (velocities.length) {
      await updateMetric(
        "portfolio-velocity",
        String(Math.round(velocities.reduce((sum, value) => sum + value, 0))),
        "modeled project points per sprint",
        "Portfolio Velocity (modeled)",
        "Modeled Allianz demo rollup — sum of stored project velocity assumptions for non-proposed, non-planning projects.",
      );
    }

    const inScopeEpicIds = new Set(
      projectsInScope.map((project) => project.epicId).filter((id): id is string => Boolean(id)),
    );
    const inScopeEpics = [...inScopeEpicIds]
      .map((id) => epicById.get(id))
      .filter((epic): epic is (typeof epicRows)[number] => Boolean(epic));
    const businessEpics = inScopeEpics.filter((epic) => (epic.type ?? "").toLowerCase() === "business").length;
    const enablerEpics = inScopeEpics.filter((epic) => (epic.type ?? "").toLowerCase() === "enabler").length;
    if (inScopeEpics.length) {
      await updateMetric(
        "tech-biz-split",
        `${businessEpics}/${enablerEpics}`,
        "business / enabler epics",
        "Business / Technology Split",
        "Modeled Allianz demo rollup — unique linked project epics grouped by business/enabler type.",
      );
    }

    const illustrativeLabels: Record<string, string> = {
      "portfolio-roi": "Portfolio ROI (illustrative estimate)",
      "benefit-realization": "Benefit Realization (illustrative estimate)",
      "value-leakage": "Value Leakage (illustrative estimate)",
      "cost-avoidance": "Cost Avoidance (illustrative estimate)",
      "resource-utilization": "Resource Utilization (illustrative estimate)",
    };
    for (const [suffix, label] of Object.entries(illustrativeLabels)) {
      const metric = metricBySuffix(suffix);
      if (
        !metric ||
        (metric.source !== "White-label onboarding for allianz" &&
          metric.source !== "Illustrative Allianz demo assumption — retained seed value; not a measured or realized company outcome.")
      ) {
        continue;
      }
      const source =
        "Illustrative Allianz demo assumption — retained seed value; not a measured or realized company outcome.";
      const unit = suffix === "cost-avoidance" && metric.unit === "$M"
        ? "€M (illustrative)"
        : metric.unit;
      if (metric.label === label && metric.source === source && metric.unit === unit) continue;
      await tx
        .update(vroMetrics)
        .set({ label, source, unit })
        .where(and(eq(vroMetrics.id, metric.id), eq(vroMetrics.configId, configId)));
      result.illustrativeVroMetricsLabeled++;
    }

    return result;
  });
}