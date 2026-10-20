import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { allianzReportOkrUpdates, keyResults, okrs } from "@shared/schema";
import { ALLIANZ_REPORT_CONFIG_ID as configId, ALLIANZ_REPORT_OKR_SOURCE, allianzReportObjectives, metricAttainment } from "./allianzReportOkrs";
import { reportUpdateDraftSchema, reportPeriod, type ReportUpdateDraft, type ReportUpdatePreview, type ReportUpdateRecord,
  type ReportMetricSnapshot, type ReportObjectiveSnapshot } from "@shared/allianzReportUpdates";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export class ReportUpdateError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
// PostgreSQL JSONB does not preserve object-key order. Hash canonical content
// so retry and stale-preview checks survive a database round trip.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canonical(v)]));
  return value;
}
const fingerprint = (v: unknown) => createHash("sha256").update(JSON.stringify(canonical(v))).digest("hex");
export async function ensureAllianzReportUpdateSchema() {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS allianz_report_okr_updates (
    id text PRIMARY KEY, config_id text NOT NULL REFERENCES white_label_configs(id) ON DELETE CASCADE,
    state jsonb NOT NULL, created_at timestamp DEFAULT now()
  )`);
}
export function reportMetricDefinition(id: string) {
  for (const objective of allianzReportObjectives) for (const metric of objective.metrics) {
    if (id === `${configId}-annual-report-okr-${objective.key}-${metric.key}`) return { objective, metric };
  }
  throw new ReportUpdateError(400, "Choose an original Allianz report key result.");
}
function snapshot(r: typeof keyResults.$inferSelect): ReportMetricSnapshot {
  const { id, okrId, configId, description, metricName, currentValue, targetValue, baselineValue, unit, progress, dataSource, dataSourceUrl, lastMeasuredDate } = r;
  return { id, okrId, configId, description, metricName, currentValue, targetValue, baselineValue, unit, progress, dataSource, dataSourceUrl, lastMeasuredDate };
}
export function buildReportUpdatePreview(input: unknown, source: ReportMetricSnapshot, sourceObjective: ReportObjectiveSnapshot,
  before: ReportMetricSnapshot | null, now = new Date().toISOString()): ReportUpdatePreview {
  const draft = reportUpdateDraftSchema.parse(input), definition = reportMetricDefinition(draft.sourceKeyResultId);
  if (draft.asOfDate > now.slice(0, 10)) throw new ReportUpdateError(400, "The disclosure date cannot be in the future.");
  if (source.configId !== configId || sourceObjective.configId !== configId || source.id !== draft.sourceKeyResultId ||
    source.okrId !== sourceObjective.id) throw new ReportUpdateError(403, "The source belongs to another company or objective.");
  const period = reportPeriod(draft);
  const objectiveId = `${configId}-report-disclosure-${definition.objective.key}-${draft.year}-${draft.quarter || "fy"}-${draft.kind}`;
  const resultId = `${objectiveId}-${definition.metric.key}`;
  if (before && (before.configId !== configId || before.id !== resultId || before.okrId !== objectiveId))
    throw new ReportUpdateError(403, "The update target does not belong to this disclosure.");
  const direction = definition.metric.direction || "higher";
  const progress = metricAttainment({ current: draft.current, target: draft.target, direction });
  const objective: ReportObjectiveSnapshot = { id: objectiveId, configId, objective: `${definition.objective.objective} · ${period} ${draft.kind === "guidance" ? "guidance" : "results"}`,
    fiscalYear: period.replace(/^FY/, ""), businessUnitId: sourceObjective.businessUnitId };
  const next: ReportMetricSnapshot = { id: resultId, okrId: objectiveId, configId,
    description: `${source.metricName || definition.metric.metric} · ${period} ${draft.kind === "guidance" ? "guidance" : "result"}`,
    metricName: source.metricName || definition.metric.metric,
    currentValue: draft.current === null ? null : String(draft.current), targetValue: draft.target === null ? null : String(draft.target),
    baselineValue: draft.baseline === null ? null : String(draft.baseline), unit: source.unit,
    progress: String(progress ?? 0), dataSource: `${ALLIANZ_REPORT_OKR_SOURCE}. Owner-reviewed ${period} ${draft.kind}. Baseline period: ${draft.baselinePeriod || "none"}. ${draft.notes}`,
    dataSourceUrl: draft.sourceUrls[0], lastMeasuredDate: draft.kind === "actual" ? draft.asOfDate : null };
  const context = { draft, period, direction, source, sourceObjective, before, next, objective };
  return { ...context, hash: fingerprint(context) };
}
export async function previewReportUpdateTx(tx: Tx, draft: ReportUpdateDraft, lock = false) {
  const definition = reportMetricDefinition(draft.sourceKeyResultId);
  const sourceObjectiveId = `${configId}-annual-report-okr-${definition.objective.key}`;
  let objectiveQuery = tx.select().from(okrs).where(and(eq(okrs.id, sourceObjectiveId), eq(okrs.configId, configId)));
  const [sourceObjective] = await (lock ? objectiveQuery.for("update") : objectiveQuery);
  if (!sourceObjective) throw new ReportUpdateError(404, "The report objective was not found in Allianz.");
  let sourceQuery = tx.select().from(keyResults).where(and(eq(keyResults.id, draft.sourceKeyResultId), eq(keyResults.configId, configId)));
  const [source] = await (lock ? sourceQuery.for("update") : sourceQuery);
  if (!source) throw new ReportUpdateError(404, "The report key result was not found in Allianz.");
  const initial = buildReportUpdatePreview(draft, snapshot(source), sourceObjective, null);
  let targetQuery = tx.select().from(keyResults).where(eq(keyResults.id, initial.next.id));
  const [target] = await (lock ? targetQuery.for("update") : targetQuery);
  return buildReportUpdatePreview(draft, snapshot(source), { id: sourceObjective.id, configId: sourceObjective.configId,
    objective: sourceObjective.objective, fiscalYear: sourceObjective.fiscalYear, businessUnitId: sourceObjective.businessUnitId }, target ? snapshot(target) : null);
}
export async function previewReportUpdate(input: unknown) {
  const draft = reportUpdateDraftSchema.parse(input);
  return db.transaction(tx => previewReportUpdateTx(tx, draft, false));
}
export async function submitReportUpdateTx(tx: Tx, id: string, input: unknown, expectedHash: string, actor: string) {
  const draft = reportUpdateDraftSchema.parse(input);
  const [prior] = await tx.select().from(allianzReportOkrUpdates).where(eq(allianzReportOkrUpdates.id, id));
  if (prior) {
    if (prior.configId !== configId || prior.state.submittedBy !== actor || prior.state.preview.hash !== expectedHash ||
      fingerprint(prior.state.preview.draft) !== fingerprint(draft)) throw new ReportUpdateError(409, "This submission ID was already used.");
    return prior.state;
  }
  const preview = await previewReportUpdateTx(tx, draft, true);
  if (preview.hash !== expectedHash) throw new ReportUpdateError(409, "The source or current result changed. Preview again before submitting.");
  const record: ReportUpdateRecord = { id, configId, status: "pending", submittedBy: actor, submittedAt: new Date().toISOString(), preview, decision: null };
  const [inserted] = await tx.insert(allianzReportOkrUpdates).values({ id, configId, state: record }).onConflictDoNothing().returning();
  if (inserted) return record;
  const [concurrent] = await tx.select().from(allianzReportOkrUpdates).where(eq(allianzReportOkrUpdates.id, id));
  if (concurrent?.configId === configId && concurrent.state.submittedBy === actor && concurrent.state.preview.hash === expectedHash &&
    fingerprint(concurrent.state.preview.draft) === fingerprint(draft)) return concurrent.state;
  throw new ReportUpdateError(409, "This submission ID was already used.");
}
export async function decideReportUpdateTx(tx: Tx, id: string, decision: "approve" | "reject", notes: string, actor: string) {
  const [row] = await tx.select().from(allianzReportOkrUpdates).where(and(eq(allianzReportOkrUpdates.id, id),
    eq(allianzReportOkrUpdates.configId, configId))).for("update");
  if (!row) throw new ReportUpdateError(404, "The disclosure review was not found.");
  const record = structuredClone(row.state);
  if (record.status !== "pending") {
    if (record.status === (decision === "approve" ? "approved" : "rejected") && record.decision?.actor === actor && record.decision.notes === notes) return record;
    throw new ReportUpdateError(409, "This disclosure already has an immutable review decision.");
  }
  if (decision === "approve") {
    const fresh = await previewReportUpdateTx(tx, record.preview.draft, true);
    if (fresh.hash !== record.preview.hash) throw new ReportUpdateError(409, "The source or result changed after submission. Reject this request and prepare a fresh preview.");
    const [targetObjective] = await tx.select().from(okrs).where(eq(okrs.id, fresh.objective.id)).for("update");
    if (targetObjective && targetObjective.configId !== configId) throw new ReportUpdateError(403, "The target objective belongs to another company.");
    await tx.insert(okrs).values({ ...fresh.objective, strategicPriority: "high", status: "active",
      dataSource: `${ALLIANZ_REPORT_OKR_SOURCE}. Owner-reviewed ${fresh.period} ${fresh.draft.kind}.`,
      dataSourceUrl: fresh.draft.sourceUrls[0], dataSourceDate: fresh.draft.asOfDate }).onConflictDoNothing();
    await tx.insert(keyResults).values(fresh.next).onConflictDoUpdate({ target: keyResults.id, set: fresh.next });
    const results = await tx.select().from(keyResults).where(and(eq(keyResults.okrId, fresh.objective.id), eq(keyResults.configId, configId)));
    const scores = results.filter(kr => kr.currentValue !== null && kr.targetValue !== null && Number(kr.targetValue) > 0).map(kr => Number(kr.progress));
    const progress = scores.length ? Math.round(scores.reduce((s, n) => s + n, 0) / scores.length) : 0;
    await tx.update(okrs).set({ overallProgress: String(progress), updatedAt: new Date() })
      .where(and(eq(okrs.id, fresh.objective.id), eq(okrs.configId, configId)));
  }
  record.status = decision === "approve" ? "approved" : "rejected";
  record.decision = { actor, notes, at: new Date().toISOString() };
  await tx.update(allianzReportOkrUpdates).set({ state: record }).where(and(eq(allianzReportOkrUpdates.id, id), eq(allianzReportOkrUpdates.configId, configId)));
  return record;
}
