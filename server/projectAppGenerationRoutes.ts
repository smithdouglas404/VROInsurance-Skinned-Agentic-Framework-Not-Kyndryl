import type { Express, Request, RequestHandler } from "express";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { businessCaseLifecycles, projects } from "@shared/schema";
import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { activeProjectAppRun, projectAppBrief, projectAppEligibility, type ProjectAppGeneration } from "@shared/projectAppGeneration";
import { v0AppClient, V0AppError } from "./v0AppClient";
import { GenerationError, prepareProjectAppGeneration, projectAppHash as hash } from "./projectAppGenerationPolicy";

type Identity = { configId: string; userId: string };
type Dependencies = {
  editor: RequestHandler;
  actor: (req: Request) => Promise<Identity>;
  reader: (req: Request) => Promise<Identity>;
};
const startSchema = z.object({
  requestId: z.string().uuid(), expectedVersion: z.number().int().positive(),
  requirementsHash: z.string().regex(/^[a-f0-9]{64}$/), sharingConfirmed: z.literal(true),
}).strict();
let schemaPromise: Promise<void> | null = null;
export function ensureProjectAppGenerationSchema() {
  if (!schemaPromise) schemaPromise = (async () => {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS project_app_generations (
      id uuid PRIMARY KEY,
      config_id text NOT NULL REFERENCES white_label_configs(id) ON DELETE CASCADE,
      business_case_id varchar NOT NULL REFERENCES business_cases(id) ON DELETE CASCADE,
      project_id varchar NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      state jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS project_app_generations_case_idx ON project_app_generations(config_id, business_case_id, updated_at DESC)`);
  })().catch(error => { schemaPromise = null; throw error; });
  return schemaPromise;
}
function rows<T>(result: unknown): T[] { return (result as { rows: T[] }).rows; }
async function lifecycle(configId: string, caseId: string, tx: any = db, lock = false) {
  const query = tx.select().from(businessCaseLifecycles).where(and(
    eq(businessCaseLifecycles.configId, configId), eq(businessCaseLifecycles.businessCaseId, caseId)));
  const [row] = await (lock ? query.for("update") : query);
  if (!row) throw new GenerationError("Business Case not found in this company.", 404);
  const state = row.state as BusinessCaseLifecycle;
  if (state.configId !== configId || state.caseId !== caseId) throw new GenerationError("The linked record is invalid.", 409);
  return state;
}
async function runs(configId: string, caseId: string, tx: any = db) {
  return rows<{ state: ProjectAppGeneration }>(await tx.execute(sql`
    SELECT state FROM project_app_generations
    WHERE config_id = ${configId} AND business_case_id = ${caseId}
    ORDER BY (state->>'createdAt') DESC, id DESC LIMIT 100
  `)).map(r => r.state);
}
async function save(configId: string, caseId: string, run: ProjectAppGeneration) {
  await db.execute(sql`UPDATE project_app_generations SET state = ${JSON.stringify(run)}::jsonb, updated_at = now()
    WHERE id = ${run.id}::uuid AND config_id = ${configId} AND business_case_id = ${caseId}`);
}
function fail(res: import("express").Response, error: unknown) {
  const inheritedStatus = error instanceof Error && "status" in error ? Number(error.status) : null;
  const status = error instanceof GenerationError ? error.status : error instanceof z.ZodError ? 400
    : error instanceof Error && /valid x-config-id/i.test(error.message) ? 400
    : inheritedStatus && [400, 401, 403, 404, 409].includes(inheritedStatus) ? inheritedStatus : 500;
  res.status(status).json({ error: status === 500 ? "The generation operation could not be completed. Refresh to check its saved status before retrying." : (error as Error).message });
}
export function registerProjectAppGenerationRoutes(app: Express, deps: Dependencies) {
  const base = "/api/business-case-lifecycle/:id/application";
  app.get(base, async (req, res) => {
    try {
      const who = await deps.reader(req);
      await ensureProjectAppGenerationSchema();
      const state = await lifecycle(who.configId, req.params.id);
      const brief = projectAppBrief(state);
      res.set("Cache-Control", "no-store").json({
        configured: v0AppClient.configured(), eligibility: projectAppEligibility(state),
        brief, requirementsHash: hash(brief), version: state.version,
        requirementsVersion: state.projectApproval?.bmadDraft?.version ?? null,
        runs: await runs(who.configId, state.caseId),
        embeddedPreviewAvailable: false,
      });
    } catch (error) { fail(res, error); }
  });
  app.post(base, deps.editor, async (req, res) => {
    try {
      const who = await deps.actor(req), body = startSchema.parse(req.body);
      if (!v0AppClient.configured()) throw new GenerationError("The v0 API key is not configured.", 503);
      await ensureProjectAppGenerationSchema();
      const claimed = await db.transaction(async tx => {
        const state = await lifecycle(who.configId, req.params.id, tx, true);
        const all = await runs(who.configId, state.caseId, tx);
        const prepared = prepareProjectAppGeneration(state, all, body, who.userId, new Date().toISOString());
        if (prepared.duplicate) return prepared;
        const [project] = await tx.select({ id: projects.id }).from(projects).where(and(
          eq(projects.configId, who.configId), eq(projects.id, state.projectId!)));
        if (!project) throw new GenerationError("The project is missing from this company.", 404);
        const run = prepared.run;
        await tx.execute(sql`INSERT INTO project_app_generations(id, config_id, business_case_id, project_id, state)
          VALUES (${run.id}::uuid, ${who.configId}, ${state.caseId}, ${run.projectId}, ${JSON.stringify(run)}::jsonb)`);
        return prepared;
      });
      if (claimed.duplicate) { res.json({ run: claimed.run, duplicate: true }); return; }
      const run = claimed.run;
      try {
        const result = claimed.previousChatId
          ? await v0AppClient.update(claimed.previousChatId, claimed.brief)
          : await v0AppClient.create(claimed.brief, { vroRequestId: run.id }, claimed.title);
        Object.assign(run, result, { status: "generating", updatedAt: new Date().toISOString() });
      } catch (error) {
        run.status = error instanceof V0AppError && !error.uncertain ? "failed" : "needs-review";
        run.error = error instanceof V0AppError ? error.message : "Generation could not be confirmed. Review v0 before retrying.";
        run.updatedAt = new Date().toISOString();
      }
      await save(who.configId, req.params.id, run);
      res.status(202).json({ run });
    } catch (error) { fail(res, error); }
  });
  app.post(base + "/:runId/refresh", deps.editor, async (req, res) => {
    try {
      const who = await deps.actor(req);
      await ensureProjectAppGenerationSchema();
      await lifecycle(who.configId, req.params.id);
      const run = (await runs(who.configId, req.params.id)).find(r => r.id === req.params.runId);
      if (!run) throw new GenerationError("Generation request not found.", 404);
      // Read-only provider calls: refreshing never creates or retries a paid request.
      if (!run.chatId || !run.messageId) {
        if (Date.now() - Date.parse(run.createdAt) > 120_000) {
          run.status = "needs-review";
          run.error = "The provider receipt was not saved. Reconcile this request in v0 using its request ID before retrying.";
        }
      } else if (run.status !== "failed") {
        try {
          const message = await v0AppClient.status(run.chatId, run.messageId);
          if (message.finishReason === "stop") {
            const preview = await v0AppClient.preview(run.chatId);
            run.status = preview ? "ready" : "generating";
            run.previewUrl = preview?.url ?? null; // The short-lived token is never stored or returned.
            run.error = null;
          } else if (message.finishReason) {
            run.status = "failed";
            run.error = `v0 ended this request (${message.finishReason}). Review the requirements before retrying.`;
          } else {
            run.status = "generating";
            run.error = null;
          }
          if (run.status === "generating" && Date.now() - Date.parse(run.createdAt) > 45 * 60_000) {
            run.status = "needs-review";
            run.error = "Generation has exceeded 45 minutes. Refresh or inspect the existing v0 request; no paid retry was started.";
          }
        } catch (error) {
          run.error = error instanceof V0AppError ? error.message : "The existing generation status could not be checked.";
        }
      }
      run.updatedAt = new Date().toISOString();
      await save(who.configId, req.params.id, run);
      res.json({ run });
    } catch (error) { fail(res, error); }
  });
}
