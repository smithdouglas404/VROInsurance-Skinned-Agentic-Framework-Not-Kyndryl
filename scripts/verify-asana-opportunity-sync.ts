/**
 * Explicit live rehearsal. Creates and then removes exactly one temporary task and
 * opportunity in the owner-approved intake scope. Never approves funding/projects.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../server/db";
import { businessCases, businessCaseLifecycles, valueOperationsWorkspaces } from "../shared/schema";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";
import { ALLIANZ_ASANA_INTAKE_PROJECT_GID, formatAsanaProjectOpportunityBlock, parseAsanaProjectOpportunity,
  type AsanaProjectOpportunityFields } from "../shared/asanaProjectOpportunity";
import { applyAsanaPlanningFields } from "../shared/asanaOpportunitySync";

if (!process.argv.includes("--allow-live-intake-verification")) throw Error("Explicit live-intake verification flag required.");
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const headers = { "x-config-id": ALLIANZ_VRO_CONFIG_ID, "x-vro-demo-persona": "admin" };
const connectors = new ReplitConnectors();
const token = randomUUID(), name = `Temporary sync verification ${token}`;
let taskGid = "", caseId = "";
const receipt: Record<string, unknown> = {};
async function api(path: string, body?: unknown, persona = "admin") {
  const response = await fetch(base + path, { headers: { ...headers, "x-vro-demo-persona": persona,
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }), signal: AbortSignal.timeout(90000) });
  const value = await response.json();
  if (!response.ok) throw Error(`${path}: HTTP ${response.status}: ${value.error}`);
  return value;
}
async function asana(path: string, method = "GET", data?: unknown) {
  const response = await connectors.proxy("asana", `/api/1.0${path}`, { method,
    ...(data === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }) }) });
  if (!response.ok) throw Error(`Asana ${method} failed: HTTP ${response.status}`);
  if (method === "DELETE") return;
  return (await response.json() as any).data;
}
async function current() {
  const list = await api("/api/business-case-lifecycle");
  const record = list.cases.find((item: any) => item.lifecycle?.caseId === caseId)?.lifecycle;
  assert.ok(record, "Temporary opportunity must remain accessible");
  return record;
}
async function poll(predicate: (reply: any) => boolean) {
  const until = Date.now() + 90000;
  do {
    await api("/api/vro/asana/sync/refresh", {});
    const reply = await api("/api/vro/asana/sync");
    if (predicate(reply)) return reply;
    await new Promise(resolve => setTimeout(resolve, 1000));
  } while (Date.now() < until);
  throw Error("Sync did not reach the expected state.");
}
try {
  const active = await fetch(base + "/api/white-label/active").then(r => r.json());
  assert.equal(active.id, ALLIANZ_VRO_CONFIG_ID, "Verify the target before creating temporary records.");
  const cases = await api("/api/business-case-lifecycle");
  const original = cases.cases.find((item: any) => item.lifecycle?.intake.entryPoint === "opportunity")?.lifecycle;
  assert.ok(original?.intake.skillBundle.length, "An existing pinned planning bundle is needed.");
  const segment = cases.divisions.find((item: any) => item.id === original.intake.divisionId);
  assert.ok(segment);
  const fields: AsanaProjectOpportunityFields = { name, description: "Verify the approved planning integration, then remove this temporary record.",
    segmentName: segment.name, opportunityType: "efficiency", isRegulatory: false, investment: 50000,
    indicativeReturnEstimate: "", valueRealizationStatement: "", valueMetricIdeas: "", documents: [],
    recordId: "", stage: "", revision: 0, investmentText: "" };
  const outside = `Unmanaged verification note ${token}`;
  const notes = (f: AsanaProjectOpportunityFields) => `${outside}\n\n${formatAsanaProjectOpportunityBlock(f,
    { recordId: f.recordId, stage: f.stage, revision: f.revision ?? 0 })}`;
  const intake = { ...structuredClone(original.intake), name, problem: fields.description,
    opportunityType: fields.opportunityType, isRegulatory: fields.isRegulatory,
    investment: fields.investment, documents: [], indicativeReturnEstimate: "", valueRealizationStatement: "",
    valueMetricIdeas: "", existingProjectId: null, existingBenefitId: null, financials: null };
  const created = await api("/api/business-case-lifecycle", { intake, sourceDocuments: [], skillBundleConfirmed: true,
    classificationConfirmed: true });
  caseId = created.caseId || created.lifecycle.caseId;
  await api("/api/vro/asana/sync/settings", { enabled: true });
  const links = await Promise.allSettled([0, 1].map(() => api("/api/vro/asana/sync/link",
    { caseId, expectedVersion: created.lifecycle.version })));
  const successes = links.filter((item): item is PromiseFulfilledResult<any> => item.status === "fulfilled");
  assert.ok(successes.length > 0, "One concurrent export must succeed");
  for (const failure of links.filter((item): item is PromiseRejectedResult => item.status === "rejected"))
    assert.match(failure.reason.message, /HTTP 409/, "Only an explicit in-flight conflict is acceptable.");
  taskGid = successes[0].value.taskGid;
  assert.equal((await api("/api/vro/asana/sync/link", { caseId, expectedVersion: created.lifecycle.version })).taskGid, taskGid);
  const list = await api("/api/vro/asana/intake");
  assert.equal(list.tasks.filter((item: any) => item.name === name).length, 1);
  receipt.vroFirstCreationIsIdempotent = true;
  // Exact temporary-row fault injection: recover an issued request, never blindly create again.
  const request = await db.execute(sql`SELECT id FROM allianz_asana_export_requests
    WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND case_id=${caseId}`);
  await db.execute(sql`DELETE FROM allianz_asana_opportunity_links WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND business_case_id=${caseId}`);
  await db.execute(sql`UPDATE allianz_asana_export_requests SET id=${randomUUID()},status='issuing'
    WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND case_id=${caseId}`);
  await assert.rejects(() => api("/api/vro/asana/sync/link", { caseId, expectedVersion: created.lifecycle.version }), /HTTP 409/);
  assert.equal((await api("/api/vro/asana/intake")).tasks.filter((item: any) => item.name === name).length, 1);
  await db.execute(sql`UPDATE allianz_asana_export_requests SET id=${request.rows[0].id},status='issuing'
    WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND case_id=${caseId}`);
  assert.equal((await api("/api/vro/asana/sync/link", { caseId, expectedVersion: created.lifecycle.version })).taskGid, taskGid);
  receipt.uncertainCreationRecoversWithoutDuplicates = true;
  const originalTask = await asana(`/tasks/${taskGid}?opt_fields=name,notes`);
  await asana(`/tasks/${taskGid}`, "PUT", { notes: `${outside}\n\n${originalTask.notes}` });
  await poll(reply => reply.links.some((link: any) => link.task_gid === taskGid && link.sync_state.syncedAt));
  let external = await asana(`/tasks/${taskGid}?opt_fields=name,notes`);
  assert.ok(external.notes.includes(outside));
  assert.equal(parseAsanaProjectOpportunity(external)?.recordId, caseId);
  receipt.outboundLinkedAndNotesPreserved = true;

  // An external planning edit creates a proposal; it must not silently change VRO or approve anything.
  const changed = { ...parseAsanaProjectOpportunity(external)!, investment: 60000, stage: "approved" };
  await asana(`/tasks/${taskGid}`, "PUT", { notes: notes(changed) });
  let reply = await poll(r => r.reviews.some((review: any) => review.taskGid === taskGid && review.status === "pending"));
  let review = reply.reviews.find((item: any) => item.taskGid === taskGid && item.status === "pending");
  let record = await current();
  assert.equal(record.intake.investment, 50000);
  assert.equal(record.stage, "draft");
  assert.equal(record.decisions.length, 0);
  const notice = await api("/api/value-operations");
  assert.ok(notice.state.notifications.some((item: any) => item.id === review.id && item.status === "waiting"));
  assert.ok((await api(`/api/vro/asana/sync/reviews/${review.id}/evidence`)).sourceNotes.includes(outside));
  receipt.incomingHeldForReviewAndNoticeCreated = true;

  // Rehearse the same reviewed save used by the existing intake form, not an approval shortcut.
  const reviewedIntake = applyAsanaPlanningFields(record.intake, review.proposed, segment.id);
  await api(`/api/business-case-lifecycle/${caseId}/update`, { expectedVersion: record.version,
    intake: reviewedIntake, sourceDocuments: [], skillBundleConfirmed: true, classificationConfirmed: true, asanaReviewId: review.id });
  record = await current();
  assert.equal(record.intake.investment, 60000);
  assert.equal(record.stage, "draft");
  assert.equal(record.decisions.length, 0);
  reply = await api("/api/vro/asana/sync");
  assert.equal(reply.reviews.find((r: any) => r.id === review.id).status, "applied");
  await poll(r => r.links.some((link: any) => link.task_gid === taskGid && link.sync_state.lastRevision === record.revision));
  external = await asana(`/tasks/${taskGid}?opt_fields=name,notes`);
  assert.equal(parseAsanaProjectOpportunity(external)?.stage, "draft", "External status cannot approve a VRO gate.");
  receipt.reviewedSaveAppliedWithoutApproval = true;

  // Concurrent different edits must be reviewed, not resolved by last-writer-wins.
  const localDescription = "VRO owner selected this planning description for the temporary rehearsal.";
  await api(`/api/business-case-lifecycle/${caseId}/update`, { expectedVersion: record.version,
    intake: { ...record.intake, problem: localDescription }, sourceDocuments: [], skillBundleConfirmed: true, classificationConfirmed: true });
  const conflicting = { ...parseAsanaProjectOpportunity(external)!, description: "Asana contributor selected a different planning description." };
  await asana(`/tasks/${taskGid}`, "PUT", { notes: notes(conflicting) });
  reply = await poll(r => r.reviews.some((r: any) => r.taskGid === taskGid && r.status === "pending" && r.conflicts.includes("description")));
  review = reply.reviews.find((r: any) => r.taskGid === taskGid && r.status === "pending");
  await api(`/api/vro/asana/sync/reviews/${review.id}/reject`, { caseId, note: "Verification decision: retain the VRO planning description." });
  await poll(r => r.links.some((link: any) => link.task_gid === taskGid && link.sync_state.syncedAt && !link.sync_state.reviewId && !link.sync_state.attempt));
  external = await asana(`/tasks/${taskGid}?opt_fields=name,notes`);
  assert.equal(parseAsanaProjectOpportunity(external)?.description, localDescription);
  assert.ok(external.notes.includes(outside));
  assert.equal((await current()).decisions.length, 0);
  receipt.conflictRejectedAndVroChoiceMirrored = true;
  for (const persona of ["cfo", "cio"]) {
    const response = await fetch(base + "/api/vro/asana/sync/settings", { method: "POST",
      headers: { ...headers, "x-vro-demo-persona": persona, "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: false }) });
    assert.equal(response.status, 403);
  }
  receipt.nonAdminCannotChangeSyncSettings = true;
} finally {
  // Pause briefly so a polling job cannot recreate verification notices during exact-ID cleanup.
  await api("/api/vro/asana/sync/settings", { enabled: false }).catch(() => undefined);
  for (let check = 0; check < 90; check++) {
    const status = await api("/api/vro/asana/sync");
    if (!status.running) break;
    if (check === 89) throw Error("Sync did not pause safely; retain the exact temporary records for recovery.");
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  if (!taskGid && caseId) {
    const sources = await api("/api/vro/asana/intake");
    const temporary = sources.tasks.filter((item: any) => item.name === name);
    if (temporary.length === 1) taskGid = temporary[0].taskGid;
  }
  if (caseId) await db.transaction(async tx => {
    const [workspace] = await tx.select().from(valueOperationsWorkspaces).where(eq(valueOperationsWorkspaces.configId, ALLIANZ_VRO_CONFIG_ID)).for("update");
    if (workspace) {
      const state = structuredClone(workspace.state);
      for (const key of ["events", "reviews", "notifications", "observations", "baselines"] as const)
        state[key] = state[key].filter((item: any) => item.caseId !== caseId) as any;
      for (const key of ["attachments", "closedCases", "sourceFingerprints", "caseVersions"] as const) delete state[key][caseId];
      state.version++;
      await tx.update(valueOperationsWorkspaces).set({ state, updatedAt: new Date() }).where(eq(valueOperationsWorkspaces.configId, ALLIANZ_VRO_CONFIG_ID));
    }
    await tx.delete(businessCases).where(and(eq(businessCases.configId, ALLIANZ_VRO_CONFIG_ID), eq(businessCases.id, caseId)));
  });
  if (taskGid) await asana(`/tasks/${taskGid}`, "DELETE");
  const remaining = caseId ? await db.select().from(businessCaseLifecycles).where(eq(businessCaseLifecycles.businessCaseId, caseId)) : [];
  assert.equal(remaining.length, 0);
  receipt.temporaryRecordsRemoved = true;
  await writeFile("/tmp/asana-sync-live-receipt.json", JSON.stringify(receipt, null, 2));
  await pool.end();
}
assert.equal(receipt.conflictRejectedAndVroChoiceMirrored, true);
console.log(JSON.stringify(receipt));
