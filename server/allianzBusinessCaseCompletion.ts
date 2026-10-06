import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { businessCases, divisions, projects, whiteLabelConfigs } from "@shared/schema";
import { ALLIANZ_DEMO_ID, ALLIANZ_RESULT_SOURCE } from "@shared/allianzDemoResults";
import { buildAllianzBusinessCaseDetails, resolveBusinessCaseProject } from "@shared/allianzBusinessCase";
import { allianzScenario } from "./allianzFinancialModels";
import { riskFromProjectHealth } from "./whiteLabelEnrichment";

/** Complete missing demo details only, with the same economics as Project Detail. */
export async function reconcileAllianzBusinessCases(configId = ALLIANZ_DEMO_ID) {
  if (configId !== ALLIANZ_DEMO_ID) throw new Error("Business-case completion is restricted to Allianz.");
  return db.transaction(async tx => {
    const [config] = await tx.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId)).for("update");
    if (!config) return { businessCasesCompleted: 0 };
    if (!/^allianz(?: se)?$/i.test(config.companyName.trim())) throw new Error("Allianz identity mismatch.");
    const facts = JSON.parse(config.groundedFacts || "{}");
    if (facts.allianzBusinessCaseDetailsApplied) return { businessCasesCompleted: 0 };
    const cases = await tx.select().from(businessCases).where(eq(businessCases.configId, configId));
    const projectRows = await tx.select().from(projects).where(eq(projects.configId, configId));
    const divisionRows = await tx.select().from(divisions).where(eq(divisions.configId, configId));
    let businessCasesCompleted = 0;
    for (const businessCase of cases) {
      const project = resolveBusinessCaseProject(projectRows, businessCase.linkedProjects?.[0]);
      if (!project) throw new Error(`Business case has no tenant-scoped anchor project: ${businessCase.id}`);
      const scenario = allianzScenario(project, configId);
      if (!scenario) throw new Error(`No financial outlook exists for business case: ${businessCase.id}`);
      const divisionName = businessCase.divisionName || divisionRows.find(division => division.id === project.divisionId)?.name || "Group transformation";
      const details = buildAllianzBusinessCaseDetails(project, scenario, divisionName, riskFromProjectHealth(project));
      const patch: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(details)) {
        const existing = (businessCase as unknown as Record<string, unknown>)[key];
        const invalidCriteria = key === "goNoGoCriteria" && Array.isArray(existing) &&
          existing.some(criterion => !criterion?.criterion || typeof criterion.score !== "number");
        if (existing == null || existing === "" || (Array.isArray(existing) && !existing.length) || invalidCriteria) patch[key] = value;
      }
      if (patch.goNoGoCriteria) patch.goNoGoScore = details.goNoGoScore;
      if (businessCase.status === "in-review") patch.status = "review";
      if (/^(funnel|analyzing|portfolio-backlog|implementing|done)$/i.test(businessCase.governanceStage || "")) {
        patch.governanceStage = details.governanceStage;
      }
      // Keep already-authored details intact; mark completed synthetic content
      // internally instead of adding repeated UI caveats.
      if (Object.keys(patch).length) {
        patch.source = `${businessCase.source || ALLIANZ_RESULT_SOURCE}\nOperating detail: synthetic demo financial and delivery dataset.`;
        await tx.update(businessCases).set(patch).where(and(eq(businessCases.id, businessCase.id), eq(businessCases.configId, configId)));
        businessCasesCompleted++;
      }
    }
    facts.allianzBusinessCaseDetailsApplied = true;
    await tx.update(whiteLabelConfigs).set({ groundedFacts: JSON.stringify(facts) }).where(eq(whiteLabelConfigs.id, configId));
    return { businessCasesCompleted };
  });
}
