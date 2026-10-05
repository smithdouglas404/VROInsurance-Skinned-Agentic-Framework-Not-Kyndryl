import { and, eq, like, sql } from "drizzle-orm";
import { db } from "./db";
import { whiteLabelConfigs, projects, projectMetrics, kpis, milestones } from "@shared/schema";
import { buildProjectTelemetry, modeledCompletionValues } from "./projectTelemetryModel";
import { completeProjectMetrics } from "./whiteLabelDensity";
import { ALLIANZ_DEMO_CONFIG_ID } from "./allianzDemoReconciliation";

/**
 * Non-destructive final-project reconciliation. No reapply, AI call, random
 * drift, action execution, or modification of reported company disclosures.
 */
export async function ensureProjectTelemetryCompleteness(configId: string) {
  if (!configId.trim() || configId === "default") throw new Error("A concrete tenant is required");
  return db.transaction(async tx => {
    const [config] = await tx.select({ id: whiteLabelConfigs.id, companyName: whiteLabelConfigs.companyName }).from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, configId));
    if (!config) throw new Error("Unknown project telemetry tenant");
    const isAllianzDemo =
      configId === ALLIANZ_DEMO_CONFIG_ID && config.companyName?.trim().toLowerCase() === "allianz";
    await tx.execute(sql`select id from white_label_configs where id = ${configId} for update`);
    const projectRows = await tx.select().from(projects).where(eq(projects.configId, configId));
    const metricRows = await tx.select().from(projectMetrics).where(eq(projectMetrics.configId, configId));
    const kpiRows = await tx.select().from(kpis).where(eq(kpis.configId, configId));
    const milestoneRows = await tx.select().from(milestones).where(eq(milestones.configId, configId));
    const existingKeys = new Set(metricRows.map(row => `${row.projectId}:${row.metricKey}`));
    let projectTelemetryInserted = 0;
    let modeledProjectKpisUpdated = 0;
    let modeledProjectKpisInserted = 0;
    let proposedProjectTelemetryRemoved = 0;

    if (isAllianzDemo) {
      for (const project of projectRows.filter((row) => row.id.includes("-modeled-work-"))) {
        const removed = await tx
          .delete(projectMetrics)
          .where(and(
            eq(projectMetrics.configId, configId),
            eq(projectMetrics.projectId, project.id),
            like(projectMetrics.id, `${project.id}-modeled-telemetry-%`),
          ))
          .returning({ id: projectMetrics.id });
        proposedProjectTelemetryRemoved += removed.length;
      }
    }

    for (const project of projectRows) {
      // Proposed Allianz work packages have no delivery telemetry yet. Keep
      // their 0-of-3 planning state rather than generating current readings.
      if (isAllianzDemo && project.id.includes("-modeled-work-")) continue;
      for (const metric of buildProjectTelemetry(configId, project.id, project.name)) {
        const key = `${project.id}:${metric.metricKey}`;
        if (existingKeys.has(key)) continue;
        const inserted = await tx.insert(projectMetrics).values(metric).onConflictDoNothing().returning();
        if (inserted.length) projectTelemetryInserted++;
        existingKeys.add(key);
      }
      const projectKpis = kpiRows.filter(row => row.projectId === project.id);
      const scaffoldRows = projectKpis.filter(row =>
        /planning scaffold only/i.test(row.dataSource ?? "") &&
        row.currentValue == null && row.baselineValue == null && row.targetValue == null);
      const modeledRows = isAllianzDemo
        ? projectKpis.filter((row) =>
            /^Modeled synthetic delivery planning records/i.test(row.dataSource ?? ""),
          )
        : [];
      const managedRows = [...new Map([...scaffoldRows, ...modeledRows].map((row) => [row.id, row])).values()];
      // Preserve authored/reported KPI definitions and measurements. Only the
      // explicit generated scaffold or Allianz's previously modeled KPI is
      // refreshed from its current milestone records.
      if (projectKpis.length && !managedRows.length) continue;
      const projectMilestones = milestoneRows.filter(row => row.projectId === project.id);
      const metrics = completeProjectMetrics(project);
      const values = projectMilestones.length
        ? modeledCompletionValues(
            projectMilestones.filter(row => /^(completed|complete|done)$/i.test(row.status ?? "")).length,
            projectMilestones.length,
          )
        : modeledCompletionValues(metrics.deliverablesDone, metrics.deliverablesTotal);
      const name = projectMilestones.length ? "Milestone completion (modeled)" : "Delivery completion (modeled)";
      const modeled = {
        ...values,
        name,
        description: `Synthetic planning KPI for ${project.name}, calculated from its modeled ${projectMilestones.length ? "milestone" : "deliverable"} records. Baseline is the start of the plan; target is full completion. Not a reported actual or sponsor-approved target.`,
        dataSource: "Modeled synthetic delivery planning records — not reported actuals.",
        reportingPeriod: "Modeled project planning snapshot",
        trend: "stable",
      };
      if (managedRows.length) {
        for (const row of managedRows) {
          const modeledRecord = modeled as Record<string, unknown>;
          const rowRecord = row as unknown as Record<string, unknown>;
          if (!Object.keys(modeledRecord).some((key) => rowRecord[key] !== modeledRecord[key])) continue;
          await tx.update(kpis).set({ ...modeled, updatedAt: new Date() })
            .where(and(eq(kpis.id, row.id), eq(kpis.configId, configId), eq(kpis.projectId, project.id)));
          modeledProjectKpisUpdated++;
        }
      } else {
        const inserted = await tx.insert(kpis).values({
          id: `${project.id}-kpi-modeled-completion`,
          configId, projectId: project.id, businessUnitId: project.divisionId ?? project.businessUnitId,
          category: "Delivery", weight: "1", measurementFrequency: "quarterly", ...modeled,
        }).onConflictDoNothing().returning();
        modeledProjectKpisInserted += inserted.length;
      }
    }
    return {
      projectsAudited: projectRows.length,
      projectTelemetryInserted,
      proposedProjectTelemetryRemoved,
      modeledProjectKpisUpdated,
      modeledProjectKpisInserted,
    };
  });
}