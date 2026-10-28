import { eq, sql } from "drizzle-orm";
import { db } from "./db";
import { vroPortfolioWorkspaces } from "@shared/schema";
import { ALLIANZ_VRO_CONFIG_ID, VroConflictError } from "@shared/vroAgent";
import { applyVroPortfolio, createVroPortfolio, parseVroPortfolio, type VroPortfolioEnvelope, type VroPortfolioState, type VroSkillRun } from "@shared/vroPortfolio";
import type { OpportunityGatekeeperRun } from "@shared/opportunityGatekeeper";

export interface VroPortfolioStore {
  load(configId: string): Promise<VroPortfolioState>;
  command(configId: string, envelope: VroPortfolioEnvelope, actor: string): Promise<VroPortfolioState>;
  recordRun(configId: string, expectedVersion: number, run: VroSkillRun, actor: string): Promise<VroPortfolioState>;
  recordGatekeeperResult(configId: string, expectedVersion: number, record: OpportunityGatekeeperRun, actor: string): Promise<VroPortfolioState>;
}
export async function ensureVroPortfolioSchema() {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS vro_portfolio_workspaces (
    config_id text PRIMARY KEY REFERENCES white_label_configs(id) ON DELETE CASCADE,
    state jsonb NOT NULL, updated_at timestamp NOT NULL DEFAULT now()
  )`);
}
export function createVroPortfolioStore(database: typeof db = db): VroPortfolioStore {
  const scope = (id: string) => { if (id !== ALLIANZ_VRO_CONFIG_ID) throw new Error("Allianz workspace required."); };
  async function change(configId: string, update: (state: VroPortfolioState) => VroPortfolioState) {
    scope(configId);
    return database.transaction(async tx => {
      await tx.insert(vroPortfolioWorkspaces).values({ configId, state: createVroPortfolio() }).onConflictDoNothing();
      const [row] = await tx.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId)).for("update");
      const next = update(parseVroPortfolio(row.state, configId));
      await tx.update(vroPortfolioWorkspaces).set({ state: next, updatedAt: new Date() }).where(eq(vroPortfolioWorkspaces.configId, configId));
      return next;
    });
  }
  return {
    async load(configId) {
      scope(configId);
      const [row] = await database.select().from(vroPortfolioWorkspaces).where(eq(vroPortfolioWorkspaces.configId, configId));
      return row ? parseVroPortfolio(row.state, configId) : createVroPortfolio();
    },
    command: (id, envelope, actor) => change(id, state => applyVroPortfolio(state, envelope, actor)),
    recordRun: (id, expectedVersion, run, actor) => change(id, state => appendVroSkillRun(state, expectedVersion, run, actor)),
    recordGatekeeperResult: (id, expectedVersion, record, actor) =>
      change(id, state => appendOpportunityGatekeeperRun(state, expectedVersion, record, actor)),
  };
}

/**
 * Append one advisory gatekeeper result. Idempotent by record id (a replay
 * returns the state unchanged). Optimistic version lock prevents writing over
 * newer edits. This records advisory output only — it never approves, rejects,
 * advances, or writes any lifecycle/funding/source field.
 */
export function appendOpportunityGatekeeperRun(
  raw: VroPortfolioState,
  expectedVersion: number,
  record: OpportunityGatekeeperRun,
  actor: string,
): VroPortfolioState {
  const state = structuredClone(raw);
  if (state.opportunityGatekeeperRuns.some(r => r.id === record.id)) return state;
  if (state.version !== expectedVersion)
    throw new VroConflictError("The workspace changed while the gatekeeper result was being saved. Refresh and retry; no result was written over newer edits.");
  state.opportunityGatekeeperRuns.unshift(record);
  state.version++;
  state.events.unshift({ id: record.id, command: record.id, type: "opportunity_gatekeeper_run", actor, at: record.at, summary: `Opportunity gatekeeper: ${record.status}` });
  return state;
}
export function appendVroSkillRun(raw: VroPortfolioState, expectedVersion: number, run: VroSkillRun, actor: string) {
  const state = structuredClone(raw);
  if (state.skillRuns.some(r => r.id === run.id)) return state;
  if (state.version !== expectedVersion) throw new VroConflictError("The workspace changed while the skill ran. Refresh and revalidate; no result was written over newer edits.");
  if (!state.skills.some(s => s.id === run.skillVersionId) || !state.benefits.some(b => b.id === run.benefitId))
    throw new VroConflictError("This skill or benefit is no longer in the workspace.");
  if (run.snapshot && (run.snapshot.configId !== state.configId || run.snapshot.actorId !== actor ||
      run.snapshot.skillVersionId !== run.skillVersionId || run.snapshot.sourceRevision.portfolioVersion !== state.version ||
      run.snapshot.sourceRevision.benefitVersion !== state.benefits.find(b => b.id === run.benefitId)!.version ||
      run.snapshot.inputFingerprint !== run.input.fingerprint ||
      JSON.stringify(run.snapshot.input) !== JSON.stringify(run.input)))
    throw new VroConflictError("The execution snapshot does not match this tenant, actor, or source revision.");
  state.skillRuns.unshift(run); state.version++;
  state.events.unshift({ id: run.id, command: run.id, type: "skill_run", actor, at: run.at, summary: `${run.runtime}: ${run.status}` });
  return state;
}
export const databaseVroPortfolioStore = createVroPortfolioStore();
