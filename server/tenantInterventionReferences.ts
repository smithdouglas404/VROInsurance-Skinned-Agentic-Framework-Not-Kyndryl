import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { interventions, projects } from "@shared/schema";
import { resolveTenantProject } from "@shared/tenantRepairPolicy";

/** Repair explicit project references; never infer ownership from a title,
 * silently cross a tenant, or turn company-wide observations into project facts.
 */
export async function ensureTenantInterventionReferences(configId: string) {
  const rows = await db.select().from(interventions).where(eq(interventions.configId, configId));
  const owned = await db.select().from(projects).where(eq(projects.configId, configId));
  let interventionReferencesRepaired = 0;
  for (const row of rows) {
    const project = resolveTenantProject(configId, row.projectId, row.projectName, owned);
    if (!project) {
      if (row.projectId) throw new Error(`Intervention ${row.id} has no unambiguous tenant-owned project reference.`);
      continue;
    }
    if (row.projectId === project.id && row.projectName === project.name) continue;
    await db.update(interventions).set({ projectId: project.id, projectName: project.name })
      .where(and(eq(interventions.id, row.id), eq(interventions.configId, configId)));
    interventionReferencesRepaired++;
  }
  return { interventionReferencesRepaired };
}
