import { and, eq } from "drizzle-orm";
import { projects, projectFinancials, whiteLabelConfigs } from "@shared/schema";
import { getPacificLifeReturnModel, PACIFIC_RETURN_CONFIG_ID } from "@shared/pacificLifeProjectReturns";
import { db } from "./db";

/** Tenant-gated and replayable. Does not rewrite budgets or other companies. */
export async function reconcilePacificLifeProjectReturns(configId: string) {
  if (configId !== PACIFIC_RETURN_CONFIG_ID) return { projectReturnsUpdated: 0 };
  return db.transaction(async tx => {
    const [config] = await tx.select({ id: whiteLabelConfigs.id })
      .from(whiteLabelConfigs)
      .where(and(eq(whiteLabelConfigs.id, configId), eq(whiteLabelConfigs.companyName, "Pacific Life")))
      .for("update").limit(1);
    if (!config) throw new Error("Pacific Life return model tenant verification failed");
    const rows = await tx.select().from(projects).where(eq(projects.configId, configId));
    let projectReturnsUpdated = 0;
    for (const project of rows) {
      const model = getPacificLifeReturnModel(project);
      if (!model) continue;
      const expectedRoi = `${model.roiPercent}%`;
      if (project.expectedRoi !== expectedRoi || project.roiValue !== String(model.roiPercent)) {
        await tx.update(projects).set({ expectedRoi, roiValue: String(model.roiPercent) })
          .where(and(eq(projects.id, project.id), eq(projects.configId, configId)));
        projectReturnsUpdated++;
      }
      const [financial] = await tx.select().from(projectFinancials)
        .where(eq(projectFinancials.projectId, project.id)).limit(1);
      if (financial && financial.configId !== configId)
        throw new Error(`Financial record ownership mismatch for ${project.id}`);
      const values = {
        irr: model.irrPercent === null ? null : `${model.irrPercent}%`,
        npv: String(model.npvMillions),
        paybackMonths: model.paybackMonths === null ? null : String(model.paybackMonths),
      };
      if (financial) {
        if (financial.irr !== values.irr || financial.npv !== values.npv || financial.paybackMonths !== values.paybackMonths)
          await tx.update(projectFinancials).set(values)
            .where(and(eq(projectFinancials.id, financial.id), eq(projectFinancials.configId, configId)));
      } else {
        await tx.insert(projectFinancials).values({ projectId: project.id, configId, ...values });
      }
    }
    return { projectReturnsUpdated };
  });
}