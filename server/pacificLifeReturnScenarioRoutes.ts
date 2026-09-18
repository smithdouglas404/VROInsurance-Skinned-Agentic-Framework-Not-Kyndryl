import type { Express, Request } from "express";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "./db";
import { getExplicitRequestConfigId, getRequestConfigId } from "./storage";
import {
  projectReturnScenarios,
  projects,
  tenantUserRoles,
  type Project,
  type ProjectReturnScenario,
} from "@shared/schema";
import {
  getPacificLifeReturnModel,
} from "@shared/pacificLifeProjectReturns";
import {
  calculatePacificReturnScenario,
  getPacificReturnAssumptions,
  validatePacificReturnAssumptions,
  type PacificReturnAssumptions,
  type PacificLifeReturnScenario,
} from "@shared/pacificLifeReturnScenarios";

type StoredRole = "admin" | "editor" | "viewer";

export interface ReturnScenarioRepository {
  getProject(configId: string, projectId: string): Promise<Project | undefined>;
  getTenantRole(configId: string, userId: string): Promise<StoredRole | undefined>;
  list(configId: string, projectId: string): Promise<ProjectReturnScenario[]>;
  createVersion(input: Omit<ProjectReturnScenario, "id" | "version" | "createdAt">): Promise<ProjectReturnScenario>;
}

export class ReturnScenarioHttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let tablesReady: Promise<void> | null = null;

/** Safe startup compatibility for deployments that do not run Drizzle migrations. */
export function ensurePacificReturnScenarioTables(): Promise<void> {
  if (!tablesReady) {
    tablesReady = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS tenant_user_roles (
          id varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          config_id text NOT NULL,
          user_id varchar NOT NULL,
          role text DEFAULT 'viewer' NOT NULL,
          created_at timestamp DEFAULT now() NOT NULL,
          updated_at timestamp DEFAULT now() NOT NULL
        )
      `);
      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS tenant_user_roles_config_user_idx
        ON tenant_user_roles (config_id, user_id)
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS project_return_scenarios (
          id varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          config_id text NOT NULL,
          project_id varchar NOT NULL,
          name text NOT NULL,
          version integer NOT NULL,
          assumptions jsonb NOT NULL,
          baseline_assumptions jsonb NOT NULL,
          model jsonb NOT NULL,
          baseline_model jsonb NOT NULL,
          created_by varchar NOT NULL,
          created_at timestamp DEFAULT now() NOT NULL
        )
      `);
      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS project_return_scenarios_config_project_version_idx
        ON project_return_scenarios (config_id, project_id, version)
      `);
    })().catch((error) => {
      tablesReady = null;
      throw error;
    });
  }
  return tablesReady;
}

export const databaseReturnScenarioRepository: ReturnScenarioRepository = {
  async getProject(configId, projectId) {
    const [project] = await db.select().from(projects)
      .where(and(eq(projects.configId, configId), eq(projects.id, projectId))).limit(1);
    return project;
  },
  async getTenantRole(configId, userId) {
    const [membership] = await db.select({ role: tenantUserRoles.role }).from(tenantUserRoles)
      .where(and(eq(tenantUserRoles.configId, configId), eq(tenantUserRoles.userId, userId))).limit(1);
    return membership?.role as StoredRole | undefined;
  },
  async list(configId, projectId) {
    return db.select().from(projectReturnScenarios)
      .where(and(
        eq(projectReturnScenarios.configId, configId),
        eq(projectReturnScenarios.projectId, projectId),
      ))
      .orderBy(desc(projectReturnScenarios.version), asc(projectReturnScenarios.createdAt));
  },
  async createVersion(input) {
    return db.transaction(async (tx) => {
      // Serialize writers for exactly one tenant/project without table locks.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${input.configId}:${input.projectId}`}))`);
      const [latest] = await tx.select({ version: projectReturnScenarios.version })
        .from(projectReturnScenarios)
        .where(and(
          eq(projectReturnScenarios.configId, input.configId),
          eq(projectReturnScenarios.projectId, input.projectId),
        ))
        .orderBy(desc(projectReturnScenarios.version))
        .limit(1);
      const [created] = await tx.insert(projectReturnScenarios)
        .values({ ...input, version: (latest?.version ?? 0) + 1 })
        .returning();
      return created;
    });
  },
};

function realAuthenticatedUserId(req: Request): string | null {
  const request = req as Request & {
    user?: { id?: string; claims?: { sub?: string; exp?: number } };
    session?: { userId?: string };
  };
  // Passport/Replit claims use NumericDate seconds. Reject stale claims even
  // when a test/proxy leaves req.user populated after session expiry.
  const exp = request.user?.claims?.exp;
  if (typeof exp === "number" && (!Number.isFinite(exp) || exp <= Date.now() / 1000)) return null;
  const id = request.user?.claims?.sub ?? request.user?.id ?? request.session?.userId;
  if (!id || id === "anonymous" || id.startsWith("anon_")) return null;
  return id;
}

async function canSave(repo: ReturnScenarioRepository, configId: string, userId: string | null) {
  if (!userId) return false;
  const role = await repo.getTenantRole(configId, userId);
  return role === "admin" || role === "editor";
}

async function eligibleProject(repo: ReturnScenarioRepository, configId: string, projectId: string) {
  const project = await repo.getProject(configId, projectId);
  if (!project) throw new ReturnScenarioHttpError(404, "Project not found");
  if (!getPacificReturnAssumptions(project) || !getPacificLifeReturnModel(project)) {
    throw new ReturnScenarioHttpError(404, "Return scenarios are not available for this project");
  }
  return project;
}

function serialize(row: ProjectReturnScenario): PacificLifeReturnScenario {
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    assumptions: row.assumptions as PacificReturnAssumptions,
    baselineAssumptions: row.baselineAssumptions as PacificReturnAssumptions,
    model: row.model as PacificLifeReturnScenario["model"],
    baselineModel: row.baselineModel as PacificLifeReturnScenario["baselineModel"],
  };
}

const saveBody = z.object({
  name: z.string().trim().min(1, "Scenario name is required").max(80),
  assumptions: z.unknown(),
}).strict();

export async function loadReturnScenarios(
  repo: ReturnScenarioRepository,
  input: { configId: string; projectId: string; userId: string | null },
) {
  await eligibleProject(repo, input.configId, input.projectId);
  const [allowed, rows] = await Promise.all([
    canSave(repo, input.configId, input.userId),
    repo.list(input.configId, input.projectId),
  ]);
  return { canSave: allowed, scenarios: rows.map(serialize) };
}

export async function saveReturnScenario(
  repo: ReturnScenarioRepository,
  input: { configId: string; projectId: string; userId: string | null; body: unknown },
) {
  if (!input.userId) throw new ReturnScenarioHttpError(401, "Authentication required");
  if (!await canSave(repo, input.configId, input.userId)) {
    throw new ReturnScenarioHttpError(403, "Tenant editor role required");
  }
  const parsed = saveBody.safeParse(input.body);
  if (!parsed.success) throw new ReturnScenarioHttpError(400, parsed.error.errors[0].message);
  const project = await eligibleProject(repo, input.configId, input.projectId);
  let assumptions: PacificReturnAssumptions;
  try {
    assumptions = validatePacificReturnAssumptions(project, parsed.data.assumptions);
  } catch (error) {
    throw new ReturnScenarioHttpError(400, error instanceof Error ? error.message : "Invalid assumptions");
  }
  const baselineAssumptions = getPacificReturnAssumptions(project)!;
  const baselineModel = getPacificLifeReturnModel(project)!;
  const model = calculatePacificReturnScenario(project, assumptions);
  const row = await repo.createVersion({
    configId: input.configId,
    projectId: project.id,
    name: parsed.data.name,
    assumptions,
    baselineAssumptions,
    model,
    baselineModel,
    createdBy: input.userId,
  });
  return serialize(row);
}

export async function registerPacificLifeReturnScenarioRoutes(
  app: Express,
  repo: ReturnScenarioRepository = databaseReturnScenarioRepository,
  tenantResolvers: {
    read(req: Request): Promise<string>;
    explicit(req: Request): Promise<string>;
  } = {
    read: getRequestConfigId,
    explicit: getExplicitRequestConfigId,
  },
) {
  // Deployments in this project do not uniformly execute SQL migration files,
  // so make the additive schema ready before the server starts accepting calls.
  if (repo === databaseReturnScenarioRepository) await ensurePacificReturnScenarioTables();

  app.get("/api/projects/:projectId/return-scenarios", async (req, res) => {
    try {
      const configId = await tenantResolvers.read(req);
      const userId = realAuthenticatedUserId(req);
      res.json(await loadReturnScenarios(repo, { configId, projectId: req.params.projectId, userId }));
    } catch (error) {
      const status = error instanceof ReturnScenarioHttpError ? error.status : 500;
      res.status(status).json({ error: status === 500 ? "Failed to load return scenarios" : (error as Error).message });
    }
  });

  app.post("/api/projects/:projectId/return-scenarios", async (req, res) => {
    try {
      const userId = realAuthenticatedUserId(req);
      if (!userId) throw new ReturnScenarioHttpError(401, "Authentication required");
      let configId: string;
      try {
        configId = await tenantResolvers.explicit(req);
      } catch {
        throw new ReturnScenarioHttpError(400, "A valid x-config-id tenant header is required");
      }
      const scenario = await saveReturnScenario(repo, {
        configId, projectId: req.params.projectId, userId, body: req.body,
      });
      res.status(201).json(scenario);
    } catch (error) {
      const status = error instanceof ReturnScenarioHttpError ? error.status : 500;
      res.status(status).json({ error: status === 500 ? "Failed to save return scenario" : (error as Error).message });
    }
  });
}