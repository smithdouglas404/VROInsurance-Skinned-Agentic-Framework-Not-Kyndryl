import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// This intentionally uses injected implementations: it validates queue
// durability/checkpoint behavior without ever invoking a paid provider.
import { pool } from "../server/db";
import {
  bootstrapDocumentAnalysisJobs,
  getDocumentAnalysisJob,
  recoverInterruptedDocumentAnalysisJobs,
  retryDocumentAnalysis,
  runDocumentAnalysisWorkerOnceForTests,
  setDocumentAnalysisDependenciesForTests,
  submitDocumentAnalysis,
} from "../server/documentAnalysisJobs";

const canUseDb = Boolean(process.env.DATABASE_URL);
const ids: string[] = [];
after(async () => {
  if (!canUseDb) return;
  for (const id of ids) {
    await pool.query("DELETE FROM document_analysis_jobs WHERE config_id=$1", [id]);
    await pool.query("DELETE FROM uploaded_document_files WHERE config_id=$1", [id]);
    await pool.query("DELETE FROM white_label_configs WHERE id=$1", [id]);
  }
  await pool.end();
});

async function config() {
  const id = randomUUID();
  ids.push(id);
  await pool.query("INSERT INTO white_label_configs(id, company_name, status) VALUES($1,$2,'document-draft')", [id, "Queue Test Co"]);
  return id;
}

test("duplicate concurrent submits coalesce and worker does not repeat analysis", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  let calls = 0;
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async () => {
      calls++;
      return { updatedResearch: { divisions: [], projects: [] }, newQuestions: [] };
    },
    extractGroundedFacts: async () => ({ executives: [], financialKpis: [], policies: [], climateMetrics: [], enterpriseRisks: [] } as any),
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
  });
  const id = await config();
  const input = [{ filename: "a.pdf", text: "source", fileSize: 1 }];
  const [a, b] = await Promise.all([submitDocumentAnalysis(id, input), submitDocumentAnalysis(id, input)]);
  assert.equal(a.id, b.id);
  await runDocumentAnalysisWorkerOnceForTests();
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal(calls, 1);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
});

test("grounding failure is retryable and reuses completed analysis checkpoint", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  let analysisCalls = 0;
  let failGrounding = true;
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async () => ({ updatedResearch: (analysisCalls++, { divisions: [], projects: [] }), newQuestions: [] }),
    extractGroundedFacts: async () => {
      if (failGrounding) throw new Error("grounding unavailable");
      return { executives: [], financialKpis: [], policies: [], climateMetrics: [], enterpriseRisks: [] } as any;
    },
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
  });
  const id = await config();
  await submitDocumentAnalysis(id, [{ filename: "a.pdf", text: "source", fileSize: 1 }]);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal((await getDocumentAnalysisJob(id))?.status, "failed");
  failGrounding = false;
  await retryDocumentAnalysis(id);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal(analysisCalls, 1);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
});

test("poll disconnect does not abandon or duplicate an in-flight provider call", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  let calls = 0;
  let release!: () => void;
  const providerGate = new Promise<void>(resolve => { release = resolve; });
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async () => {
      calls++;
      await providerGate;
      return { updatedResearch: { divisions: [], projects: [] }, newQuestions: [] };
    },
    extractGroundedFacts: async () => ({ executives: [], financialKpis: [], policies: [], climateMetrics: [], enterpriseRisks: [] } as any),
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
  });
  const id = await config();
  const submitted = await submitDocumentAnalysis(id, [{ filename: "held.pdf", text: "held", fileSize: 4 }]);
  // This models an HTTP request starting work and its socket disappearing: the
  // caller drops its promise, while the process-owned worker remains alive.
  const detachedWorker = runDocumentAnalysisWorkerOnceForTests();
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal((await getDocumentAnalysisJob(id))?.id, submitted.id);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "running");
  release();
  await detachedWorker;
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal(calls, 1);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
});

test("provider timeout failure is visible and retryable", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async () => {
      throw new Error("provider deadline exceeded");
    },
  });
  const id = await config();
  await submitDocumentAnalysis(id, [{ filename: "timeout.pdf", text: "source", fileSize: 6 }]);
  await runDocumentAnalysisWorkerOnceForTests();
  const job = await getDocumentAnalysisJob(id);
  assert.equal(job?.status, "failed");
  assert.equal(job?.retryable, true);
  assert.match(job?.errorMessage || "", /deadline exceeded/);
});

test("restart recovery only claims an orphaned running config", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  const id = await config();
  await pool.query(`INSERT INTO document_analysis_jobs
    (config_id,input_fingerprint,status,phase,payload)
    VALUES($1,$2,'running','analyzing','{}'::jsonb)`, [id, randomUUID()]);
  await recoverInterruptedDocumentAnalysisJobs();
  const job = await getDocumentAnalysisJob(id);
  assert.equal(job?.status, "failed");
  assert.equal(job?.retryable, true);
  assert.match(job?.errorMessage || "", /explicit retry may repeat/);
});

test("failed retry retains its immutable source snapshot", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  const seen: string[][] = [];
  let fail = true;
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async (_company, _research, docs) => {
      seen.push(docs.map(d => d.text));
      if (fail) throw new Error("temporary analysis failure");
      return { updatedResearch: { divisions: [], projects: [] }, newQuestions: [] };
    },
    extractGroundedFacts: async () => ({ executives: [], financialKpis: [], policies: [], climateMetrics: [], enterpriseRisks: [] } as any),
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
  });
  const id = await config();
  await submitDocumentAnalysis(id, [{ filename: "original.pdf", text: "original", fileSize: 8 }]);
  await runDocumentAnalysisWorkerOnceForTests();
  // Simulate an out-of-band mutation that bypassed route guards.
  await pool.query("DELETE FROM uploaded_document_files WHERE config_id=$1", [id]);
  await pool.query(`INSERT INTO uploaded_document_files(config_id,filename,text,file_size)
    VALUES($1,'later.pdf','later',5)`, [id]);
  fail = false;
  await retryDocumentAnalysis(id);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.deepEqual(seen, [["original"], ["original"]]);
});

test("delete and re-add creates a new snapshot rather than returning stale completion", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async () => ({ updatedResearch: { divisions: [], projects: [] }, newQuestions: [] }),
    extractGroundedFacts: async () => ({ executives: [], financialKpis: [], policies: [], climateMetrics: [], enterpriseRisks: [] } as any),
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
  });
  const id = await config();
  const doc = { filename: "same.pdf", text: "same source", fileSize: 11 };
  const first = await submitDocumentAnalysis(id, [doc]);
  await runDocumentAnalysisWorkerOnceForTests();
  await pool.query("DELETE FROM uploaded_document_files WHERE config_id=$1", [id]);
  const second = await submitDocumentAnalysis(id, [doc]);
  assert.notEqual(second.id, first.id);
});