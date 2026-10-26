import type { Express } from "express";
import { sql } from "drizzle-orm";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { buildUnifiedWorkbenchData, type WorkbenchSkillRow, type WorkbenchSourceRecords } from "@shared/unifiedWorkbench";
import { getExplicitRequestConfigId, storage } from "./storage";
import { db } from "./db";

type Rows = Array<Record<string, unknown>>;

async function loadLifecycles(configId: string): Promise<WorkbenchSourceRecords["lifecycles"]> {
  const result = await db.execute(sql`SELECT business_case_id,
      state->>'stage' AS stage,
      state->>'projectId' AS project_id,
      COALESCE(jsonb_array_length(CASE WHEN jsonb_typeof(state->'decisions')='array' THEN state->'decisions' END), 0) AS decision_count
    FROM business_case_lifecycles WHERE config_id=${configId}`);
  return (result.rows as Rows).map((row) => ({
    businessCaseId: String(row.business_case_id),
    stage: String(row.stage ?? "draft"),
    projectId: row.project_id ? String(row.project_id) : null,
    decisionCount: Number(row.decision_count ?? 0),
  }));
}

/** Active skill versions only, as selected in the tenant's Value Operations workspace. */
async function loadActiveSkills(configId: string): Promise<WorkbenchSkillRow[]> {
  const result = await db.execute(sql`SELECT state FROM value_operations_workspaces WHERE config_id=${configId}`);
  const state = (result.rows[0] as { state?: unknown } | undefined)?.state as
    | { skills?: Array<Record<string, unknown>>; activeSkills?: Record<string, string> }
    | undefined;
  if (!state?.skills || !state.activeSkills) return [];
  const activeIds = new Set(Object.values(state.activeSkills));
  return state.skills
    .filter((skill) => activeIds.has(String(skill.id)))
    .map((skill) => ({
      skillId: String(skill.skillId),
      name: String(skill.name),
      description: String(skill.description ?? ""),
      version: Number(skill.version ?? 1),
      triggers: Array.isArray(skill.triggers) ? skill.triggers.map(String) : [],
    }));
}

export function registerUnifiedWorkbenchRoutes(app: Express) {
  app.get("/api/unified-workbench", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== ALLIANZ_VRO_CONFIG_ID) {
        res.status(404).json({ error: "The Unified Workbench is available in the Allianz workspace." });
        return;
      }
      const [projects, cases, divisions, streams, kpis, lifecycles, activeSkills] = await Promise.all([
        storage.getProjects(configId),
        storage.getBusinessCases(configId),
        storage.getDivisions(configId),
        storage.getValueStreams(undefined, configId),
        storage.getKpis(undefined, undefined, configId),
        loadLifecycles(configId),
        loadActiveSkills(configId),
      ]);
      res.json(buildUnifiedWorkbenchData({
        projects, cases, lifecycles, activeSkills,
        divisions: divisions.filter((d) => d.configId === configId),
        streams: streams.filter((s) => s.configId === configId),
        kpis: kpis.filter((k) => k.configId === configId),
      }));
    } catch (error) {
      const invalidScope = error instanceof Error && /valid x-config-id/i.test(error.message);
      if (!invalidScope) console.error("[Unified Workbench] load failed:", error instanceof Error ? error.message : error);
      res.status(invalidScope ? 400 : 500).json({ error: invalidScope ? "A valid tenant scope is required." : "The Unified Workbench data could not be loaded." });
    }
  });
}
