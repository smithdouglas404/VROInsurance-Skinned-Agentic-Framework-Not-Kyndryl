import type { Express, Request, Response } from "express";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { approvedVroProjectIdFromLifecycle, isAsanaGid } from "@shared/asanaVroMapping";
import { businessCaseLifecycles } from "@shared/schema";
import { accessPolicy, authenticatedUserId } from "./roleMiddleware";
import { asanaReadClient, ALLIANZ_ASANA_PROJECT_GID, AsanaReadError } from "./asanaManagedClient";
import { db } from "./db";
import { getExplicitRequestConfigId, storage } from "./storage";
import { getVroDemoPersonaState } from "./vroDemoPersonas";
import { isAllianzVroCompany } from "./vroAgentStore";

let schemaReady: Promise<void> | null = null;
function ensureMappingSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS allianz_asana_task_mappings (
          config_id text NOT NULL REFERENCES white_label_configs(id) ON DELETE CASCADE,
          asana_project_gid text NOT NULL,
          asana_task_gid text NOT NULL,
          project_id varchar NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          mapped_by text NOT NULL,
          mapped_at timestamp NOT NULL DEFAULT now(),
          PRIMARY KEY (config_id, asana_project_gid, asana_task_gid)
        )
      `);
      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS allianz_asana_task_mappings_project_idx
        ON allianz_asana_task_mappings (config_id, project_id)
      `);
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

class AsanaRouteError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function identity(req: Request, requireWrite = false) {
  const configId = await getExplicitRequestConfigId(req);
  if (configId !== ALLIANZ_VRO_CONFIG_ID || !await isAllianzVroCompany(configId)) {
    throw new AsanaRouteError("Asana delivery tasks are available only in the Allianz workspace.", 403);
  }

  const capabilities = await accessPolicy.capabilities(req);
  if (capabilities.configId !== configId) {
    throw new AsanaRouteError("Sign in to the selected Allianz workspace before viewing delivery tasks.", 401);
  }
  const demo = await getVroDemoPersonaState(req, configId);
  const role = demo.active?.role || capabilities.role;
  const actorId = demo.active?.actorId || authenticatedUserId(req);
  if (!role || (!actorId && !demo.active)) {
    throw new AsanaRouteError("Sign in as an Allianz workspace member to continue.", 401);
  }
  if (requireWrite && role !== "admin" && role !== "editor") {
    throw new AsanaRouteError("An Allianz administrator or editor must manage task-to-project mappings.", 403);
  }
  return { configId, actorId: actorId || "demo-persona" };
}

async function approvedProjects(configId: string) {
  const lifecycleRows = await db.select({
    businessCaseId: businessCaseLifecycles.businessCaseId,
    state: businessCaseLifecycles.state,
  }).from(businessCaseLifecycles).where(eq(businessCaseLifecycles.configId, configId));
  const eligibleIds = new Set<string>();
  for (const row of lifecycleRows) {
    const projectId = approvedVroProjectIdFromLifecycle(row.state, row.businessCaseId, configId);
    if (projectId) eligibleIds.add(projectId);
  }

  const tenantProjects = await storage.getProjects(configId);
  return tenantProjects.filter((project) => eligibleIds.has(project.id)).map((project) => ({
    id: project.id,
    name: project.name,
    divisionId: project.divisionId || null,
    valueStreamId: project.valueStreamId || null,
  }));
}

async function mappedProjectIds(configId: string): Promise<Map<string, string>> {
  const result = await db.execute(sql`
    SELECT asana_task_gid, project_id
    FROM allianz_asana_task_mappings
    WHERE config_id = ${configId} AND asana_project_gid = ${ALLIANZ_ASANA_PROJECT_GID}
  `);
  const rows = (result as unknown as { rows?: Array<{ asana_task_gid: string; project_id: string }> }).rows || [];
  return new Map(rows.map((row) => [row.asana_task_gid, row.project_id]));
}

async function loadDeliveryData(configId: string) {
  await ensureMappingSchema();
  const [asana, projects, savedMappings] = await Promise.all([
    asanaReadClient.getPrivateProjectAndTasks(ALLIANZ_ASANA_PROJECT_GID),
    approvedProjects(configId),
    mappedProjectIds(configId),
  ]);
  const eligibleIds = new Set(projects.map((project) => project.id));
  return {
    project: {
      gid: asana.project.gid,
      name: asana.project.name,
      privacy: asana.project.privacy_setting,
      url: asana.project.permalink_url || null,
    },
    projects,
    tasks: asana.tasks.map((task) => {
      const savedProjectId = savedMappings.get(task.gid) || null;
      const mappedProjectId = savedProjectId && eligibleIds.has(savedProjectId) ? savedProjectId : null;
      return {
        gid: task.gid,
        name: task.name,
        completed: !!task.completed,
        dueOn: task.due_on || null,
        assigneeName: task.assignee?.name || null,
        sectionName: task.memberships?.find((membership) => membership.section?.name)?.section?.name || null,
        url: task.permalink_url || null,
        mappedProjectId,
        mappingNeedsReview: !!savedProjectId && !mappedProjectId,
      };
    }),
    truncated: asana.truncated,
  };
}

function respondError(res: Response, error: unknown) {
  const status = error instanceof AsanaRouteError || error instanceof AsanaReadError ? error.status : 500;
  if (status >= 500) console.error("[Allianz Asana] Request failed:", error instanceof Error ? error.name : "unknown");
  res.status(status).json({
    error: status >= 500 ? "Asana delivery data could not be loaded. Your VRO records have not been changed." :
      error instanceof Error ? error.message : "The request could not be completed.",
  });
}

export function registerAllianzAsanaRoutes(app: Express) {
  const mappingBody = z.object({ projectId: z.string().min(1).max(100).nullable() }).strict();

  app.get("/api/vro/asana/delivery", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const who = await identity(req);
      res.json(await loadDeliveryData(who.configId));
    } catch (error) {
      respondError(res, error);
    }
  });

  app.put("/api/vro/asana/tasks/:taskGid/mapping", async (req, res) => {
    try {
      const who = await identity(req, true);
      const taskGid = req.params.taskGid;
      if (!isAsanaGid(taskGid)) throw new AsanaRouteError("The Asana task ID is invalid.", 400);
      const body = mappingBody.parse(req.body);

      const current = await loadDeliveryData(who.configId);
      if (!current.tasks.some((task) => task.gid === taskGid)) {
        throw new AsanaRouteError("That task is not in the approved private Asana project.", 404);
      }
      if (body.projectId === null) {
        await db.execute(sql`
          DELETE FROM allianz_asana_task_mappings
          WHERE config_id = ${who.configId}
            AND asana_project_gid = ${ALLIANZ_ASANA_PROJECT_GID}
            AND asana_task_gid = ${taskGid}
        `);
      } else {
        const selectedProject = current.projects.find((project) => project.id === body.projectId);
        if (!selectedProject) {
          throw new AsanaRouteError("Choose a project created from an investment-approved Allianz Business Case.", 400);
        }
        await db.execute(sql`
          INSERT INTO allianz_asana_task_mappings
            (config_id, asana_project_gid, asana_task_gid, project_id, mapped_by, mapped_at)
          VALUES
            (${who.configId}, ${ALLIANZ_ASANA_PROJECT_GID}, ${taskGid}, ${selectedProject.id}, ${who.actorId}, now())
          ON CONFLICT (config_id, asana_project_gid, asana_task_gid)
          DO UPDATE SET project_id = EXCLUDED.project_id, mapped_by = EXCLUDED.mapped_by, mapped_at = now()
        `);
      }
      res.setHeader("Cache-Control", "no-store");
      res.json(await loadDeliveryData(who.configId));
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: "Choose a valid Allianz project or clear the mapping." });
        return;
      }
      respondError(res, error);
    }
  });
}
