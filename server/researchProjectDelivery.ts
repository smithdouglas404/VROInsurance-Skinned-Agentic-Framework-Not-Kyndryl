import { and, eq, isNull } from "drizzle-orm";
import { db } from "./db";
import { whiteLabelConfigs, divisions, projects, epics, features, stories, okrs, keyResults, kpis, valueStreams } from "@shared/schema";

export interface ResearchProjectDeliveryPlan {
  id: string; divisionId: string; name: string; description: string; objective: string;
  sourceUrl: string; workPackages: string[];
  demoProgress?: number;
  demoBudgetUsdMillions?: string;
  ownerRole?: string;
  nextAction?: string;
  measures: Array<{
    name: string; unit: string; target: string; direction: "higher" | "lower";
    demoBaseline?: string; demoCurrent?: string;
  }>;
}

/** Opt-in source plans only. Inserts missing rows; never rewrites owner values. */
export async function ensureResearchProjectDelivery(configId: string) {
  const [config] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (!config) throw new Error("Tenant configuration not found.");
  const research = JSON.parse(config.aiResearchData || "{}");
  const plans: ResearchProjectDeliveryPlan[] = research.deliveryPlans || [];
  const counts = { researchProjectsAdded: 0, projectOkrsAdded: 0, projectKpisAdded: 0 };
  if (!plans.length) return counts;
  const divisionRows = await db.select().from(divisions).where(eq(divisions.configId, configId));
  const streamRows = await db.select().from(valueStreams).where(eq(valueStreams.configId, configId));
  const existing = await db.select().from(projects).where(eq(projects.configId, configId));
  for (const plan of plans) {
    const divisionId = `${configId}-${plan.divisionId}`;
    if (!divisionRows.some((row) => row.id === divisionId)) throw new Error(`Project plan refers to a missing tenant division: ${plan.divisionId}`);
    const projectId = `${configId}-${plan.id}`;
    const reference = existing.find((row) => row.divisionId === divisionId);
    const stream = streamRows.find((row) => row.id === `${configId}-vs-${plan.divisionId}`)
      || streamRows.find((row) => row.portfolioId === reference?.portfolioId);
    const portfolioId = reference?.portfolioId || stream?.portfolioId;
    const valueStreamId = stream?.id || reference?.valueStreamId;
    let project = existing.find((row) => row.id === projectId);
    const syntheticPlan = plan.demoProgress !== undefined;
    const progress = Math.max(0, Math.min(100, Math.round(plan.demoProgress ?? 0)));
    const ownerRole = plan.ownerRole || "Delivery Lead";
    const source = `Scenario design context: ${plan.sourceUrl}`;
    const budgetTotal = plan.demoBudgetUsdMillions ?? null;
    const budgetSpent = budgetTotal === null ? null : (Number(budgetTotal) * progress / 100).toFixed(2);
    await db.transaction(async (tx) => {
      const epicId = project?.epicId || `${projectId}-delivery-epic`;
      await tx.insert(epics).values({
        id: epicId, configId, name: plan.name, description: plan.description,
        portfolioId, valueStreamId,
        status: syntheticPlan ? (progress >= 100 ? "done" : "in-progress") : "backlog",
        type: "enabler", owner: ownerRole,
        hypothesis: plan.objective, expectedOutcome: plan.measures.map((row) => row.name).join("; "),
        acceptanceCriteria: JSON.stringify(["Scenario inputs and source context are recorded", "AI outputs are evaluated against agreed test cases", "Human review is available for consequential actions"]),
      }).onConflictDoNothing();
      if (!project) {
        const now = new Date();
        const start = new Date(now);
        const end = new Date(now);
        if (syntheticPlan) start.setUTCDate(start.getUTCDate() - 75);
        end.setUTCMonth(end.getUTCMonth() + 12);
        const deliverablesTotal = plan.workPackages.length * 3;
        const deliverablesDone = Math.round(deliverablesTotal * progress / 100);
        const [inserted] = await tx.insert(projects).values({
          id: projectId, configId, name: plan.name, divisionId, businessUnitId: divisionId,
          portfolioId, valueStreamId,
          artId: reference?.artId, teamId: reference?.teamId, artName: reference?.artName,
          description: plan.description,
          status: syntheticPlan ? (progress >= 100 ? "completed" : "active") : "planning",
          safeStage: syntheticPlan ? "implementing" : "funnel",
          priority: "high", startDate: start, endDate: end,
          budgetTotal, budgetSpent, budgetUnit: "USD millions",
          epicId, epicName: plan.name, epicProgress: String(progress),
          okrObjective: plan.objective, okrKeyResult: plan.measures.map((row) => `${row.name}: ${syntheticPlan ? "scenario target" : "proposed target"} ${row.target}${row.unit}`).join("; "),
          okrProgress: progress, aiInsight: source,
          aiRecommendation: plan.nextAction || "Run the next scoped work package and record the result in the project workspace.",
          scopeDelivered: deliverablesDone, scopeTotal: deliverablesTotal, scopeUnit: "stories",
          deliverablesDone, deliverablesTotal,
        }).onConflictDoNothing().returning();
        project = inserted;
        if (inserted) counts.researchProjectsAdded++;
      } else if (!project.epicId || !project.okrObjective) {
        await tx.update(projects).set({
          epicId: project.epicId || epicId, epicName: project.epicName || plan.name,
          okrObjective: project.okrObjective || plan.objective,
        }).where(and(eq(projects.id, projectId), eq(projects.configId, configId)));
      }
      const [hasFeature] = await tx.select({ id: features.id }).from(features).where(and(eq(features.configId, configId), eq(features.projectId, projectId))).limit(1);
      if (!hasFeature) {
        for (const [i, work] of plan.workPackages.entries()) {
          const featureId = `${projectId}-feat-${i + 1}`;
          const completedFeatures = Math.floor(plan.workPackages.length * progress / 100);
          const featureState = !syntheticPlan ? "backlog"
            : i < completedFeatures ? "done"
              : i === completedFeatures && progress < 100 ? "in-progress" : "backlog";
          await tx.insert(features).values({
            id: featureId, configId, projectId, name: work, description: `${work}. ${source}`,
            status: featureState, storyPoints: "13", completedPoints: featureState === "done" ? "13" : featureState === "in-progress" ? "5" : "0", priority: "high",
            acceptanceCriteria: JSON.stringify(["Baseline and accountable role documented", "Control tested with evidence", "Operating owner accepts the handoff"]),
          }).onConflictDoNothing();
          for (const [j, step] of [
            ["Baseline and agree scope", "Document current operating baseline, affected users, dependencies, source boundaries and accountable owner."],
            ["Implement and enable operating teams", "Deliver the work package, document operating procedures and train impacted roles; collect adoption feedback."],
            ["Validate controls and accept handoff", "Test acceptance criteria, reconcile KPI evidence, close critical issues and obtain accountable operating-owner acceptance."],
          ].entries()) {
            await tx.insert(stories).values({
              id: `${featureId}-story-${j + 1}`, configId, projectId, featureId,
              name: `${step[0]} — ${work}`, description: `${step[1]} Scope: ${work}. ${source}`,
              status: featureState === "done" ? "done"
                : featureState === "in-progress" && j === 0 ? "done"
                  : featureState === "in-progress" && j === 1 ? "in-progress"
                    : "backlog",
              storyPoints: j === 1 ? "5" : "3", assignedTeam: reference?.artName || ownerRole,
              acceptanceCriteria: JSON.stringify(["Evidence and source period recorded", "Named owner reviews result", "No critical unresolved acceptance issue"]),
            }).onConflictDoNothing();
          }
        }
      }
      const okrId = `${projectId}-delivery-okr`;
      const inserted = await tx.insert(okrs).values({
        id: okrId, configId, objective: plan.objective, businessUnitId: projectId,
        owner: ownerRole, status: "active", overallProgress: String(progress),
        dataSource: source, dataSourceUrl: plan.sourceUrl, fiscalYear: String(new Date().getUTCFullYear()),
      }).onConflictDoNothing().returning({ id: okrs.id });
      counts.projectOkrsAdded += inserted.length;
      for (const [i, metric] of plan.measures.entries()) {
        await tx.insert(keyResults).values({
          id: `${okrId}-kr-${i + 1}`, configId, okrId,
          description: `${metric.name}; scenario baseline ${metric.demoBaseline ?? "0"}${metric.unit}, current ${metric.demoCurrent ?? "0"}${metric.unit}, target ${metric.target}${metric.unit}.`,
          metricName: metric.name, targetValue: metric.target, currentValue: metric.demoCurrent ?? "0", baselineValue: metric.demoBaseline ?? "0",
          unit: metric.unit, progress: String(progress), dataSource: source, dataSourceUrl: plan.sourceUrl,
        }).onConflictDoNothing();
        const added = await tx.insert(kpis).values({
          id: `${projectId}-control-kpi-${i + 1}`, configId, projectId, businessUnitId: divisionId,
          name: metric.name, category: "delivery_control",
          description: syntheticPlan ? "Scenario KPI values for the engagement." : "Proposed operating control with source context.",
          currentValue: metric.demoCurrent ?? null, baselineValue: metric.demoBaseline ?? null, targetValue: metric.target, unit: metric.unit,
          improvementDirection: metric.direction, reportingPeriod: syntheticPlan ? "Synthetic scenario cycle" : "Delivery plan",
          dataSource: source, dataSourceUrl: plan.sourceUrl, measurementFrequency: "monthly",
        }).onConflictDoNothing().returning({ id: kpis.id });
        counts.projectKpisAdded += added.length;
      }
    });
  }
  // Repair only missing project→value-stream edges using the project's own
  // tenant-local division. Existing assignments are left untouched.
  for (const projectRow of existing) {
    if (projectRow.valueStreamId || !projectRow.divisionId?.startsWith(`${configId}-`)) continue;
    const divisionKey = projectRow.divisionId.slice(configId.length + 1);
    const stream = streamRows.find((row) => row.id === `${configId}-vs-${divisionKey}`);
    if (!stream) continue;
    await db.transaction(async (tx) => {
      await tx.update(projects).set({ valueStreamId: stream.id })
        .where(and(eq(projects.id, projectRow.id), eq(projects.configId, configId), isNull(projects.valueStreamId)));
      if (projectRow.epicId) {
        await tx.update(epics).set({ valueStreamId: stream.id })
          .where(and(eq(epics.id, projectRow.epicId), eq(epics.configId, configId), isNull(epics.valueStreamId)));
      }
    });
  }
  return counts;
}
