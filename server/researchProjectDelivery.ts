import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { whiteLabelConfigs, divisions, projects, epics, features, stories, okrs, keyResults, kpis } from "@shared/schema";

export interface ResearchProjectDeliveryPlan {
  id: string; divisionId: string; name: string; description: string; objective: string;
  sourceUrl: string; workPackages: string[];
  measures: Array<{ name: string; unit: string; target: string; direction: "higher" | "lower" }>;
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
  const existing = await db.select().from(projects).where(eq(projects.configId, configId));
  for (const plan of plans) {
    const divisionId = `${configId}-${plan.divisionId}`;
    if (!divisionRows.some((row) => row.id === divisionId)) throw new Error(`Project plan refers to a missing tenant division: ${plan.divisionId}`);
    const projectId = `${configId}-${plan.id}`;
    const reference = existing.find((row) => row.divisionId === divisionId);
    let project = existing.find((row) => row.id === projectId);
    const source = `Proposed delivery controls, not reported/approved NextEra execution or targets. Strategic context: FY2025 annual report. ${plan.sourceUrl}`;
    await db.transaction(async (tx) => {
      const epicId = project?.epicId || `${projectId}-delivery-epic`;
      await tx.insert(epics).values({
        id: epicId, configId, name: plan.name, description: plan.description,
        portfolioId: reference?.portfolioId, valueStreamId: reference?.valueStreamId,
        status: "backlog", type: "enabler", owner: "Owner confirmation required",
        hypothesis: plan.objective, expectedOutcome: plan.measures.map((row) => row.name).join("; "),
        acceptanceCriteria: JSON.stringify(["Source scope and baseline confirmed", "Operating owner accepts evidence", "No reported actuals inferred from planning inputs"]),
      }).onConflictDoNothing();
      if (!project) {
        const now = new Date();
        const end = new Date(now); end.setUTCMonth(end.getUTCMonth() + 12);
        const [inserted] = await tx.insert(projects).values({
          id: projectId, configId, name: plan.name, divisionId, businessUnitId: divisionId,
          portfolioId: reference?.portfolioId, valueStreamId: reference?.valueStreamId,
          artId: reference?.artId, teamId: reference?.teamId, artName: reference?.artName,
          description: `${plan.description} Proposed, editable delivery plan derived from public strategy; internal owner, dates, budget and performance require approval. Not a company-reported project.`,
          status: "planning", priority: "high", startDate: now, endDate: end,
          budgetTotal: null, budgetSpent: null, budgetUnit: "USD millions (modeled planning; not company reported)",
          epicId, epicName: plan.name, epicProgress: "0",
          okrObjective: plan.objective, okrKeyResult: plan.measures.map((row) => `${row.name}: proposed target ${row.target}${row.unit}`).join("; "),
          okrProgress: 0, aiInsight: source, aiRecommendation: "Confirm the accountable owner and operating baseline before activating the proposed controls.",
          scopeDelivered: 0, scopeTotal: plan.workPackages.length * 3, scopeUnit: "stories",
          deliverablesDone: 0, deliverablesTotal: plan.workPackages.length * 3,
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
          await tx.insert(features).values({
            id: featureId, configId, projectId, name: work, description: `${work}. ${source}`,
            status: "backlog", storyPoints: "13", completedPoints: "0", priority: "high",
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
              status: "backlog", storyPoints: j === 1 ? "5" : "3", assignedTeam: reference?.artName || "Owner-assigned delivery team",
              acceptanceCriteria: JSON.stringify(["Evidence and source period recorded", "Named owner reviews result", "No critical unresolved acceptance issue"]),
            }).onConflictDoNothing();
          }
        }
      }
      const okrId = `${projectId}-delivery-okr`;
      const inserted = await tx.insert(okrs).values({
        id: okrId, configId, objective: plan.objective, businessUnitId: projectId,
        owner: "Owner confirmation required", status: "active", overallProgress: "0",
        dataSource: source, dataSourceUrl: plan.sourceUrl, fiscalYear: String(new Date().getUTCFullYear()),
      }).onConflictDoNothing().returning({ id: okrs.id });
      counts.projectOkrsAdded += inserted.length;
      for (const [i, metric] of plan.measures.entries()) {
        await tx.insert(keyResults).values({
          id: `${okrId}-kr-${i + 1}`, configId, okrId,
          description: `${metric.name}; proposed target ${metric.target}${metric.unit}. Initial zero is modeled planning progress, not a measured company actual. Owner baseline and approval required.`,
          metricName: metric.name, targetValue: metric.target, currentValue: "0", baselineValue: "0",
          unit: metric.unit, progress: "0", dataSource: `Modeled initial planning baseline. ${source}`, dataSourceUrl: plan.sourceUrl,
        }).onConflictDoNothing();
        const added = await tx.insert(kpis).values({
          id: `${projectId}-control-kpi-${i + 1}`, configId, projectId, businessUnitId: divisionId,
          name: metric.name, category: "delivery_control", description: "Proposed operating control; not a reported company result. Current measurement and baseline are intentionally unset until evidence is entered.",
          currentValue: null, baselineValue: null, targetValue: metric.target, unit: metric.unit,
          improvementDirection: metric.direction, reportingPeriod: "Delivery plan — owner approval pending",
          dataSource: source, dataSourceUrl: plan.sourceUrl, measurementFrequency: "monthly",
        }).onConflictDoNothing().returning({ id: kpis.id });
        counts.projectKpisAdded += added.length;
      }
    });
  }
  return counts;
}
