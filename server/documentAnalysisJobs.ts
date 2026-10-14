import { createHash } from "crypto";
import { pool } from "./db";
import { RESPONSE_RETENTION_MS } from "./documentAnalysisResponse";
import type { PoolClient } from "pg";
import { analyzeUploadedDocuments, applyWhiteLabel } from "./whiteLabelWizard";
import {
  carryOverDeckFacts,
  documentSnapshotHash,
  extractGroundedFacts,
  getGroundedFacts,
  saveGroundedFacts,
} from "./documentGrounding";
import { isQbrStyleDeck, refreshQbrDeckFacts } from "./qbrDeckRefresh";
import type {
  DocumentAnalysisResult,
  ParsedAnalysisDocument,
  PublicDocumentAnalysisJob,
} from "@shared/documentAnalysis";

type DbJob = {
  id: string; config_id: string; status: string; phase: string;
  progress_percent: number; error_message: string | null; retryable: boolean;
  payload: any; checkpoints: any; result: any;
  retained_response?: any;
  attempt?: number;
};

export class DocumentAnalysisConflictError extends Error {
  status = 409;
  statusCode = 409;
}

export interface DocumentAnalysisDependencies {
  analyzeUploadedDocuments: typeof analyzeUploadedDocuments;
  extractGroundedFacts: typeof extractGroundedFacts;
  getGroundedFacts: typeof getGroundedFacts;
  carryOverDeckFacts: typeof carryOverDeckFacts;
  saveGroundedFacts: typeof saveGroundedFacts;
  isQbrStyleDeck: typeof isQbrStyleDeck;
  refreshQbrDeckFacts: typeof refreshQbrDeckFacts;
  applyWhiteLabel: typeof applyWhiteLabel;
}

const defaultDependencies: DocumentAnalysisDependencies = {
  analyzeUploadedDocuments, extractGroundedFacts, getGroundedFacts,
  carryOverDeckFacts, saveGroundedFacts, isQbrStyleDeck,
  refreshQbrDeckFacts, applyWhiteLabel,
};
let dependencies = defaultDependencies;
const applyingConfigs = new Set<string>();

/** The same non-throwing reapply contract formerly embedded in routes.ts. */
export async function safeAutoReapply(configId: string): Promise<{ reapplied: boolean; error?: string }> {
  if (applyingConfigs.has(configId)) {
    return { reapplied: false, error: "Apply already in progress" };
  }
  applyingConfigs.add(configId);
  try {
    await dependencies.applyWhiteLabel(configId);
    return { reapplied: true };
  } catch (error: any) {
    return { reapplied: false, error: error.message };
  } finally {
    applyingConfigs.delete(configId);
  }
}

/** Test-only injection: avoids paid provider calls while exercising persistence. */
export function setDocumentAnalysisDependenciesForTests(
  overrides?: Partial<DocumentAnalysisDependencies>,
) {
  dependencies = { ...defaultDependencies, ...overrides };
}

function publicJob(row: DbJob): PublicDocumentAnalysisJob {
  return {
    id: row.id,
    configId: row.config_id,
    status: row.status as PublicDocumentAnalysisJob["status"],
    phase: row.phase,
    progressPercent: row.progress_percent,
    errorMessage: row.error_message,
    retryable: row.retryable,
    ...(row.result ? { result: row.result as DocumentAnalysisResult } : {}),
  };
}

function fingerprint(docs: Array<{ id?: string; filename: string; text: string }>, triggerReapply: boolean) {
  // The fingerprint describes the complete resulting saved source set, not
  // merely this request. Thus delete/re-add and intervening uploads cannot
  // incorrectly return an old completed analysis.
  return createHash("sha256").update(JSON.stringify({
    triggerReapply,
    documents: docs.map(d => ({ id: d.id || null, filename: d.filename, text: d.text })),
  })).digest("hex");
}

function sameDocumentSnapshot(
  first: Array<{ filename: string; text: string }>,
  second: Array<{ filename: string; text: string }>,
): boolean {
  return first.length === second.length &&
    documentSnapshotHash(first) === documentSnapshotHash(second);
}

function groundedFactsMatchSnapshot(
  facts: any,
  docs: Array<{ filename: string; text: string }>,
  currentUploads: Array<{ filename: string; uploaded_at: Date | string }>,
): boolean {
  if (!facts || !Array.isArray(facts.documents) || typeof facts.extractedAt !== "string") return false;
  const names = (values: string[]) => [...values].sort();
  if (JSON.stringify(names(facts.documents)) !== JSON.stringify(names(docs.map(doc => doc.filename)))) {
    return false;
  }
  const currentSnapshotHash = documentSnapshotHash(docs);
  if (typeof facts.documentSnapshotHash === "string") {
    return facts.documentSnapshotHash === currentSnapshotHash;
  }

  // Older grounded-facts rows predate content hashes. Normal upload/replacement
  // routes always advance uploaded_at, so the matching file list plus a fresh
  // extraction timestamp is the compatibility check for those existing rows.
  const extractedAt = Date.parse(facts.extractedAt);
  const uploadTimes = currentUploads.map(doc =>
    Date.parse(doc.uploaded_at instanceof Date ? doc.uploaded_at.toISOString() : String(doc.uploaded_at)),
  );
  if (!Number.isFinite(extractedAt) || uploadTimes.some(value => !Number.isFinite(value))) return false;
  return extractedAt >= Math.max(...uploadTimes);
}

async function proposedFingerprint(client: PoolClient, configId: string,
  incoming: ParsedAnalysisDocument[], triggerReapply: boolean) {
  const saved = (await client.query(
    "SELECT id,filename,text FROM uploaded_document_files WHERE config_id=$1 ORDER BY uploaded_at,id",
    [configId],
  )).rows as Array<{ id: string; filename: string; text: string }>;
  const complete: Array<{ id?: string; filename: string; text: string }> = [...saved];
  for (const doc of incoming) {
    if (!complete.some(d => d.filename === doc.filename && d.text === doc.text)) {
      complete.push({ filename: doc.filename, text: doc.text });
    }
  }
  return fingerprint(complete, triggerReapply);
}

let bootstrapPromise: Promise<void> | undefined;
export function bootstrapDocumentAnalysisJobs(): Promise<void> {
  // Recovery is deliberately once per process. Calling an API while a healthy
  // worker is in a long provider call must never relabel that live job stale.
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = (async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS document_analysis_jobs (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
      config_id varchar NOT NULL,
      input_fingerprint text NOT NULL,
      status text NOT NULL DEFAULT 'queued',
      phase text NOT NULL DEFAULT 'queued',
      progress_percent integer NOT NULL DEFAULT 0,
      error_message text,
      retryable boolean NOT NULL DEFAULT false,
      payload jsonb NOT NULL,
      checkpoints jsonb NOT NULL DEFAULT '{}'::jsonb,
      result jsonb,
      attempt integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      started_at timestamp,
      completed_at timestamp,
      CONSTRAINT document_analysis_jobs_config_fingerprint_uq UNIQUE(config_id, input_fingerprint)
    )
  `);
  await pool.query("ALTER TABLE document_analysis_jobs ADD COLUMN IF NOT EXISTS retained_response jsonb");
  // Recover only rows whose config lock is actually orphaned. Another healthy
  // process keeps its session lock for the whole provider call.
  await recoverInterruptedDocumentAnalysisJobs();
  })();
  return bootstrapPromise;
}

export async function recoverInterruptedDocumentAnalysisJobs(): Promise<void> {
  const running = await pool.query("SELECT id,config_id FROM document_analysis_jobs WHERE status='running'");
  for (const row of running.rows) {
    const recoveryClient = await pool.connect();
    try {
      const lock = await recoveryClient.query(
        "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
        [`document-analysis:${row.config_id}`],
      );
      if (!lock.rows[0]?.locked) continue;
      await recoveryClient.query(`
        UPDATE document_analysis_jobs
           SET status='failed', retryable=true, updated_at=now(),
               error_message=concat(
                 'Worker restarted during phase "', phase,
                 '". This stage may have reached its provider before interruption; explicit retry may repeat it. Completed checkpoints will be reused.'
               )
         WHERE id=$1 AND status='running'`, [row.id]);
      await recoveryClient.query("SELECT pg_advisory_unlock(hashtext($1))", [`document-analysis:${row.config_id}`]);
    } finally {
      recoveryClient.release();
    }
  }
}

export async function submitDocumentAnalysis(
  configId: string,
  newlyParsed: ParsedAnalysisDocument[] = [],
  triggerReapply = false,
): Promise<PublicDocumentAnalysisJob> {
  await bootstrapDocumentAnalysisJobs();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const lock = await client.query("SELECT pg_try_advisory_xact_lock(hashtext($1)) AS locked", [`document-analysis:${configId}`]);
    if (!lock.rows[0]?.locked) {
      // The worker owns this config's session lock. Reads are still safe, and
      // this avoids making an upload/poll request wait for a provider call.
      await client.query("ROLLBACK");
      // A competing submit may hold the lock before its row is visible. Poll
      // briefly; never wait on the advisory lock held by a long-running worker.
      for (let attempt = 0; attempt < 50; attempt++) {
        const fp = await proposedFingerprint(client, configId, newlyParsed, triggerReapply);
        const existing = await client.query(
          "SELECT * FROM document_analysis_jobs WHERE config_id=$1 AND input_fingerprint=$2",
          [configId, fp],
        );
        if (existing.rows[0]) return publicJob(existing.rows[0]);
        const active = await client.query(
          "SELECT * FROM document_analysis_jobs WHERE config_id=$1 AND status IN ('queued','running') LIMIT 1",
          [configId],
        );
        if (active.rows[0]) {
          throw new DocumentAnalysisConflictError(
            "A different document analysis is already active for this company.",
          );
        }
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw new DocumentAnalysisConflictError(
        "A different document analysis is already active for this company.",
      );
    }
    const active = await client.query(
      "SELECT * FROM document_analysis_jobs WHERE config_id=$1 AND status IN ('queued','running') LIMIT 1",
      [configId],
    );
    if (active.rows[0]) {
      // Same-request idempotency while queued (before the worker's session
      // lock) is determined from the immutable submitted payload.
      const prior = active.rows[0].payload || {};
      if (prior.triggerReapply === triggerReapply
        && JSON.stringify(prior.newlyParsed || []) === JSON.stringify(newlyParsed)) {
        await client.query("COMMIT");
        return publicJob(active.rows[0]);
      }
      throw new DocumentAnalysisConflictError(
        "A different document analysis is already active for this company.",
      );
    }
    const config = await client.query("SELECT id FROM white_label_configs WHERE id=$1", [configId]);
    if (!config.rows[0]) throw Object.assign(new Error("Company setup was not found."), { status: 404 });

    for (const doc of newlyParsed) {
      await client.query(`
        INSERT INTO uploaded_document_files(config_id, filename, text, file_size, page_count)
        SELECT $1::varchar,$2::text,$3::text,$4::integer,$5::integer
        WHERE NOT EXISTS (
          SELECT 1 FROM uploaded_document_files
           WHERE config_id=$1 AND filename=$2 AND text=$3
        )`, [configId, doc.filename, doc.text, doc.fileSize, doc.pageCount ?? null]);
    }
    const inputFingerprint = await proposedFingerprint(client, configId, [], triggerReapply);
    const duplicate = await client.query(
      "SELECT * FROM document_analysis_jobs WHERE config_id=$1 AND input_fingerprint=$2",
      [configId, inputFingerprint],
    );
    if (duplicate.rows[0]) {
      await client.query("COMMIT");
      return publicJob(duplicate.rows[0]);
    }
    const sourceDocuments = (await client.query(
      "SELECT filename,text FROM uploaded_document_files WHERE config_id=$1 ORDER BY uploaded_at,id",
      [configId],
    )).rows;
    const inserted = await client.query(`
      INSERT INTO document_analysis_jobs(config_id,input_fingerprint,payload)
      VALUES($1,$2,$3::jsonb) RETURNING *
    `, [configId, inputFingerprint, JSON.stringify({ newlyParsed, triggerReapply, sourceDocuments })]);
    await client.query("COMMIT");
    return publicJob(inserted.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getDocumentAnalysisJob(configId: string): Promise<PublicDocumentAnalysisJob | null> {
  await bootstrapDocumentAnalysisJobs();
  const found = await pool.query(
    "SELECT * FROM document_analysis_jobs WHERE config_id=$1 ORDER BY created_at DESC LIMIT 1",
    [configId],
  );
  return found.rows[0] ? publicJob(found.rows[0]) : null;
}

export async function retryDocumentAnalysis(
  configId: string,
  options: { maxGroundingWindows?: number } = {},
): Promise<PublicDocumentAnalysisJob> {
  if (options.maxGroundingWindows !== undefined
    && (!Number.isInteger(options.maxGroundingWindows)
      || options.maxGroundingWindows < 1
      || options.maxGroundingWindows > 100)) {
    throw Object.assign(new Error("Grounding window limit must be an integer from 1 to 100."), { status: 400 });
  }
  await bootstrapDocumentAnalysisJobs();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const lock = await client.query(
      "SELECT pg_try_advisory_xact_lock(hashtext($1)) AS locked",
      [`document-analysis:${configId}`],
    );
    if (!lock.rows[0]?.locked) {
      await client.query("ROLLBACK");
      const active = await client.query(
        "SELECT * FROM document_analysis_jobs WHERE config_id=$1 AND status IN ('queued','running') ORDER BY created_at DESC LIMIT 1",
        [configId],
      );
      if (active.rows[0]) return publicJob(active.rows[0]);
      throw new DocumentAnalysisConflictError("Document analysis is currently locked; retry shortly.");
    }
    const found = await client.query(
      "SELECT * FROM document_analysis_jobs WHERE config_id=$1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
      [configId],
    );
    if (!found.rows[0]) throw Object.assign(new Error("No document analysis job exists."), { status: 404 });
    if (found.rows[0].status !== "failed" || !found.rows[0].retryable) {
      throw new DocumentAnalysisConflictError("Only a retryable failed document analysis can be retried.");
    }
    const updated = await client.query(`
      UPDATE document_analysis_jobs SET status='queued', phase='queued',
        progress_percent=0, error_message=NULL, retryable=false,
        payload=CASE WHEN $2::integer IS NULL THEN payload
          ELSE jsonb_set(payload, '{maxGroundingWindows}', to_jsonb($2::integer), true) END,
        attempt=attempt+1, updated_at=now()
      WHERE id=$1 RETURNING *
    `, [found.rows[0].id, options.maxGroundingWindows ?? null]);
    await client.query("COMMIT");
    return publicJob(updated.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Call before config/document mutation; throws an HTTP-friendly 409. */
export async function guardDocumentMutation(configId: string): Promise<void> {
  const release = await acquireDocumentMutationGuard(configId);
  await release();
}

/**
 * Holds the same per-config session lock used by the worker for an entire
 * mutation. Routes with multi-statement deletes should release in `finally`.
 */
export async function acquireDocumentMutationGuard(configId: string): Promise<() => Promise<void>> {
  await bootstrapDocumentAnalysisJobs();
  const client = await pool.connect();
  const lock = await client.query(
    "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
    [`document-analysis:${configId}`],
  );
  if (!lock.rows[0]?.locked) {
    client.release();
    throw new DocumentAnalysisConflictError(
      "Documents cannot be changed while document analysis is active.",
    );
  }
  const active = await client.query(
    "SELECT 1 FROM document_analysis_jobs WHERE config_id=$1 AND status IN ('queued','running') LIMIT 1",
    [configId],
  );
  if (active.rows[0]) {
    await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`document-analysis:${configId}`]);
    client.release();
    throw new DocumentAnalysisConflictError(
      "Documents cannot be changed while document analysis is active.",
    );
  }
  let released = false;
  return async () => {
    if (released) return;
    released = true;
    await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`document-analysis:${configId}`])
      .finally(() => client.release());
  };
}

async function patchJob(id: string, patch: {
  phase?: string; progress?: number; checkpoints?: any; result?: any;
}) {
  await pool.query(`UPDATE document_analysis_jobs SET
    phase=COALESCE($2,phase), progress_percent=COALESCE($3,progress_percent),
    checkpoints=COALESCE($4::jsonb,checkpoints), result=COALESCE($5::jsonb,result),
    updated_at=now() WHERE id=$1`, [
    id, patch.phase ?? null, patch.progress ?? null,
    patch.checkpoints ? JSON.stringify(patch.checkpoints) : null,
    patch.result ? JSON.stringify(patch.result) : null,
  ]);
}

async function runClaimedJob(row: DbJob): Promise<void> {
  const payload = row.payload as {
    newlyParsed: ParsedAnalysisDocument[];
    triggerReapply: boolean;
    sourceDocuments?: Array<{ filename: string; text: string }>;
    maxGroundingWindows?: number;
  };
  const cp = { ...(row.checkpoints || {}) };
  const configResult = await pool.query("SELECT * FROM white_label_configs WHERE id=$1", [row.config_id]);
  const config = configResult.rows[0];
  if (!config) throw new Error("Company setup was deleted.");
  const filesResult = await pool.query(
    "SELECT filename,text,uploaded_at FROM uploaded_document_files WHERE config_id=$1 ORDER BY uploaded_at,id",
    [row.config_id],
  );
  const currentUploads = filesResult.rows as Array<{
    filename: string;
    text: string;
    uploaded_at: Date | string;
  }>;
  // A job owns an immutable source snapshot. Explicit retry must never analyze
  // a later upload (or silently omit a source deleted outside guarded routes).
  const docs = payload.sourceDocuments
    || currentUploads;

  if (!cp.groundedFacts) {
    await patchJob(row.id, { phase: "extracting-grounded-facts", progress: 10 });
    const previous = await dependencies.getGroundedFacts(row.config_id);
    const snapshotIsCurrent = sameDocumentSnapshot(docs, currentUploads);
    if (previous && snapshotIsCurrent && groundedFactsMatchSnapshot(previous, docs, currentUploads)) {
      const snapshotHash = documentSnapshotHash(docs);
      cp.groundedFacts = { ...previous, documentSnapshotHash: snapshotHash };
      // Upgrade legacy rows without repeating extraction; subsequent retries
      // can then require an exact content-hash match.
      cp.groundingSaved = previous.documentSnapshotHash === snapshotHash;
      console.log(`[DocumentAnalysis] Reusing grounded facts for the unchanged ${docs.length}-document snapshot`);
      await patchJob(row.id, { checkpoints: cp, progress: 65 });
    } else {
      cp.groundWindows ||= {};
      // documentGrounding's optional checkpoint contract is intentionally
      // duck-typed until older deployments have picked up that third argument.
      // Each save is a jsonb_set update rather than a read/replace write, so
      // concurrently settled extraction windows cannot overwrite one another.
      const groundingOptions = {
        loadCheckpoint: async (key: string) => cp.groundWindows?.[key],
        saveCheckpoint: async (key: string, value: unknown) => {
          cp.groundWindows[key] = value;
          await pool.query(`UPDATE document_analysis_jobs SET checkpoints =
            jsonb_set(
              COALESCE(checkpoints, '{}'::jsonb),
              '{groundWindows}',
              COALESCE(checkpoints->'groundWindows', '{}'::jsonb)
                || jsonb_build_object($2::text, $3::jsonb),
              true
            ),
            updated_at=now() WHERE id=$1`, [row.id, key, JSON.stringify(value)]);
        },
        onProgress: async (completed: number, total: number) => {
          await patchJob(row.id, {
            phase: "extracting-grounded-facts",
            progress: 10 + Math.floor((total ? completed / total : 1) * 50),
          });
        },
      };
      cp.groundedFacts = await dependencies.extractGroundedFacts(
        config.company_name,
        docs,
        groundingOptions,
        payload.maxGroundingWindows ? { maxWindows: payload.maxGroundingWindows } : undefined,
      );
      dependencies.carryOverDeckFacts(previous, cp.groundedFacts);
      // Persist the expensive extraction before its DB save. A retry can safely
      // repeat only saveGroundedFacts if that write was the point of failure.
      await patchJob(row.id, { checkpoints: cp, progress: 65 });
    }
  }
  if (!cp.groundingSaved) {
    await patchJob(row.id, { phase: "saving-grounded-facts", progress: 68 });
    await dependencies.saveGroundedFacts(row.config_id, cp.groundedFacts);
    cp.groundingSaved = true;
    await patchJob(row.id, { checkpoints: cp });
  }
  if (!cp.analysis) {
    await patchJob(row.id, { phase: "analyzing", progress: 74 });
    const existing = JSON.parse(config.ai_research_data || "{}");
    cp.analysis = await dependencies.analyzeUploadedDocuments(
      config.company_name, existing, docs, cp.groundedFacts,
      {
        retained: row.retained_response ?? undefined,
        allowPaidRetry: (row.attempt ?? 0) > 0,
        save: async response => {
          const saved = await pool.query(`UPDATE document_analysis_jobs
            SET retained_response=$3::jsonb, updated_at=now()
            WHERE id=$1 AND config_id=$2 AND status='running'`,
          [row.id, row.config_id, JSON.stringify(response)]);
          if (saved.rowCount !== 1) throw new Error("Response retention failed.");
        },
      },
    );
    if (!cp.analysis.updatedResearch || !Array.isArray(cp.analysis.updatedResearch.divisions)
      || !Array.isArray(cp.analysis.updatedResearch.projects)) {
      throw new Error("The report analysis did not return a complete company structure.");
    }
    cp.analysis.updatedResearch.companyName = config.company_name;
    await patchJob(row.id, { checkpoints: cp, progress: 82 });
  }
  // Validated checkpoint is durable now; raw content is no longer needed.
  await pool.query("UPDATE document_analysis_jobs SET retained_response=NULL WHERE id=$1", [row.id]);
  if (!cp.researchSaved) {
    await patchJob(row.id, { phase: "saving-research", progress: 84 });
    await pool.query(`UPDATE white_label_configs SET ai_research_data=$2,
      status=CASE WHEN status='document-draft' THEN 'researched' ELSE status END,
      uploaded_documents=$3, updated_at=now() WHERE id=$1`, [
      row.config_id, JSON.stringify(cp.analysis.updatedResearch),
      JSON.stringify(docs.map(d => d.filename)),
    ]);
    cp.researchSaved = true;
    await patchJob(row.id, { checkpoints: cp });
  }
  if (!cp.qbrComplete) {
    await patchJob(row.id, { phase: "refreshing-qbr", progress: 88 });
    for (const doc of payload.newlyParsed) {
      if (!doc.slides?.length || !dependencies.isQbrStyleDeck(doc.filename, doc.text)) continue;
      try {
        cp.qbrRefresh = await dependencies.refreshQbrDeckFacts(
          row.config_id, doc.filename, doc.slides as any, config.company_name,
        );
      } catch (error: any) {
        cp.qbrRefresh = { refreshed: false, reason: error.message };
      }
    }
    cp.qbrComplete = true;
    await patchJob(row.id, { checkpoints: cp });
  }
  if (!cp.reapplyComplete) {
    await patchJob(row.id, { phase: "reapplying", progress: 94 });
    if (config.applied_at && payload.triggerReapply) {
      try {
        cp.reapplyResult = await safeAutoReapply(row.config_id);
      } catch (error: any) {
        cp.reapplyResult = { reapplied: false, error: error.message };
      }
    } else if (config.applied_at) {
      cp.reapplyResult = { reapplied: false, skipped: "auto-reapply disabled — pass triggerReapply:true or use the admin Re-run Research button" };
    }
    cp.reapplyComplete = true;
    await patchJob(row.id, { checkpoints: cp });
  }
  const result: DocumentAnalysisResult = {
    updatedResearch: cp.analysis.updatedResearch,
    newQuestions: cp.analysis.newQuestions,
    groundedFacts: cp.groundedFacts,
    qbrRefresh: cp.qbrRefresh,
    reapplyResult: cp.reapplyResult,
    uploadedFiles: docs.map(d => d.filename),
    totalFileCount: docs.length,
  };
  await pool.query(`UPDATE document_analysis_jobs SET status='completed',
    phase='completed', progress_percent=100, retryable=false, result=$2::jsonb,
    completed_at=now(), updated_at=now() WHERE id=$1`, [row.id, JSON.stringify(result)]);
}

let workerTimer: NodeJS.Timeout | undefined;
let polling = false;

async function pollOnce() {
  if (polling) return;
  polling = true;
  let client: PoolClient | undefined;
  let row: DbJob | undefined;
  try {
    const queued = await pool.query(
      "SELECT * FROM document_analysis_jobs WHERE status='queued' ORDER BY created_at LIMIT 1",
    );
    row = queued.rows[0];
    if (!row) return;
    const lockClient = await pool.connect();
    client = lockClient;
    const lock = await lockClient.query(
      "SELECT pg_try_advisory_lock(hashtext($1)) AS locked",
      [`document-analysis:${row.config_id}`],
    );
    if (!lock.rows[0]?.locked) return;
    const claimed = await lockClient.query(`UPDATE document_analysis_jobs SET
      status='running', phase='starting', started_at=now(), updated_at=now()
      WHERE id=$1 AND status='queued' RETURNING *`, [row.id]);
    if (!claimed.rows[0]) return;
    const claimedRow = claimed.rows[0] as DbJob;
    row = claimedRow;
    await runClaimedJob(claimedRow);
  } catch (error: any) {
    if (row) {
      await pool.query(`UPDATE document_analysis_jobs SET status='failed',
        retryable=true, error_message=$2, updated_at=now() WHERE id=$1`,
      [row.id, error?.message || String(error)]).catch(console.error);
    } else {
      console.error("[DocumentAnalysis] worker poll failed:", error);
    }
  } finally {
    const releaseClient = client;
    if (releaseClient && row) {
      await releaseClient.query("SELECT pg_advisory_unlock(hashtext($1))", [`document-analysis:${row.config_id}`]).catch(() => {});
    }
    releaseClient?.release();
    polling = false;
  }
}

export async function startDocumentAnalysisWorker(): Promise<void> {
  if (workerTimer) return;
  await bootstrapDocumentAnalysisJobs();
  // Private job storage only: never returned by publicJob or any raw endpoint.
  // Expire failed responses even when nobody opens/retries their job.
  const cleanup = () => expireRetainedAnalysisResponses().catch(() => {
    console.error("[DocumentAnalysis] Response retention cleanup failed");
  });
  await cleanup();
  const retentionTimer = setInterval(() => void cleanup(), 60 * 60 * 1000);
  retentionTimer.unref();
  workerTimer = setInterval(() => void pollOnce(), 1000);
  workerTimer.unref();
  void pollOnce();
}

export async function expireRetainedAnalysisResponses(): Promise<void> {
  await pool.query(`UPDATE document_analysis_jobs
    SET retained_response=NULL WHERE retained_response IS NOT NULL
    AND ((retained_response->>'retainedAt')::timestamptz < $1
      OR NOT EXISTS (SELECT 1 FROM white_label_configs c WHERE c.id=config_id))`,
  [new Date(Date.now() - RESPONSE_RETENTION_MS)]);
}
export async function runDocumentAnalysisWorkerOnceForTests(): Promise<void> {
  await pollOnce();
}
