import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { projects, services, deployGates, whiteLabelConfigs } from "@shared/schema";
import { buildPlanningProjectService } from "./allianzAiopsModel";

/** A tenant opts into a focused catalog (a few project-linked services) instead of one modeled service per project. */
export function isFocusedAiopsCatalog(groundedFacts: unknown): boolean {
  try {
    const facts = typeof groundedFacts === "string" ? JSON.parse(groundedFacts) : groundedFacts;
    return (facts as { aiopsCatalogScope?: unknown } | null)?.aiopsCatalogScope === "focused";
  } catch { return false; }
}

/** Complete model coverage, not measured telemetry. Never overwrite a linked
 * real service, fabricate an incident, or execute a change/deployment action.
 */
export async function ensureTenantAiopsCoverage(configId: string) {
  return db.transaction(async tx => {
    const [config] = await tx.select({ id: whiteLabelConfigs.id, groundedFacts: whiteLabelConfigs.groundedFacts }).from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, configId)).for("update");
    const focused = isFocusedAiopsCatalog(config?.groundedFacts);
    const projectRows = await tx.select().from(projects).where(eq(projects.configId, configId));
    const serviceRows = await tx.select().from(services).where(eq(services.configId, configId));
    const gateRows = await tx.select().from(deployGates).where(eq(deployGates.configId, configId));
    const projectIds = new Set(projectRows.map(row => row.id));
    let modeledServiceCoverageAdded = 0, serviceProjectLinksRepaired = 0;
    for (const service of serviceRows) {
      if (service.projectId && projectIds.has(service.projectId)) continue;
      const targets = [...new Set(gateRows.filter(gate => gate.serviceId === service.id && projectIds.has(gate.projectId)).map(gate => gate.projectId))];
      if (targets.length !== 1) continue; // ambiguous/no evidence: do not guess
      await tx.update(services).set({ projectId: targets[0] })
        .where(and(eq(services.id, service.id), eq(services.configId, configId)));
      service.projectId = targets[0];
      serviceProjectLinksRepaired++;
    }
    let gateProjectLinksRepaired = 0;
    for (const gate of gateRows) {
      if (projectIds.has(gate.projectId)) continue;
      const linked = serviceRows.find(service => service.id === gate.serviceId);
      if (!linked?.projectId || !projectIds.has(linked.projectId)) {
        throw new Error("Deployment gate has no unambiguous tenant-owned project evidence.");
      }
      await tx.update(deployGates).set({ projectId: linked.projectId })
        .where(and(eq(deployGates.id, gate.id), eq(deployGates.configId, configId)));
      gateProjectLinksRepaired++;
    }
    for (const project of projectRows) {
      if (focused) break; // owner-curated catalog: only projects with a real service are monitored
      if (serviceRows.some(service => service.projectId === project.id)) continue;
      const model = buildPlanningProjectService(configId, project);
      const inserted = await tx.insert(services).values(model).onConflictDoNothing().returning();
      if (!inserted.length) {
        const collision = await tx.select().from(services).where(and(eq(services.id, model.id), eq(services.configId, configId)));
        if (!collision.length || collision[0].projectId !== project.id) throw new Error("Unsafe modeled service ID collision.");
      }
      modeledServiceCoverageAdded += inserted.length;
    }
    return { modeledServiceCoverageAdded, serviceProjectLinksRepaired, gateProjectLinksRepaired };
  });
}
