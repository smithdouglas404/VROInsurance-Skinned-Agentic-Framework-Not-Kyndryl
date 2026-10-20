import type { Express, Request } from "express";
import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { db } from "./db";
import { allianzReportOkrUpdates } from "@shared/schema";
import { getExplicitRequestConfigId, storage } from "./storage";
import { accessPolicy, authenticatedUserId } from "./roleMiddleware";
import { ALLIANZ_REPORT_CONFIG_ID, buildAllianzReportOkrRows } from "./allianzReportOkrs";
import { reportUpdateDraftSchema, type ReportUpdateReply, type ReportUpdateRecord } from "@shared/allianzReportUpdates";
import { previewReportUpdate, submitReportUpdateTx, decideReportUpdateTx, ReportUpdateError } from "./allianzReportUpdateStore";

type Identity = { configId: string; actor: string | null; canEdit: boolean };
type Store = {
  list: () => Promise<Pick<ReportUpdateReply, "records" | "sources">>;
  preview: typeof previewReportUpdate;
  submit: (id: string, draft: unknown, hash: string, actor: string) => Promise<ReportUpdateRecord>;
  decide: (id: string, decision: "approve" | "reject", notes: string, actor: string) => Promise<ReportUpdateRecord>;
};
export function registerAllianzReportUpdateRoutes(app: Express, options: {
  identity?: (req: Request) => Promise<Identity>; store?: Store;
} = {}) {
  const store: Store = options.store || {
    list: async () => {
      const allowed = new Set(buildAllianzReportOkrRows().flatMap(row => row.results.map(r => r.id)));
      const [records, objectives] = await Promise.all([
        db.select().from(allianzReportOkrUpdates).where(eq(allianzReportOkrUpdates.configId, ALLIANZ_REPORT_CONFIG_ID)).orderBy(desc(allianzReportOkrUpdates.createdAt)),
        storage.getOkrsWithKeyResults(ALLIANZ_REPORT_CONFIG_ID),
      ]);
      return { records: records.map(r => r.state), sources: objectives.flatMap(o => o.keyResults
        .filter(k => k.configId === ALLIANZ_REPORT_CONFIG_ID && allowed.has(k.id))
        .map(k => ({ id: k.id, objective: o.objective, metric: k.metricName || k.description, unit: k.unit }))) };
    },
    preview: previewReportUpdate,
    submit: (id, draft, hash, actor) => db.transaction(tx => submitReportUpdateTx(tx, id, draft, hash, actor)),
    decide: (id, decision, notes, actor) => db.transaction(tx => decideReportUpdateTx(tx, id, decision, notes, actor)),
  };
  async function identity(req: Request, write = false) {
    const who = options.identity ? await options.identity(req) : await (async () => {
      const configId = await getExplicitRequestConfigId(req), caps = await accessPolicy.capabilities(req);
      const actor = authenticatedUserId(req);
      return { configId, actor, canEdit: !!actor && caps.configId === configId && ["admin", "editor"].includes(caps.role || "") };
    })();
    if (who.configId !== ALLIANZ_REPORT_CONFIG_ID) throw new ReportUpdateError(403, "This results update flow is for Allianz.");
    if (write && (!who.actor || !who.canEdit)) throw new ReportUpdateError(403, "Sign in as an authorized Allianz owner or administrator to review disclosures.");
    return who;
  }
  const failure = (res: import("express").Response, error: unknown) => {
    const invalidScope = error instanceof Error && /valid x-config-id/i.test(error.message);
    const status = error instanceof ReportUpdateError ? error.status : error instanceof z.ZodError || invalidScope ? 400 : 500;
    res.status(status).json({ error: status === 500 ? "The disclosure update failed. No partial changes were saved." :
      error instanceof z.ZodError ? error.issues.map(i => i.message).join(" ") : error instanceof Error ? error.message : "Invalid disclosure update." });
  };
  app.get("/api/allianz/report-okr-updates", async (req, res) => {
    try {
      const who = await identity(req), data = await store.list();
      res.setHeader("Cache-Control", "no-store");
      res.json({ configId: who.configId, canEdit: who.canEdit, sources: data.sources, records: who.canEdit ? data.records : [] });
    }
    catch (error) { failure(res, error); }
  });
  app.post("/api/allianz/report-okr-updates/preview", async (req, res) => {
    try { await identity(req, true); res.json(await store.preview(reportUpdateDraftSchema.parse(req.body))); }
    catch (error) { failure(res, error); }
  });
  app.post("/api/allianz/report-okr-updates", async (req, res) => {
    try {
      const who = await identity(req, true), body = z.object({ id: z.string().uuid(), draft: reportUpdateDraftSchema, expectedHash: z.string().length(64) }).strict().parse(req.body);
      res.json(await store.submit(body.id, body.draft, body.expectedHash, who.actor!));
    } catch (error) { failure(res, error); }
  });
  app.post("/api/allianz/report-okr-updates/:id/decision", async (req, res) => {
    try {
      const who = await identity(req, true), id = z.string().uuid().parse(req.params.id);
      const body = z.object({ decision: z.enum(["approve", "reject"]), notes: z.string().trim().min(5).max(3000) }).strict().parse(req.body);
      res.json(await store.decide(id, body.decision, body.notes, who.actor!));
    } catch (error) { failure(res, error); }
  });
}
