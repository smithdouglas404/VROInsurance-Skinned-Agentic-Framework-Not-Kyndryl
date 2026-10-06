import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { projects, projectFinancials, resources, milestones, teams } from "@shared/schema";
import { ALLIANZ_DEMO_ID } from "@shared/allianzDemoResults";
import { allianzScenario } from "./allianzFinancialModels";
import { scenarioIrr } from "@shared/allianzBusinessCase";

/** Use the same existing scenario inputs as Project Detail and Business Cases.
 * Complete blanks, never replace a saved financial value, budget or owner name.
 */
export async function fillAllianzMissingOperatingData(configId: string) {
  if (configId !== ALLIANZ_DEMO_ID) return {};
  return db.transaction(async tx => {
    const rows = await tx.select().from(projects).where(eq(projects.configId, configId));
    const financialRows = await tx.select().from(projectFinancials).where(eq(projectFinancials.configId, configId));
    const resourceRows = await tx.select().from(resources).where(eq(resources.configId, configId));
    const milestoneRows = await tx.select().from(milestones).where(eq(milestones.configId, configId));
    const teamRows = await tx.select().from(teams).where(eq(teams.configId, configId));
    let budgetsFilled = 0, financialFieldsFilled = 0, resourcesCompleted = 0, milestonesCompleted = 0;
    const blank = (value: unknown) => value == null || String(value).trim() === "";
    for (const project of rows) {
      const scenario = allianzScenario(project, configId);
      if (!scenario) continue;
      const budget = scenario.investmentEuros / 1e6;
      if (blank(project.budgetTotal)) {
        await tx.update(projects).set({ budgetTotal: String(budget), budgetUnit: "€M" })
          .where(and(eq(projects.id, project.id), eq(projects.configId, configId)));
        budgetsFilled++;
      }
      const irr = scenarioIrr(scenario);
      const modeled = {
        capitalex: String(budget * .7), opex: String(budget * .2), contingency: String(budget * .1),
        npv: String(scenario.npvEuros / 1e6),
        irr: irr == null ? "No cashflow return" : `${irr.toFixed(1)}%`,
        paybackMonths: scenario.paybackMonths == null ? "Beyond 60 months" : String(scenario.paybackMonths),
      };
      const financial = financialRows.find(row => row.projectId === project.id);
      if (!financial) {
        await tx.insert(projectFinancials).values({ ...modeled, projectId: project.id, configId }).onConflictDoNothing();
        financialFieldsFilled += Object.keys(modeled).length;
      } else {
        const patch = Object.fromEntries(Object.entries(modeled).filter(([key]) => blank(financial[key as keyof typeof financial])));
        if (Object.keys(patch).length) {
          await tx.update(projectFinancials).set(patch)
            .where(and(eq(projectFinancials.id, financial.id), eq(projectFinancials.configId, configId)));
          financialFieldsFilled += Object.keys(patch).length;
        }
      }
      const teamName = teamRows.find(team => team.id === project.teamId)?.name;
      for (const [index, resource] of resourceRows.filter(row => row.projectId === project.id).entries()) {
        const patch = {
          ...(blank(resource.team) && teamName ? { team: teamName } : {}),
          ...(blank(resource.allocation) ? { allocation: `${[50, 40, 35, 30, 25, 20][index % 6]}%` } : {}),
        };
        if (Object.keys(patch).length) {
          await tx.update(resources).set(patch).where(and(eq(resources.id, resource.id), eq(resources.configId, configId)));
          resourcesCompleted++;
        }
      }
      for (const milestone of milestoneRows.filter(row => row.projectId === project.id)) {
        if (blank(milestone.piNumber) && project.currentPi) {
          await tx.update(milestones).set({ piNumber: project.currentPi })
            .where(and(eq(milestones.id, milestone.id), eq(milestones.configId, configId)));
          milestonesCompleted++;
        }
      }
    }
    return { budgetsFilled, financialFieldsFilled, resourcesCompleted, milestonesCompleted };
  });
}
