import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db, pool } from "../../server/db";
import { whiteLabelConfigs } from "../../shared/schema";
import { ensureResearchProjectDelivery, type ResearchProjectDeliveryPlan } from "../../server/researchProjectDelivery";

const configId = process.argv[2];
if (!configId) throw new Error("Pass the explicitly verified NextEra tenant configuration id.");
try {
  const [config] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (!config) throw new Error("Configuration not found.");
  const research = JSON.parse(config.aiResearchData || "{}");
  if (!/nextera/i.test(`${config.companyName} ${research.companyName}`)) throw new Error("Refusing to apply NextEra evidence to another company.");
  const plans: ResearchProjectDeliveryPlan[] = JSON.parse(readFileSync("research/nextera-energy-onboarding/regular-project-plans.json", "utf8"));
  research.deliveryPlans = plans;
  research.projects ||= [];
  for (const plan of plans) {
    if (!research.projects.some((row: { id: string }) => row.id === plan.id)) research.projects.push({
      id: plan.id, name: plan.name, description: `${plan.description} Proposed public-source planning scaffold; not company-reported execution.`,
      divisionId: plan.divisionId, status: "planning", priority: "high", type: "modeled_demo",
      source: plan.sourceUrl, dependsOn: [],
      features: plan.workPackages.map((name) => ({ name, description: name, storyPoints: "13", stories: [
        { name: `Baseline scope — ${name}`, description: "Confirm source boundary, operating baseline and owner.", storyPoints: "3", acceptanceCriteria: ["Owner and source recorded"] },
        { name: `Implement and enable — ${name}`, description: "Deliver operating control and train affected roles.", storyPoints: "5", acceptanceCriteria: ["Control tested with evidence"] },
        { name: `Accept handoff — ${name}`, description: "Resolve critical exceptions and obtain operating acceptance.", storyPoints: "3", acceptanceCriteria: ["Operating owner accepts evidence"] },
      ] })),
    });
  }
  await db.update(whiteLabelConfigs).set({ aiResearchData: JSON.stringify(research), updatedAt: new Date() }).where(eq(whiteLabelConfigs.id, configId));
  console.log(JSON.stringify(await ensureResearchProjectDelivery(configId)));
} finally {
  await pool.end();
}
