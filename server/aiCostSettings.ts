import { db } from "./db";
import { aiCostSettings, type AiCostSettings, type UpdateAiCostSettings } from "@shared/schema";
import { eq } from "drizzle-orm";

const DEFAULTS: AiCostSettings = {
  id: "singleton",
  dqAgentAutoRun: false,
  deepResearchCacheTtlHours: 168,
  externalForcesCacheTtlHours: 168,
  companySearchCacheTtlHours: 168,
  researchJobMaxAttempts: 1,
  deepResearchMaxOutputTokens: 4096,
  updatedAt: new Date(),
};

let cache: { value: AiCostSettings; ts: number } | null = null;
const CACHE_MS = 30_000;

export function invalidateAiCostSettingsCache() {
  cache = null;
}

export async function getAiCostSettings(): Promise<AiCostSettings> {
  if (cache && Date.now() - cache.ts < CACHE_MS) return cache.value;
  try {
    const rows = await db.select().from(aiCostSettings).where(eq(aiCostSettings.id, "singleton"));
    let row = rows[0];
    if (!row) {
      const inserted = await db.insert(aiCostSettings).values({ id: "singleton" }).onConflictDoNothing().returning();
      row = inserted[0] ?? (await db.select().from(aiCostSettings).where(eq(aiCostSettings.id, "singleton")))[0];
    }
    const value = row ?? DEFAULTS;
    cache = { value, ts: Date.now() };
    return value;
  } catch {
    return DEFAULTS;
  }
}

export async function updateAiCostSettings(patch: UpdateAiCostSettings): Promise<AiCostSettings> {
  await getAiCostSettings();
  const [row] = await db.update(aiCostSettings)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(aiCostSettings.id, "singleton"))
    .returning();
  invalidateAiCostSettingsCache();
  return row ?? DEFAULTS;
}
