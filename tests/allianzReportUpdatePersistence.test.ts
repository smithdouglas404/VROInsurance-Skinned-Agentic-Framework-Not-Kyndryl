import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../server/db";
import { keyResults, okrs, allianzReportOkrUpdates } from "../shared/schema";
import { ALLIANZ_REPORT_CONFIG_ID as configId } from "../server/allianzReportOkrs";
import { ensureAllianzReportUpdateSchema, previewReportUpdateTx, submitReportUpdateTx, decideReportUpdateTx } from "../server/allianzReportUpdateStore";
import type { ReportUpdateDraft } from "../shared/allianzReportUpdates";

test("reviewed disclosures persist atomically, preserve originals, reject stale edits and never mix guidance with actuals",
  { skip: process.env.RUN_DB_INTEGRATION !== "1" }, async t => {
    t.after(() => pool.end());
    await ensureAllianzReportUpdateSchema();
    const id = randomUUID(), rejectedId = randomUUID(), staleId = randomUUID(), rollback = new Error("intentional rollback");
    const sourceKeyResultId = `${configId}-annual-report-okr-capital-resilience-solvency`;
    const draft: ReportUpdateDraft = { sourceKeyResultId, year: 2026, quarter: 1, kind: "actual",
      current: 210, target: 200, baseline: 205, baselinePeriod: "FY2025 Q1", asOfDate: "2026-03-31",
      sourceUrls: ["https://example.test/transaction-local-disclosure"], notes: "Rollback-only source disclosure validation" };
    try {
      await db.transaction(async tx => {
        const [original] = await tx.select().from(keyResults).where(and(eq(keyResults.id, sourceKeyResultId), eq(keyResults.configId, configId)));
        assert.ok(original, "Allianz report source must exist");
        const preview = await previewReportUpdateTx(tx, draft);
        const [before] = await tx.select().from(keyResults).where(eq(keyResults.id, preview.next.id));
        const pending = await submitReportUpdateTx(tx, rejectedId, draft, preview.hash, "validation-owner");
        assert.equal(pending.status, "pending");
        const rejected = await decideReportUpdateTx(tx, rejectedId, "reject", "Reject the test proposal", "validation-reviewer");
        assert.equal(rejected.status, "rejected");
        const [afterReject] = await tx.select().from(keyResults).where(eq(keyResults.id, preview.next.id));
        assert.deepEqual(afterReject, before);
        const approvedPending = await submitReportUpdateTx(tx, id, draft, preview.hash, "validation-owner");
        assert.deepEqual(await submitReportUpdateTx(tx, id, draft, preview.hash, "validation-owner"), approvedPending);
        const approved = await decideReportUpdateTx(tx, id, "approve", "Approve the reviewed quarter", "validation-reviewer");
        assert.equal(approved.status, "approved");
        assert.equal(approved.decision!.actor, "validation-reviewer");
        assert.deepEqual(approved.preview, preview);
        const [result] = await tx.select().from(keyResults).where(eq(keyResults.id, preview.next.id));
        const [objective] = await tx.select().from(okrs).where(eq(okrs.id, result.okrId));
        assert.equal(result.currentValue, "210"); assert.equal(result.progress, "100"); assert.equal(objective.fiscalYear, "2026 Q1");
        assert.equal(objective.overallProgress, "100");
        assert.deepEqual(await decideReportUpdateTx(tx, id, "approve", "Approve the reviewed quarter", "validation-reviewer"), approved);
        await assert.rejects(() => decideReportUpdateTx(tx, id, "reject", "Try changing the prior decision", "validation-reviewer"), /immutable/);
        const latest = await previewReportUpdateTx(tx, draft);
        await submitReportUpdateTx(tx, staleId, draft, latest.hash, "validation-owner");
        await tx.update(keyResults).set({ currentValue: "211" }).where(eq(keyResults.id, result.id));
        await assert.rejects(() => decideReportUpdateTx(tx, staleId, "approve", "Approve an outdated preview", "validation-reviewer"), /changed after submission/);
        await decideReportUpdateTx(tx, staleId, "reject", "Preserve the newer owner edit", "validation-reviewer");
        const [kept] = await tx.select().from(keyResults).where(eq(keyResults.id, result.id));
        assert.equal(kept.currentValue, "211");
        const guidanceDraft = { ...draft, kind: "guidance" as const, current: null, target: 220 };
        const guidance = await previewReportUpdateTx(tx, guidanceDraft);
        const guidanceId = randomUUID();
        await submitReportUpdateTx(tx, guidanceId, guidanceDraft, guidance.hash, "validation-owner");
        await decideReportUpdateTx(tx, guidanceId, "approve", "Approve target-only guidance", "validation-reviewer");
        const [savedGuidance] = await tx.select().from(keyResults).where(eq(keyResults.id, guidance.next.id));
        assert.equal(savedGuidance.currentValue, null); assert.equal(savedGuidance.lastMeasuredDate, null);
        assert.notEqual(savedGuidance.id, result.id);
        const [unchangedSource] = await tx.select().from(keyResults).where(eq(keyResults.id, sourceKeyResultId));
        assert.deepEqual(unchangedSource, original);
        throw rollback;
      });
    } catch (error) { if (error !== rollback) throw error; }
    assert.equal((await db.select().from(allianzReportOkrUpdates).where(eq(allianzReportOkrUpdates.id, id))).length, 0);
  });
