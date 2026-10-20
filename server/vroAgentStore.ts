import { eq, sql } from "drizzle-orm";
import { db } from "./db";
import { vroAgentWorkspaces, vroPortfolioWorkspaces, whiteLabelConfigs } from "@shared/schema";
import {
  ALLIANZ_VRO_CONFIG_ID, applyVroCommand, createVroWorkspace, parseVroWorkspace,
  type VroCommand, type VroWorkspace,
} from "@shared/vroAgent";

export interface VroAgentStore {
  load(configId: string): Promise<VroWorkspace>;
  mutate(configId: string, command: VroCommand, actor: string): Promise<VroWorkspace>;
}
export async function ensureVroAgentSchema() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS vro_agent_workspaces (
      config_id text PRIMARY KEY REFERENCES white_label_configs(id) ON DELETE CASCADE,
      state jsonb NOT NULL,
      updated_at timestamp NOT NULL DEFAULT now()
    )
  `);
}
export async function isAllianzVroCompany(configId: string): Promise<boolean> {
  if (configId !== ALLIANZ_VRO_CONFIG_ID) return false;
  const [company] = await db.select({ name: whiteLabelConfigs.companyName })
    .from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId)).limit(1);
  return company?.name.trim().toLowerCase() === "allianz";
}
function assertScope(configId: string) {
  if (configId !== ALLIANZ_VRO_CONFIG_ID) throw new Error("VRO Agent is available for Allianz.");
}
export function createDatabaseVroAgentStore(database: typeof db = db): VroAgentStore {
  return {
  async load(configId) {
    assertScope(configId);
    const [saved] = await database.select().from(vroAgentWorkspaces)
      .where(eq(vroAgentWorkspaces.configId, configId)).limit(1);
    return saved ? parseVroWorkspace(saved.state, configId) : createVroWorkspace(configId);
  },
  async mutate(configId, command, actor) {
    assertScope(configId);
    return database.transaction(async tx => {
      await tx.insert(vroAgentWorkspaces).values({
        configId, state: createVroWorkspace(configId),
      }).onConflictDoNothing();
      const [row] = await tx.select().from(vroAgentWorkspaces)
        .where(eq(vroAgentWorkspaces.configId, configId)).for("update");
      let rule: { id: string; threshold: number } | undefined;
      if (command.type === "create_run" && command.profile === "property") {
        const [portfolio] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId)).limit(1);
        rule = portfolio?.state.skills.find(s => s.skill === "policy-review" && s.active);
      }
      const state = applyVroCommand(parseVroWorkspace(row.state, configId), command, actor, undefined, rule);
      await tx.update(vroAgentWorkspaces).set({ state, updatedAt: new Date() })
        .where(eq(vroAgentWorkspaces.configId, configId));
      return state;
    });
  },
  };
}
export const databaseVroAgentStore = createDatabaseVroAgentStore();
