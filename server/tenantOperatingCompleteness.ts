import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { projects, resources, milestones, teams } from "@shared/schema";
import { fillMissingFields } from "@shared/tenantRepairPolicy";

/** Delivery operating links are tenant rules, not company-specific assumptions.
 * Allocation defaults are planning capacity, never actual spend or realization.
 */
export async function ensureTenantOperatingCompleteness(configId: string) {
  return db.transaction(async tx => {
    const projectRows = await tx.select().from(projects).where(eq(projects.configId, configId));
    const resourceRows = await tx.select().from(resources).where(eq(resources.configId, configId));
    const milestoneRows = await tx.select().from(milestones).where(eq(milestones.configId, configId));
    const teamRows = await tx.select().from(teams).where(eq(teams.configId, configId));
    let operatingResourcesCompleted = 0, operatingMilestonesCompleted = 0;
    for (const project of projectRows) {
      const team = teamRows.find(row => row.id === project.teamId);
      for (const [index, resource] of resourceRows.filter(row => row.projectId === project.id).entries()) {
        const patch = fillMissingFields(resource, {
          team: team?.name,
          allocation: `${[50, 40, 35, 30, 25, 20][index % 6]}%`,
        });
        if (Object.keys(patch).length) {
          await tx.update(resources).set(patch).where(and(eq(resources.id, resource.id), eq(resources.configId, configId)));
          operatingResourcesCompleted++;
        }
      }
      for (const milestone of milestoneRows.filter(row => row.projectId === project.id)) {
        const patch = fillMissingFields(milestone, { piNumber: project.currentPi ?? undefined });
        if (Object.keys(patch).length) {
          await tx.update(milestones).set(patch).where(and(eq(milestones.id, milestone.id), eq(milestones.configId, configId)));
          operatingMilestonesCompleted++;
        }
      }
    }
    return { operatingResourcesCompleted, operatingMilestonesCompleted };
  });
}
