import { and, eq } from "drizzle-orm";
import { db } from "./db";
import {
  whiteLabelConfigs, projects, epics, features, stories, tasks, milestones,
  kpis, businessCases, dependencies, risks, services, projectMetrics, incidents,
} from "@shared/schema";
import { ALLIANZ_DEMO_CONFIG_ID } from "./allianzDemoReconciliation";
import { ALLIANZ_WORK_PACKAGES } from "./allianzPortfolioCatalog";
import { buildAllianzWorkPackageScenario, WORK_PACKAGE_SCENARIO_NOTICE } from "./allianzWorkPackageModel";
import { ALLIANZ_AIOPS_NOTICE, aiopsHash, buildSyntheticIncidentResolution } from "./allianzAiopsModel";

/** Apply varied synthetic delivery snapshots once per package, not on every replay. */
export async function reconcileAllianzWorkPackageVariation(
  configId: string,
  now = new Date(),
  database: typeof db = db,
) {
  if (configId !== ALLIANZ_DEMO_CONFIG_ID) throw new Error("Allianz work-package variation requires the Allianz tenant");
  return database.transaction(async tx => {
    const [config] = await tx.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId)).for("update");
    if (config?.companyName.trim().toLowerCase() !== "allianz") throw new Error("Allianz tenant identity did not match");
    const tenantProjects = await tx.select().from(projects).where(eq(projects.configId, configId));
    let workPackageScenariosUpdated = 0;
    for (const spec of ALLIANZ_WORK_PACKAGES) {
      const id = `${configId}-modeled-work-${spec.slug}`;
      const project = tenantProjects.find(p => p.id === id);
      if (!project || project.description?.includes(WORK_PACKAGE_SCENARIO_NOTICE)) continue;
      const m = buildAllianzWorkPackageScenario(spec.slug, now);
      const whereProject = and(eq(projects.id, id), eq(projects.configId, configId));
      const names = ["Scope, sponsor and baseline review", "Control and workflow design review",
        "Pilot acceptance and measurement readiness", "Release approval and handover"];
      await tx.update(projects).set({
        description: `${project.description ?? spec.purpose}\n\n${WORK_PACKAGE_SCENARIO_NOTICE}\nDeliverables are modeled acceptance checkpoints; story completion is tracked separately.`,
        status: m.status, deliverablesDone: m.done, deliverablesTotal: m.total,
        scopeTotal: 9, scopeDelivered: m.scopeDelivered, scopeUnit: "stories",
        startDate: m.startDate, endDate: m.endDate, safeStage: m.safeStage,
        epicProgress: `${m.progress}%`, okrProgress: m.progress,
        predictability: m.predictability, velocity: m.velocity,
        nextMilestone: m.milestoneDone === 4 ? "Synthetic handover completed" : names[m.milestoneDone],
        aiInsight: `${WORK_PACKAGE_SCENARIO_NOTICE} ${m.done}/${m.total} acceptance checkpoints complete; ${m.scopeDelivered}/9 stories complete.`,
        riskMitigation: m.status === "planning" ? "Synthetic discovery: scope and control design pending."
          : m.status === "delayed" ? "Synthetic delay: resolve acceptance exceptions and replan the overdue review."
          : m.status === "at-risk" ? "Synthetic risk: remediate validation and dependency signals before the next release."
          : "Synthetic control scenario: retain review evidence and monitor the staged rollout.",
      }).where(whereProject);
      if (project.epicId) await tx.update(epics).set({
        status: m.safeStage, progress: String(m.progress),
        description: `${spec.purpose} ${WORK_PACKAGE_SCENARIO_NOTICE}`,
      }).where(and(eq(epics.id, project.epicId), eq(epics.configId, configId)));
      for (let fi = 0; fi < 3; fi++) {
        const featureId = `${id}-feature-${fi}`;
        const doneStories = Math.max(0, Math.min(3, m.scopeDelivered - fi * 3));
        await tx.update(features).set({
          status: doneStories === 3 ? "done" : fi * 3 <= m.scopeDelivered && m.status !== "planning" && m.status !== "completed" ? "in-progress" : "backlog",
          storyPoints: "15", completedPoints: String(doneStories * 5),
          description: `${spec.features[fi]}. ${WORK_PACKAGE_SCENARIO_NOTICE}`,
        }).where(and(eq(features.id, featureId), eq(features.configId, configId)));
        for (let si = 0; si < 3; si++) {
          const storyId = `${featureId}-story-${si}`;
          const done = fi * 3 + si < m.scopeDelivered;
          const working = fi * 3 + si === m.scopeDelivered && !["planning", "completed"].includes(m.status);
          await tx.update(stories).set({ status: done ? "done" : working ? "in-progress" : "backlog", storyPoints: "5" })
            .where(and(eq(stories.id, storyId), eq(stories.configId, configId)));
          await tx.update(tasks).set({ status: done ? "done" : working ? "in-progress" : "todo",
            effortHours: "8", assignee: working || done ? "Synthetic delivery team" : null })
            .where(and(eq(tasks.storyId, storyId), eq(tasks.configId, configId)));
        }
      }
      for (let i = 0; i < 4; i++) await tx.update(milestones).set({
        targetDate: m.milestoneDates[i], status: i < m.milestoneDone ? "completed" : m.status === "delayed" && i === m.milestoneDone ? "delayed" : "pending",
        deliverables: `${WORK_PACKAGE_SCENARIO_NOTICE} ${spec.features.join("; ")}.`,
      }).where(and(eq(milestones.id, `${id}-milestone-${i}`), eq(milestones.configId, configId)));
      await tx.update(kpis).set({
        baselineValue: m.baseline, targetValue: m.target, currentValue: m.current,
        description: `Synthetic outcome scenario for ${spec.measure.toLowerCase()}; not company-reported performance.`,
        dataSource: WORK_PACKAGE_SCENARIO_NOTICE, reportingPeriod: `Synthetic delivery snapshot ${now.toISOString().slice(0, 10)}`,
        improvementDirection: m.improvementDirection, trend: m.status === "active" || m.status === "completed" ? "improving" : "stable",
      }).where(and(eq(kpis.id, `${id}-kpi`), eq(kpis.configId, configId)));
      await tx.insert(kpis).values({
        id: `${id}-kpi-modeled-completion`, configId, projectId: id, businessUnitId: project.divisionId,
        name: "Milestone completion (modeled)", currentValue: String(m.milestoneDone * 25), baselineValue: "0", targetValue: "100", unit: "%",
        dataSource: "Modeled synthetic delivery planning records — not reported actuals.",
      }).onConflictDoNothing();
      const criteria = [
        { id: "sponsor", name: "Synthetic scope readiness", met: m.readiness >= 1 },
        { id: "budget", name: "Synthetic funding readiness", met: m.readiness >= 2 },
        { id: "baseline", name: "Synthetic measurement readiness", met: m.readiness >= 3 },
      ];
      await tx.update(businessCases).set({
        status: m.readiness === 3 ? "approved" : m.readiness === 0 ? "draft" : "in-review",
        governanceStage: m.safeStage, goNoGoCriteria: criteria,
        goNoGoScore: `${criteria.filter(c => c.met).length}/${criteria.length}`,
        source: `${WORK_PACKAGE_SCENARIO_NOTICE} Strategic rationale: ${spec.anchor}.`,
        riskLevel: m.status === "at-risk" || m.status === "delayed" ? "high" : m.status === "completed" ? "low" : "medium",
      }).where(and(eq(businessCases.id, `${id}-case`), eq(businessCases.configId, configId)));
      await tx.update(risks).set({
        name: m.status === "planning" ? "Synthetic scope and control design pending"
          : m.status === "delayed" ? "Synthetic acceptance review delay"
          : m.status === "at-risk" ? "Synthetic validation and dependency exposure" : "Synthetic rollout control monitoring",
        status: m.status === "completed" ? "mitigated" : "open",
        probability: m.status === "at-risk" ? "high" : m.status === "completed" ? "low" : "medium",
        mitigation: WORK_PACKAGE_SCENARIO_NOTICE,
      }).where(and(eq(risks.id, `${id}-risk`), eq(risks.configId, configId)));
      await tx.update(services).set({
        status: m.serviceStatus,
        description: `${WORK_PACKAGE_SCENARIO_NOTICE} ${ALLIANZ_AIOPS_NOTICE}`,
      }).where(and(eq(services.projectId, id), eq(services.configId, configId)));
      if (m.serviceStatus === "healthy") {
        const linkedServices = await tx.select().from(services)
          .where(and(eq(services.projectId, id), eq(services.configId, configId)));
        for (const service of linkedServices) {
          const incidentRows = await tx.select().from(incidents)
            .where(and(eq(incidents.serviceId, service.id), eq(incidents.configId, configId)));
          for (const incident of incidentRows) {
            if (incident.status === "resolved") continue;
            const resolution = buildSyntheticIncidentResolution(incident, now);
            if (!resolution) throw new Error(`Cannot align synthetic incident history: ${incident.id}`);
            await tx.update(incidents).set({ status: "resolved", ...resolution })
              .where(and(eq(incidents.id, incident.id), eq(incidents.configId, configId)));
          }
        }
      }
      const impaired = m.status === "at-risk" || m.status === "delayed";
      const telemetryValues: Record<string, string> = {
        spi: (m.status === "completed" ? 1 : m.status === "planning" ? 1 :
          (impaired ? 0.74 : 0.96) + (aiopsHash(`${id}:spi`) % 12) / 100).toFixed(2),
        cpi: (m.status === "planning" ? 1 :
          (impaired ? 0.84 : 0.95) + (aiopsHash(`${id}:cpi`) % 12) / 100).toFixed(2),
        change_adoption: String(m.status === "planning" ? 15 : Math.round(30 + m.fraction * 65)),
        sprint_velocity: m.velocity,
      };
      for (const [key, value] of Object.entries(telemetryValues)) {
        await tx.update(projectMetrics).set({ currentValue: value, previousValue: value })
          .where(and(eq(projectMetrics.configId, configId), eq(projectMetrics.projectId, id), eq(projectMetrics.metricKey, key)));
      }
      const deps = await tx.select().from(dependencies).where(and(eq(dependencies.projectId, id), eq(dependencies.configId, configId)));
      for (const dep of deps) {
        const targetSlug = dep.targetProjectId?.split("-modeled-work-")[1];
        if (!targetSlug) continue;
        const target = buildAllianzWorkPackageScenario(targetSlug, now);
        await tx.update(dependencies).set({
          status: target.status === "completed" ? "green" : target.status === "planning" ? "pending" : target.status === "at-risk" || target.status === "delayed" ? "red" : "amber",
          description: "Synthetic sequencing scenario: staged interface readiness can support pilot work before full prerequisite rollout.",
        }).where(and(eq(dependencies.id, dep.id), eq(dependencies.configId, configId)));
      }
      workPackageScenariosUpdated++;
    }
    return { workPackageScenariosUpdated };
  });
}
