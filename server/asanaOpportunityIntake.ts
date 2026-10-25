import type { Express, Request, RequestHandler } from "express";
import { createHash } from "node:crypto";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  ALLIANZ_ASANA_INTAKE_PROJECT_GID, ASANA_OPPORTUNITY_TEMPLATE_GID,
  parseAsanaProjectOpportunity, asanaOpportunityMissingFields,
} from "@shared/asanaProjectOpportunity";
import { businessCases, businessCaseLifecycles, divisions, whiteLabelConfigs } from "@shared/schema";
import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { db } from "./db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Who = { configId: string; userId: string };
type Proxy = (path: string) => Promise<Pick<Response, "ok" | "status" | "json">>;
const connectors = new ReplitConnectors();
export async function asanaIntakeRequest(path: string, options?: Parameters<typeof connectors.proxy>[2]) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([connectors.proxy("asana", path, options), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new AsanaIntakeError("The Asana request timed out; its result must be checked before retrying.", 504)), 15000);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}
const proxy: Proxy = path => asanaIntakeRequest(path);
export const asanaIntakeSourceSchema = z.object({
  taskGid: z.string().regex(/^\d{5,30}$/), fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
export class AsanaIntakeError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
async function envelope<T>(request: Proxy, path: string): Promise<{ data: T; next_page?: { offset?: string } | null }> {
  let response;
  try { response = await request(path); }
  catch { throw new AsanaIntakeError("The managed Asana connection could not be reached.", 502); }
  if (!response.ok) throw new AsanaIntakeError(
    response.status === 401 || response.status === 403 ? "The Asana connection needs access to the approved intake project." :
      "Asana could not return the intake information.", response.status === 401 || response.status === 403 ? 503 : 502);
  const result = await response.json();
  if (!result || !("data" in result)) throw new AsanaIntakeError("Asana returned an unreadable intake response.", 502);
  return result as { data: T; next_page?: { offset?: string } | null };
}
type IntakeTask = { gid: string; name: string; notes: string; modified_at: string;
  permalink_url?: string; created_by?: { gid: string; name?: string };
  projects?: { gid: string }[] };
export function createAsanaIntakeReader(request: Proxy) {
  async function assertProject() {
    const { data } = await envelope<{ gid: string; name: string; privacy_setting: string }>(request,
      `/api/1.0/projects/${ALLIANZ_ASANA_INTAKE_PROJECT_GID}?opt_fields=gid,name,privacy_setting`);
    if (data.gid !== ALLIANZ_ASANA_INTAKE_PROJECT_GID || !data.privacy_setting?.startsWith("private"))
      throw new AsanaIntakeError("Intake is paused because the approved Asana project is not private.", 409);
    return data;
  }
  function item(task: IntakeTask) {
    const fields = parseAsanaProjectOpportunity(task);
    return { taskGid: task.gid, name: task.name, url: task.permalink_url || null,
      modifiedAt: task.modified_at, fields,
      fingerprint: createHash("sha256").update(JSON.stringify({
        gid: task.gid, name: task.name, notes: task.notes, modifiedAt: task.modified_at,
      })).digest("hex"),
      issues: fields ? asanaOpportunityMissingFields(fields) : ["structured Project Opportunity fields"],
      isTemplate: task.gid === ASANA_OPPORTUNITY_TEMPLATE_GID };
  }
  return {
    async list() {
      const project = await assertProject();
      const tasks: ReturnType<typeof item>[] = [];
      let offset: string | undefined;
      do {
        const query = new URLSearchParams({ limit: "100",
          opt_fields: "gid,name,notes,modified_at,permalink_url,created_by.gid" });
        if (offset) query.set("offset", offset);
        const result = await envelope<IntakeTask[]>(request,
          `/api/1.0/projects/${ALLIANZ_ASANA_INTAKE_PROJECT_GID}/tasks?${query}`);
        if (!Array.isArray(result.data)) throw new AsanaIntakeError("Asana did not return a task list.", 502);
        tasks.push(...result.data.map(item));
        offset = result.next_page?.offset;
        if (tasks.length >= 1000 && offset) throw new AsanaIntakeError("The intake exceeds the current 1,000-task limit; narrow the source before importing.", 409);
      } while (offset);
      return { project, tasks };
    },
    async source(taskGid: string) {
      if (!/^\d{5,30}$/.test(taskGid)) throw new AsanaIntakeError("Invalid Asana task ID.");
      await assertProject();
      const { data: task } = await envelope<IntakeTask>(request,
        `/api/1.0/tasks/${taskGid}?opt_fields=gid,name,notes,modified_at,permalink_url,created_by.gid,created_by.name,projects.gid`);
      if (task.gid !== taskGid || !task.projects?.some(p => p.gid === ALLIANZ_ASANA_INTAKE_PROJECT_GID))
        throw new AsanaIntakeError("This task is not in the approved opportunity-intake project.", 404);
      const parsed = item(task);
      if (parsed.isTemplate) throw new AsanaIntakeError("Duplicate and complete the template rather than importing the template itself.");
      // Keep actual attachments and discussion as evidence, never as formal votes.
      async function all<T>(path: string, fields: string) {
        const rows: T[] = [];
        let offset: string | undefined;
        do {
          const params = new URLSearchParams({ limit: "100", opt_fields: fields });
          if (offset) params.set("offset", offset);
          const result = await envelope<T[]>(request, `${path}?${params}`);
          if (!Array.isArray(result.data)) throw new AsanaIntakeError("Asana returned incomplete source evidence.", 502);
          rows.push(...result.data);
          offset = result.next_page?.offset;
          if (rows.length >= 1000 && offset) throw new AsanaIntakeError("This task has too much source evidence for one import.", 409);
        } while (offset);
        return rows;
      }
      const [attachments, discussion] = await Promise.all([
        all<{ gid: string; name: string; view_url?: string }>(`/api/1.0/tasks/${taskGid}/attachments`, "gid,name,view_url"),
        all<{ gid: string; text?: string; type?: string; created_at?: string; created_by?: { gid: string; name?: string } }>(
          `/api/1.0/tasks/${taskGid}/stories`, "gid,text,type,created_at,created_by.gid,created_by.name"),
      ]);
      return { ...parsed, sourceNotes: task.notes, createdBy: task.created_by || null, attachments,
        discussion: discussion.filter(row => row.type === "comment") };
    },
  };
}
export const asanaIntakeReader = createAsanaIntakeReader(proxy);
export type AsanaIntakeSource = Awaited<ReturnType<typeof asanaIntakeReader.source>>;
let schema: Promise<void> | null = null;
export async function ensureAsanaOpportunitySchema() {
  if (!schema) schema = db.execute(sql`
    CREATE TABLE IF NOT EXISTS allianz_asana_opportunity_links (
      config_id text NOT NULL REFERENCES white_label_configs(id) ON DELETE CASCADE,
      task_gid text NOT NULL,
      project_gid text NOT NULL,
      business_case_id varchar NOT NULL REFERENCES business_cases(id) ON DELETE CASCADE,
      source_snapshot jsonb NOT NULL,
      source_fingerprint text NOT NULL,
      imported_by text NOT NULL,
      imported_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (config_id, task_gid),
      UNIQUE(config_id, business_case_id)
    )`).then(() => undefined).catch(error => { schema = null; throw error; });
  await schema;
}
export async function prepareAsanaOpportunityImport(who: Who, input: z.infer<typeof asanaIntakeSourceSchema>) {
  await ensureAsanaOpportunitySchema();
  const source = await asanaIntakeReader.source(input.taskGid);
  const segments = await db.select().from(divisions).where(eq(divisions.configId, who.configId));
  const [company] = await db.select({ currency: whiteLabelConfigs.currency }).from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, who.configId));
  validateAsanaOpportunitySource(source, input.fingerprint, segments.map(s => s.name), company?.currency || "");
  return source;
}
export function validateAsanaOpportunitySource(source: AsanaIntakeSource, fingerprint: string, segments: string[], currency: string) {
  if (source.isTemplate) throw new AsanaIntakeError("The template itself is not an opportunity submission.");
  if (source.fingerprint !== fingerprint) throw new AsanaIntakeError("The Asana task changed. Refresh and review its latest information before importing.", 409);
  if (!source.fields || source.issues.length) throw new AsanaIntakeError(`Complete the Asana intake fields: ${source.issues.join(", ")}.`);
  const matches = segments.filter(name => name.trim().toLowerCase() === source.fields!.segmentName.trim().toLowerCase());
  if (matches.length !== 1) throw new AsanaIntakeError("Use one exact current Allianz business-segment name in Asana before importing.");
  if (currency !== "EUR") throw new AsanaIntakeError("This intake format currently supports EUR reporting only.", 409);
}
function errorStatus(error: unknown) {
  if (error instanceof AsanaIntakeError) return error.status;
  if (error instanceof Error && /valid x-config-id/i.test(error.message)) return 400;
  const status = error instanceof Error && "status" in error ? Number(error.status) : 500;
  return [400, 401, 403, 404, 409].includes(status) ? status : 500;
}
export async function existingAsanaOpportunityTx(tx: Tx, who: Who, source: AsanaIntakeSource) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${who.configId}:asana:${source.taskGid}`}, 0))`);
  const link = await tx.execute(sql`SELECT business_case_id FROM allianz_asana_opportunity_links
    WHERE config_id = ${who.configId} AND task_gid = ${source.taskGid}`);
  const caseId = (link.rows[0] as { business_case_id: string } | undefined)?.business_case_id;
  if (!caseId) return null;
  const [record] = await tx.select().from(businessCases).where(and(eq(businessCases.configId, who.configId), eq(businessCases.id, caseId)));
  const [life] = await tx.select().from(businessCaseLifecycles).where(and(eq(businessCaseLifecycles.configId, who.configId), eq(businessCaseLifecycles.businessCaseId, caseId)));
  if (!record || !life) throw new AsanaIntakeError("The saved Asana link needs administrator review.", 409);
  return { businessCase: record, lifecycle: life.state };
}
export async function saveAsanaOpportunityLinkTx(tx: Tx, who: Who, source: AsanaIntakeSource, state: BusinessCaseLifecycle) {
  await tx.execute(sql`INSERT INTO allianz_asana_opportunity_links
    (config_id,task_gid,project_gid,business_case_id,source_snapshot,source_fingerprint,imported_by)
    VALUES (${who.configId},${source.taskGid},${ALLIANZ_ASANA_INTAKE_PROJECT_GID},${state.caseId},
      ${JSON.stringify(source)}::jsonb,${source.fingerprint},${who.userId})`);
}
export function registerAsanaOpportunityIntakeRoutes(app: Express, deps: {
  editor: RequestHandler; reader: (req: Request) => Promise<Who>;
}) {
  app.get("/api/vro/asana/intake/:taskGid/evidence", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const who = await deps.reader(req);
      if (!/^\d{5,30}$/.test(req.params.taskGid)) throw new AsanaIntakeError("Invalid Asana task ID.");
      await ensureAsanaOpportunitySchema();
      const result = await db.execute(sql`SELECT business_case_id, source_snapshot, imported_by, imported_at
        FROM allianz_asana_opportunity_links WHERE config_id = ${who.configId} AND task_gid = ${req.params.taskGid}`);
      if (!result.rows[0]) throw new AsanaIntakeError("No imported evidence exists for this task in the selected company.", 404);
      res.json(result.rows[0]);
    } catch (error) {
      const status = errorStatus(error);
      res.status(status).json({ error: status === 500 ? "The saved source evidence could not be loaded." : (error as Error).message });
    }
  });
  app.get("/api/vro/asana/intake", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const who = await deps.reader(req);
      await ensureAsanaOpportunitySchema();
      const [source, links] = await Promise.all([asanaIntakeReader.list(), db.execute(sql`
        SELECT task_gid, business_case_id FROM allianz_asana_opportunity_links WHERE config_id = ${who.configId}`)]);
      res.json({ ...source, tasks: source.tasks.map(task => ({ ...task,
        caseId: (links.rows.find(r => r.task_gid === task.taskGid)?.business_case_id as string | undefined) || null })) });
    } catch (error) {
      const status = errorStatus(error);
      res.status(status).json({ error: status === 500 ? "Asana intake could not be loaded." : (error as Error).message });
    }
  });
  app.get("/api/vro/asana/intake/:taskGid", deps.editor, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const who = await deps.reader(req);
      const source = await asanaIntakeReader.source(req.params.taskGid);
      // Reader is the same company-scoped identity used by the lifecycle routes.
      res.json({ ...source, configId: who.configId });
    } catch (error) {
      const status = errorStatus(error);
      res.status(status).json({ error: status === 500 ? "The Asana source could not be loaded." : (error as Error).message });
    }
  });
}
