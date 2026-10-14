import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, pool } from "../server/db";
import { whiteLabelConfigs } from "@shared/schema";
import { overlayTenantData } from "../server/tenantOverlay";

const configId = process.argv[2];
if (!configId) throw new Error("Pass the exact Nextera tenant configuration ID.");

const plansPath = path.resolve("research/nextera-energy-onboarding/regular-project-plans.json");
const additions = JSON.parse(await readFile(plansPath, "utf8")) as Array<Record<string, unknown>>;
const newPlans = additions.filter((plan) => typeof plan.id === "string" && String(plan.id).includes("-ai-"));
assert.equal(newPlans.length, 13, "Expected 13 new AI engagement plans.");
assert.equal(newPlans.filter((plan) => plan.divisionId === "fpl").length, 6);
assert.equal(newPlans.filter((plan) => plan.divisionId === "neer").length, 7);

try {
  await db.transaction(async (tx) => {
    const [config] = await tx.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
    if (!config) throw new Error("Tenant configuration not found.");
    const configResearch = JSON.parse(config.aiResearchData || "{}") as Record<string, unknown>;
    const company = `${config.companyName || ""} ${config.ticker || ""}`.toLowerCase();
    if (!company.includes("nextera") && !company.includes("nee")) {
      throw new Error("The supplied configuration is not the Nextera tenant.");
    }
    const current = Array.isArray(configResearch.deliveryPlans) ? configResearch.deliveryPlans as Array<Record<string, unknown>> : [];
    const currentIds = new Set(current.map((plan) => plan.id));
    const appended = newPlans.filter((plan) => !currentIds.has(plan.id));
    const conflicting = newPlans.filter((plan) => currentIds.has(plan.id)
      && JSON.stringify(current.find((row) => row.id === plan.id)) !== JSON.stringify(plan));
    assert.equal(conflicting.length, 0, "A plan ID already exists with different content; refusing to overwrite it.");
    const mergedResearch = { ...configResearch, deliveryPlans: [...current, ...appended] };
    await tx.update(whiteLabelConfigs).set({ aiResearchData: JSON.stringify(mergedResearch) })
      .where(eq(whiteLabelConfigs.id, configId));
    console.log(`Added ${appended.length} plans to Nextera's saved research profile; existing source data was preserved.`);
  });

  const result = await overlayTenantData(configId);
  console.log(JSON.stringify({ overlay: result }, null, 2));
} finally {
  await pool.end();
}
