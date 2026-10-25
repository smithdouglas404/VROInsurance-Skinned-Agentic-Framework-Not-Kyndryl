import type { Express, Request, RequestHandler } from "express";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { businessCaseLifecycles, divisions } from "@shared/schema";
import { asanaSharedFields, asanaSyncPlan, asanaSyncNotes, canonicalAsanaValue, vroAsanaFields, type AsanaSharedFields, type AsanaSyncReview } from "@shared/asanaOpportunitySync";
import { ALLIANZ_ASANA_INTAKE_PROJECT_GID, asanaOpportunityMissingFields, type AsanaProjectOpportunityFields } from "@shared/asanaProjectOpportunity";
import { businessCaseIntakeSchema, isOpportunityRecord, type BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { db } from "./db";
import { asanaIntakeReader, asanaIntakeRequest, ensureAsanaOpportunitySchema, AsanaIntakeError, validateAsanaOpportunitySource } from "./asanaOpportunityIntake";
import { publishAsanaSyncNoticeTx } from "./valueOperationsRoutes";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Who = { configId: string; userId: string; role?: string };
type SyncState = { base?: AsanaSharedFields; lastStage?: string; lastRevision?: number | null; checkedAt?: string; syncedAt?: string;
  error?: string; reviewId?: string; attempt?: { id: string; fields: AsanaProjectOpportunityFields } };
type Link = { task_gid: string; business_case_id: string; source_snapshot: any; sync_state: SyncState };
const hash = (value: unknown) => createHash("sha256").update(canonicalAsanaValue(value)).digest("hex");
let schema: Promise<void> | undefined;
export function ensureAsanaSyncSchema() {
  return schema ??= (async () => {
    await ensureAsanaOpportunitySchema();
    await db.execute(sql`ALTER TABLE allianz_asana_opportunity_links ADD COLUMN IF NOT EXISTS sync_state jsonb NOT NULL DEFAULT '{}'::jsonb`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS allianz_asana_sync_settings (
      config_id text PRIMARY KEY REFERENCES white_label_configs(id) ON DELETE CASCADE,
      enabled boolean NOT NULL DEFAULT false, enabled_by text, checked_at timestamptz, error text)`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS allianz_asana_sync_reviews (
      id uuid PRIMARY KEY, config_id text NOT NULL REFERENCES white_label_configs(id) ON DELETE CASCADE,
      case_id varchar NOT NULL REFERENCES business_cases(id) ON DELETE CASCADE,
      task_gid text NOT NULL, fingerprint text NOT NULL, local_hash text NOT NULL, data jsonb NOT NULL,
      source_evidence jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(config_id,task_gid,fingerprint,local_hash))`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS allianz_asana_export_requests (
      config_id text NOT NULL REFERENCES white_label_configs(id) ON DELETE CASCADE,
      case_id varchar NOT NULL REFERENCES business_cases(id) ON DELETE CASCADE, id uuid NOT NULL,
      status text NOT NULL, fields jsonb NOT NULL, actor_id text NOT NULL,
      PRIMARY KEY(config_id,case_id))`);
  })().catch(error => { schema = undefined; throw error; });
}
function company(who: { configId: string }) {
  if (who.configId !== ALLIANZ_VRO_CONFIG_ID) throw new AsanaIntakeError("Asana planning sync is available only in the approved Allianz company.", 403);
}
async function currentRecord(caseId: string): Promise<BusinessCaseLifecycle> {
  const [row] = await db.select({ state: businessCaseLifecycles.state }).from(businessCaseLifecycles)
    .where(and(eq(businessCaseLifecycles.configId, ALLIANZ_VRO_CONFIG_ID), eq(businessCaseLifecycles.businessCaseId, caseId)));
  if (!row) throw new AsanaIntakeError("The linked VRO record no longer exists.", 404);
  const state = row.state as BusinessCaseLifecycle;
  if (state.configId !== ALLIANZ_VRO_CONFIG_ID || state.caseId !== caseId || !Number.isInteger(state.version))
    throw new AsanaIntakeError("The linked VRO record is invalid.", 409);
  businessCaseIntakeSchema.parse(state.intake);
  return state;
}
async function segmentNames() {
  return db.select({ id: divisions.id, name: divisions.name }).from(divisions).where(eq(divisions.configId, ALLIANZ_VRO_CONFIG_ID));
}
async function exportOpportunity(who: Who, caseId: string, expectedVersion: number) {
  company(who); await ensureAsanaSyncSchema();
  const linked = await db.execute(sql`SELECT task_gid,source_snapshot->>'url' AS url FROM allianz_asana_opportunity_links
    WHERE config_id=${who.configId} AND business_case_id=${caseId}`);
  if (linked.rows.length) return { linked: true, taskGid: linked.rows[0].task_gid, url: linked.rows[0].url };
  const record = await currentRecord(caseId);
  if (record.intake.currency.toUpperCase() !== "EUR") throw new AsanaIntakeError("The Asana intake uses EUR. Review currency before linking; no conversion has been applied.");
  if (record.version !== expectedVersion) throw new AsanaIntakeError("Refresh the opportunity before linking it to Asana.", 409);
  const previousRequest = await db.execute(sql`SELECT id FROM allianz_asana_export_requests WHERE config_id=${who.configId} AND case_id=${caseId}`);
  if (!isOpportunityRecord(record) && !previousRequest.rows.length)
    throw new AsanaIntakeError("Create a new Asana intake link during the Opportunity phase.");
  const settings = await db.execute(sql`SELECT enabled FROM allianz_asana_sync_settings WHERE config_id=${who.configId}`);
  if (!settings.rows[0]?.enabled) throw new AsanaIntakeError("Enable planning synchronization before creating an Asana counterpart.");
  const segment = (await segmentNames()).find(item => item.id === record.intake.divisionId);
  if (!segment) throw new AsanaIntakeError("Choose a current business segment before linking.");
  const desired = vroAsanaFields(record, segment.name);
  const missing = asanaOpportunityMissingFields(desired);
  if (missing.length) throw new AsanaIntakeError(`Complete these planning fields before linking: ${missing.join(", ")}.`);
  asanaSyncNotes(desired, "", record.revision);
  const tasks = await asanaIntakeReader.list(); // Also verifies approved project scope and private visibility.
  await db.execute(sql`INSERT INTO allianz_asana_export_requests(config_id,case_id,id,status,fields,actor_id)
    VALUES (${who.configId},${caseId},${randomUUID()},'prepared',${JSON.stringify(desired)}::jsonb,${who.userId})
    ON CONFLICT(config_id,case_id) DO NOTHING`);
  const requests = await db.execute(sql`SELECT id,status,fields FROM allianz_asana_export_requests
    WHERE config_id=${who.configId} AND case_id=${caseId}`);
  const request = requests.rows[0] as { id: string; status: string; fields: AsanaProjectOpportunityFields };
  const marker = `VRO link reference: ${request.id}`;
  const matches = [];
  for (const task of tasks.tasks.filter(item => !item.isTemplate && item.fields?.recordId === caseId)) {
    const source = await asanaIntakeReader.source(task.taskGid);
    if (source.sourceNotes.includes(marker)) matches.push(source);
  }
  if (matches.length > 1) throw new AsanaIntakeError("More than one task matches this saved link request. Resolve the source conflict before continuing.", 409);
  let source = matches[0];
  if (!source) {
    if (!isOpportunityRecord(record)) throw new AsanaIntakeError("The case advanced before its Asana counterpart was confirmed. Recover the existing task; no new task will be created.", 409);
    if (request.status !== "prepared" && request.status !== "rejected")
      throw new AsanaIntakeError("The previous Asana creation is unconfirmed. Retry to look for its saved reference; no duplicate task will be created.", 409);
    const claim = await db.execute(sql`UPDATE allianz_asana_export_requests SET status='issuing',fields=${JSON.stringify(desired)}::jsonb,
      actor_id=${who.userId} WHERE config_id=${who.configId} AND case_id=${caseId}
      AND status IN ('prepared','rejected') RETURNING id`);
    if (!claim.rows.length) throw new AsanaIntakeError("Another request is creating the counterpart. Refresh before retrying.", 409);
    request.fields = desired;
    const response = await asanaIntakeRequest("/api/1.0/tasks", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: { name: desired.name, projects: [ALLIANZ_ASANA_INTAKE_PROJECT_GID],
        notes: asanaSyncNotes(desired, marker, record.revision) } }) });
    if (!response.ok) {
      if (response.status >= 400 && response.status < 500) await db.execute(sql`UPDATE allianz_asana_export_requests SET status='rejected'
        WHERE config_id=${who.configId} AND case_id=${caseId}`);
      throw new AsanaIntakeError(`Asana counterpart creation failed (HTTP ${response.status}). The VRO opportunity remains saved.`, 502);
    }
    const result = await response.json() as { data?: { gid?: string } };
    if (!result.data?.gid || !/^\d{5,30}$/.test(result.data.gid)) throw new AsanaIntakeError("Asana did not return a valid task reference. The saved request must be reconciled before retrying.", 502);
    source = await asanaIntakeReader.source(result.data.gid);
  }
  await db.transaction(async tx => {
    const [row] = await tx.select().from(businessCaseLifecycles).where(and(eq(businessCaseLifecycles.configId, who.configId),
      eq(businessCaseLifecycles.businessCaseId, caseId))).for("update");
    if (!row) throw new AsanaIntakeError("The VRO opportunity no longer exists; review the created Asana task before continuing.", 409);
    await tx.execute(sql`INSERT INTO allianz_asana_opportunity_links
      (config_id,task_gid,project_gid,business_case_id,source_snapshot,source_fingerprint,imported_by,sync_state)
      VALUES (${who.configId},${source.taskGid},${ALLIANZ_ASANA_INTAKE_PROJECT_GID},${caseId},
        ${JSON.stringify(source)}::jsonb,${source.fingerprint},${who.userId},
        ${JSON.stringify({ base: asanaSharedFields(request.fields), checkedAt: new Date().toISOString(),
          syncedAt: source.fields && hash(asanaSharedFields(source.fields)) === hash(asanaSharedFields(request.fields))
            ? new Date().toISOString() : undefined })}::jsonb)
      ON CONFLICT DO NOTHING`);
    const mapping = await tx.execute(sql`SELECT task_gid FROM allianz_asana_opportunity_links
      WHERE config_id=${who.configId} AND business_case_id=${caseId}`);
    if (mapping.rows[0]?.task_gid !== source.taskGid) throw new AsanaIntakeError("The source task is already linked to another opportunity.", 409);
    await tx.execute(sql`UPDATE allianz_asana_export_requests SET status='linked' WHERE config_id=${who.configId} AND case_id=${caseId}`);
  });
  return { linked: true, taskGid: source.taskGid, url: source.url };
}
async function saveLink(link: Link, state: SyncState) {
  await db.execute(sql`UPDATE allianz_asana_opportunity_links SET sync_state=${JSON.stringify(state)}::jsonb
    WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND task_gid=${link.task_gid}`);
}
async function settleOldReview(link: Link) {
  if (!link.sync_state.reviewId) return;
  await db.transaction(async tx => {
    const updated = await tx.execute(sql`UPDATE allianz_asana_sync_reviews SET data=jsonb_set(data,'{status}','"superseded"')
      WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND id=${link.sync_state.reviewId} AND data->>'status'='pending' RETURNING id`);
    if (updated.rows.length) await publishAsanaSyncNoticeTx(tx, { configId: ALLIANZ_VRO_CONFIG_ID,
      caseId: link.business_case_id, id: link.sync_state.reviewId!, title: "Asana planning review superseded",
      message: "The planning fields now agree; no additional proposal was applied.", completed: true });
  });
}
async function reviewChange(link: Link, record: BusinessCaseLifecycle, fields: AsanaProjectOpportunityFields,
  source: Awaited<ReturnType<typeof asanaIntakeReader.source>>, state: SyncState, conflicts: string[]) {
  const local = asanaSharedFields(fields), proposed = asanaSharedFields(source.fields!);
  const review: AsanaSyncReview = { id: randomUUID(), caseId: record.caseId, taskGid: link.task_gid,
    caseVersion: record.version, sourceFingerprint: source.fingerprint, status: "pending", local, proposed, conflicts,
    view: isOpportunityRecord(record) ? "opportunities" : "business-cases",
    editable: record.stage !== "approved" && record.stage !== "converted",
    at: new Date().toISOString() };
  await db.transaction(async tx => {
    // Same lock order as the existing lifecycle save, then its sync-review hook.
    const [latest] = await tx.select().from(businessCaseLifecycles).where(and(eq(businessCaseLifecycles.configId, ALLIANZ_VRO_CONFIG_ID),
      eq(businessCaseLifecycles.businessCaseId, record.caseId))).for("update");
    if (!latest || (latest.state as BusinessCaseLifecycle).version !== record.version) return;
    const inserted = await tx.execute(sql`INSERT INTO allianz_asana_sync_reviews
      (id,config_id,case_id,task_gid,fingerprint,local_hash,data,source_evidence)
      VALUES (${review.id},${ALLIANZ_VRO_CONFIG_ID},${record.caseId},${link.task_gid},${source.fingerprint},
      ${hash(local)},${JSON.stringify(review)}::jsonb,${JSON.stringify(source)}::jsonb)
      ON CONFLICT(config_id,task_gid,fingerprint,local_hash) DO NOTHING RETURNING id`);
    if (!inserted.rows.length) return;
    const superseded = await tx.execute(sql`UPDATE allianz_asana_sync_reviews SET data=jsonb_set(data,'{status}','"superseded"')
      WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND task_gid=${link.task_gid} AND id<>${review.id}
      AND data->>'status'='pending' RETURNING id`);
    for (const old of superseded.rows) await publishAsanaSyncNoticeTx(tx, { configId: ALLIANZ_VRO_CONFIG_ID,
      caseId: record.caseId, id: String(old.id), title: "Asana planning review superseded",
      message: "A newer source or VRO revision replaced this review.", completed: true });
    await tx.execute(sql`UPDATE allianz_asana_opportunity_links SET sync_state=${JSON.stringify({
      ...state, checkedAt: review.at, reviewId: review.id, error: undefined,
    })}::jsonb WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND task_gid=${link.task_gid}`);
    await publishAsanaSyncNoticeTx(tx, { configId: ALLIANZ_VRO_CONFIG_ID, caseId: record.caseId,
      id: review.id, title: conflicts.length ? "Asana planning conflict needs review" : "Asana planning changes need review",
      message: "Review the proposed planning fields in Action Inbox. No VRO data or approval has been changed." });
  });
}
let running = false;
export async function synchronizeAsanaOpportunities() {
  if (running) return;
  running = true;
  try {
    await ensureAsanaSyncSchema();
    const settings = await db.execute(sql`SELECT enabled FROM allianz_asana_sync_settings WHERE config_id=${ALLIANZ_VRO_CONFIG_ID}`);
    if (!settings.rows[0]?.enabled) return;
    // Reader verifies the exact approved project and its private visibility.
    await asanaIntakeReader.list();
    const links = await db.execute(sql`SELECT task_gid,business_case_id,source_snapshot,sync_state
      FROM allianz_asana_opportunity_links WHERE config_id=${ALLIANZ_VRO_CONFIG_ID}`);
    const segments = await segmentNames();
    for (const link of links.rows as unknown as Link[]) {
      try {
        const enabled = await db.execute(sql`SELECT enabled FROM allianz_asana_sync_settings WHERE config_id=${ALLIANZ_VRO_CONFIG_ID}`);
        if (!enabled.rows[0]?.enabled) break;
        const record = await currentRecord(link.business_case_id);
        const segment = segments.find(s => s.id === record.intake.divisionId);
        if (!segment) throw new Error("The VRO business segment is missing.");
        const source = await asanaIntakeReader.source(link.task_gid);
        validateAsanaOpportunitySource(source, source.fingerprint, segments.map(s => s.name), record.intake.currency);
        if (record.intake.currency.toUpperCase() !== "EUR") throw new AsanaIntakeError("The Asana intake uses EUR; no currency conversion has been applied.");
        const fields = vroAsanaFields(record, segment.name);
        const local = asanaSharedFields(fields), remote = asanaSharedFields(source.fields!);
        const state: SyncState = link.sync_state || {};
        const base = state.base ?? asanaSharedFields(link.source_snapshot.fields);
        const plan = asanaSyncPlan(base, local, remote);
        if (state.attempt) {
          // A previous process may have exited after the external write. Reconcile by reading; never replay blindly.
          if (hash(asanaSharedFields(state.attempt.fields)) === hash(remote)) {
            await settleOldReview(link);
            await saveLink(link, { base: remote, lastStage: source.fields!.stage, lastRevision: source.fields!.revision ?? undefined,
              syncedAt: new Date().toISOString(), checkedAt: new Date().toISOString() });
          } else {
            await reviewChange(link, record, fields, source, { ...state, attempt: undefined },
              ["Interrupted outbound update: choose the authoritative planning values."]);
          }
          continue;
        }
        if (plan.action === "review") { await reviewChange(link, record, fields, source, state, plan.conflicts); continue; }
        if (plan.action === "settled" && source.fields!.stage === fields.stage && source.fields!.revision === fields.revision &&
          source.fields!.recordId === record.caseId) {
          await settleOldReview(link);
          await saveLink(link, { base: local, lastStage: fields.stage, lastRevision: fields.revision,
            checkedAt: new Date().toISOString(), syncedAt: state.syncedAt, error: undefined }); continue;
        }
        // Verify the wire representation before making a durable attempt or touching Asana.
        asanaSyncNotes(fields, source.sourceNotes, record.revision);
        // Durable claim stops multiple instances from echoing the same update.
        const attempt = { id: randomUUID(), fields };
        const claimed = await db.execute(sql`UPDATE allianz_asana_opportunity_links SET sync_state=${JSON.stringify({ ...state, attempt })}::jsonb
          WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND task_gid=${link.task_gid}
          AND sync_state=${JSON.stringify(state)}::jsonb RETURNING task_gid`);
        if (!claimed.rows.length) continue;
        const fresh = await asanaIntakeReader.source(link.task_gid);
        const stillEnabled = await db.execute(sql`SELECT enabled FROM allianz_asana_sync_settings WHERE config_id=${ALLIANZ_VRO_CONFIG_ID}`);
        if (!stillEnabled.rows[0]?.enabled || fresh.fingerprint !== source.fingerprint || (await currentRecord(record.caseId)).version !== record.version) {
          await saveLink(link, { ...state, error: "Planning data changed before synchronization; it will be compared again." }); continue;
        }
        const result = await asanaIntakeRequest(`/api/1.0/tasks/${link.task_gid}`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: { name: fields.name, notes: asanaSyncNotes(fields, fresh.sourceNotes, record.revision) } }),
        });
        if (!result.ok) throw new Error(`Asana update failed (HTTP ${result.status}); the pending attempt will be reconciled before any retry.`);
        const saved = await asanaIntakeReader.source(link.task_gid);
        if (hash(asanaSharedFields(saved.fields!)) !== hash(local) || saved.fields!.stage !== fields.stage)
          throw new Error("The Asana update could not be confirmed; review is required before retry.");
        await settleOldReview(link);
        await saveLink(link, { base: local, lastStage: fields.stage, lastRevision: fields.revision,
          syncedAt: new Date().toISOString(), checkedAt: new Date().toISOString() });
      } catch (error) {
        // Preserve an uncertain durable attempt: the next poll reads it instead of replaying a write.
        await db.execute(sql`UPDATE allianz_asana_opportunity_links
          SET sync_state=jsonb_set(sync_state,'{error}',${JSON.stringify(error instanceof Error ? error.message : "Asana sync failed")}::jsonb)
          WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND task_gid=${link.task_gid}`);
      }
    }
    await db.execute(sql`UPDATE allianz_asana_sync_settings SET checked_at=now(),error=null WHERE config_id=${ALLIANZ_VRO_CONFIG_ID}`);
  } catch (error) {
    await db.execute(sql`UPDATE allianz_asana_sync_settings SET checked_at=now(),error=${error instanceof Error ? error.message : "Asana sync failed"}
      WHERE config_id=${ALLIANZ_VRO_CONFIG_ID}`).catch(() => undefined);
  } finally { running = false; }
}
export async function prepareAsanaSyncReview(who: Who, caseId: string, reviewId?: string) {
  if (!reviewId) return null;
  company(who); await ensureAsanaSyncSchema();
  const result = await db.execute(sql`SELECT data FROM allianz_asana_sync_reviews
    WHERE config_id=${who.configId} AND case_id=${caseId} AND id=${reviewId}`);
  const review = result.rows[0]?.data as AsanaSyncReview | undefined;
  if (!review || review.status !== "pending") throw new AsanaIntakeError("This planning review is no longer pending.", 409);
  const source = await asanaIntakeReader.source(review.taskGid);
  if (source.fingerprint !== review.sourceFingerprint) throw new AsanaIntakeError("Asana changed after this proposal. Refresh sync before reviewing it.", 409);
  return review;
}
export async function completeAsanaSyncReviewTx(tx: Tx, who: Who, review: AsanaSyncReview | null,
  previous: BusinessCaseLifecycle, note: string, status: "applied" | "rejected" = "applied", accepted?: BusinessCaseLifecycle["intake"]) {
  if (!review) return;
  if (previous.version !== review.caseVersion) throw new AsanaIntakeError("VRO changed after this proposal. Refresh sync before reviewing it.", 409);
  const locked = await tx.execute(sql`SELECT data FROM allianz_asana_sync_reviews
    WHERE config_id=${who.configId} AND case_id=${previous.caseId} AND id=${review.id} FOR UPDATE`);
  if ((locked.rows[0]?.data as AsanaSyncReview)?.status !== "pending") throw new AsanaIntakeError("This review was already decided.", 409);
  const data = { ...review, status, decision: { actor: who.userId, at: new Date().toISOString(), note, intake: accepted } };
  await tx.execute(sql`UPDATE allianz_asana_sync_reviews SET data=${JSON.stringify(data)}::jsonb WHERE id=${review.id} AND config_id=${who.configId}`);
  await tx.execute(sql`UPDATE allianz_asana_opportunity_links SET sync_state=${JSON.stringify({
    base: review.proposed, checkedAt: new Date().toISOString(),
  })}::jsonb WHERE config_id=${who.configId} AND task_gid=${review.taskGid}`);
  await publishAsanaSyncNoticeTx(tx, { configId: who.configId, caseId: previous.caseId, id: review.id,
    title: status === "applied" ? "Asana planning review applied" : "Asana planning review rejected",
    message: note, completed: true });
}
export function registerAsanaOpportunitySync(app: Express, deps: {
  editor: RequestHandler; actor: (req: Request) => Promise<Who>; reader: (req: Request) => Promise<Who>;
}) {
  const failure = (res: any, e: unknown) => {
    const status = e instanceof AsanaIntakeError ? e.status : e instanceof z.ZodError ? 400 :
      typeof (e as any)?.status === "number" ? (e as any).status : 500;
    return res.status(status).json({ error: status < 500 && e instanceof Error ? e.message : "Unable to process Asana planning sync." });
  };
  app.get("/api/vro/asana/sync", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const who = await deps.reader(req); company(who); await ensureAsanaSyncSchema();
      const [settings, reviews, links, exportRequests] = await Promise.all([
        db.execute(sql`SELECT enabled,checked_at,error FROM allianz_asana_sync_settings WHERE config_id=${who.configId}`),
        db.execute(sql`SELECT data FROM allianz_asana_sync_reviews WHERE config_id=${who.configId}
          AND (data->>'status'='pending' OR id IN (SELECT id FROM allianz_asana_sync_reviews
            WHERE config_id=${who.configId} AND data->>'status'<>'pending' ORDER BY created_at DESC LIMIT 100))
          ORDER BY created_at DESC`),
        db.execute(sql`SELECT task_gid,business_case_id,sync_state,source_snapshot->>'url' AS url
          FROM allianz_asana_opportunity_links WHERE config_id=${who.configId}`),
        db.execute(sql`SELECT case_id,status FROM allianz_asana_export_requests WHERE config_id=${who.configId} AND status <> 'linked'`),
      ]);
      res.json({ settings: settings.rows[0] || { enabled: false }, reviews: reviews.rows.map(r => r.data),
        links: links.rows, exportRequests: exportRequests.rows, running });
    } catch (e) { failure(res, e); }
  });
  app.get("/api/vro/asana/sync/reviews/:id/evidence", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const who = await deps.reader(req); company(who); await ensureAsanaSyncSchema();
      const id = z.string().uuid().parse(req.params.id);
      const rows = await db.execute(sql`SELECT source_evidence FROM allianz_asana_sync_reviews WHERE config_id=${who.configId} AND id=${id}`);
      if (!rows.rows.length) throw new AsanaIntakeError("This review evidence was not found in the selected company.", 404);
      res.json(rows.rows[0].source_evidence);
    } catch (e) { failure(res, e); }
  });
  app.post("/api/vro/asana/sync/settings", deps.editor, async (req, res) => {
    try {
      const who = await deps.actor(req); company(who);
      if (who.role !== "admin") throw new AsanaIntakeError("Only a company administrator can enable or pause synchronization.", 403);
      const { enabled } = z.object({ enabled: z.boolean() }).strict().parse(req.body);
      await ensureAsanaSyncSchema();
      await db.execute(sql`INSERT INTO allianz_asana_sync_settings(config_id,enabled,enabled_by)
        VALUES (${who.configId},${enabled},${who.userId})
        ON CONFLICT(config_id) DO UPDATE SET enabled=excluded.enabled,enabled_by=excluded.enabled_by`);
      res.json({ enabled }); if (enabled) void synchronizeAsanaOpportunities();
    } catch (e) { failure(res, e); }
  });
  app.post("/api/vro/asana/sync/refresh", deps.editor, async (req, res) => {
    try { const who = await deps.actor(req); company(who); await synchronizeAsanaOpportunities(); res.json({ checked: !running, busy: running }); }
    catch (e) { failure(res, e); }
  });
  app.post("/api/vro/asana/sync/link", deps.editor, async (req, res) => {
    try {
      const who = await deps.actor(req);
      const { caseId, expectedVersion } = z.object({ caseId: z.string().min(1).max(160),
        expectedVersion: z.number().int().positive() }).strict().parse(req.body);
      res.json(await exportOpportunity(who, caseId, expectedVersion));
    } catch (e) { failure(res, e); }
  });
  app.post("/api/vro/asana/sync/reviews/:id/reject", deps.editor, async (req, res) => {
    try {
      const who = await deps.actor(req); company(who);
      const { caseId, note } = z.object({ caseId: z.string().min(1).max(160), note: z.string().trim().min(5).max(3000) }).strict().parse(req.body);
      const id = z.string().uuid().parse(req.params.id), review = await prepareAsanaSyncReview(who, caseId, id);
      await db.transaction(async tx => {
        const [row] = await tx.select().from(businessCaseLifecycles).where(and(eq(businessCaseLifecycles.configId, who.configId),
          eq(businessCaseLifecycles.businessCaseId, caseId))).for("update");
        if (!row) throw new AsanaIntakeError("VRO case not found.", 404);
        await completeAsanaSyncReviewTx(tx, who, review, row.state as BusinessCaseLifecycle, note, "rejected");
      });
      res.json({ rejected: true });
    } catch (e) { failure(res, e); }
  });
  const timer = setInterval(() => void synchronizeAsanaOpportunities(), 60000); timer.unref();
}
