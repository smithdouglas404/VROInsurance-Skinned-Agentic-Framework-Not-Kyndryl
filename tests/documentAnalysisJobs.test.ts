import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { validDocumentResearch, nonemptyDocumentResearch } from "./fixtures/documentAnalysisResearch";

// This intentionally uses injected implementations: it validates queue
// durability/checkpoint behavior without ever invoking a paid provider.
import { pool } from "../server/db";
import { documentSnapshotHash } from "../server/documentGrounding";
import { analyzeUploadedDocuments } from "../server/whiteLabelWizard";
import { expireRetainedAnalysisResponses } from "../server/documentAnalysisJobs";
import { type RetainedAnalysisResponse, RESPONSE_RETENTION_MS } from "../server/documentAnalysisResponse";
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

test("analysis checkpoint failure retains raw response; explicit retry recovers without provider", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  const id = await config();
  let providerCalls = 0;
  const raw: RetainedAnalysisResponse = {
    version: 1, complete: true, overflow: false, finishReason: "stop",
    retainedAt: new Date().toISOString(),
    text: "```json\n" + JSON.stringify({ updatedResearch: nonemptyDocumentResearch }) + "\n```",
  };
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async (...args) => {
      if (args[4]?.retained) return analyzeUploadedDocuments(...args);
      providerCalls++;
      await args[4]!.save(raw);
      return { updatedResearch: { divisions: [], projects: [] } as any, newQuestions: [] };
    },
    extractGroundedFacts: async () => ({ executives: [], financialKpis: [], policies: [], climateMetrics: [], enterpriseRisks: [] }) as any,
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
  });
  await submitDocumentAnalysis(id, [{ filename: "retention.pdf", text: "private source", fileSize: 1 }]);
  const originalQuery = pool.query.bind(pool);
  let failed = false;
  (pool as any).query = (...args: any[]) => {
    if (!failed && typeof args[0] === "string" && args[0].includes("checkpoints=COALESCE")
        && args[1]?.[3]?.includes('"analysis"')) {
      failed = true;
      return Promise.reject(new Error("checkpoint unavailable"));
    }
    return (originalQuery as any)(...args);
  };
  try { await runDocumentAnalysisWorkerOnceForTests(); }
  finally { (pool as any).query = originalQuery; }
  assert.equal(failed, true);
  const job = await getDocumentAnalysisJob(id);
  assert.equal(job?.status, "failed");
  assert.ok(!JSON.stringify(job).includes("retained_response"));
  assert.ok(!JSON.stringify(job).includes("private source"));
  assert.equal((await pool.query("SELECT retained_response FROM document_analysis_jobs WHERE config_id=$1", [id])).rows[0].retained_response.text, raw.text);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal(providerCalls, 1, "polling a failure must not restart paid work");
  await retryDocumentAnalysis(id);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
  assert.equal(providerCalls, 1);
  assert.equal((await pool.query("SELECT retained_response FROM document_analysis_jobs WHERE config_id=$1", [id])).rows[0].retained_response, null);
  // Expiry applies to failed jobs, independently of reads/retries.
  await pool.query("UPDATE document_analysis_jobs SET retained_response=$2::jsonb WHERE config_id=$1",
    [id, JSON.stringify({ ...raw, retainedAt: new Date(Date.now() - RESPONSE_RETENTION_MS - 1000).toISOString() })]);
  await expireRetainedAnalysisResponses();
  assert.equal((await pool.query("SELECT retained_response FROM document_analysis_jobs WHERE config_id=$1", [id])).rows[0].retained_response, null);
  setDocumentAnalysisDependenciesForTests();
});

test("truncated response stays failed until explicit retry authorizes a new call", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  const id = await config();
  let providerCalls = 0;
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async (...args) => {
      providerCalls++;
      if (providerCalls === 1) {
        assert.equal(args[4]?.allowPaidRetry, false);
        await args[4]!.save({
          version: 1, text: '{"updatedResearch":', complete: false, overflow: false,
          finishReason: "length", retainedAt: new Date().toISOString(),
        });
        throw new Error("Incomplete response. Explicit retry required.");
      }
      assert.equal(args[4]?.allowPaidRetry, true);
      assert.equal(args[4]?.retained?.finishReason, "length");
      return { updatedResearch: validDocumentResearch as any, newQuestions: [] };
    },
    extractGroundedFacts: async () => ({ executives: [], financialKpis: [], policies: [], climateMetrics: [], enterpriseRisks: [] }) as any,
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
  });
  await submitDocumentAnalysis(id, [{ filename: "truncated.pdf", text: "source", fileSize: 1 }]);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal((await getDocumentAnalysisJob(id))?.status, "failed");
  await runDocumentAnalysisWorkerOnceForTests();
  await submitDocumentAnalysis(id);
  assert.equal(providerCalls, 1);
  await retryDocumentAnalysis(id);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal(providerCalls, 2);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
  setDocumentAnalysisDependenciesForTests();
});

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

test("grounding checkpoints survive failure and are reused on retry", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  const id = await config();
  const key = "profile:v2:0";
  let providerCalls = 0;
  let receivedMaxWindows: number | undefined;
  const facts = {
    source: "a.pdf",
    extractedAt: new Date().toISOString(),
    documents: ["a.pdf"],
    executives: [],
    companyFacts: {},
    financialKpis: [],
    climateMetrics: [],
    policies: [],
    capabilities: [],
    challenges: [],
    externalInfluences: [],
    enterpriseRisks: [],
    executiveQuotes: [],
  } as any;
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async () => ({
      updatedResearch: { divisions: [], projects: [] },
      newQuestions: [],
    }),
    extractGroundedFacts: async (_company, _docs, checkpoints, options) => {
      receivedMaxWindows = options?.maxWindows;
      const saved = await checkpoints?.loadCheckpoint(key);
      if (saved !== undefined) return facts;
      providerCalls++;
      await checkpoints?.saveCheckpoint(key, { completed: true });
      throw new Error("simulated later-window schema failure");
    },
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
  });

  await submitDocumentAnalysis(id, [{ filename: "a.pdf", text: "source", fileSize: 1 }]);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal((await getDocumentAnalysisJob(id))?.status, "failed");
  const saved = await pool.query(
    "SELECT checkpoints->'groundWindows'->$2::text AS saved FROM document_analysis_jobs WHERE config_id=$1",
    [id, key],
  );
  assert.deepEqual(saved.rows[0]?.saved, { completed: true });

  await retryDocumentAnalysis(id, { maxGroundingWindows: 22 });
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal(providerCalls, 1);
  assert.equal(receivedMaxWindows, 22);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
});

test("retry after report-synthesis parse failure reuses saved grounded facts", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  const id = await config();
  const facts = {
    source: "a.pdf",
    extractedAt: new Date().toISOString(),
    documents: ["a.pdf"],
    executives: [],
    companyFacts: {},
    financialKpis: [],
    climateMetrics: [],
    policies: [],
    capabilities: [],
    challenges: [],
    externalInfluences: [],
    enterpriseRisks: [],
    executiveQuotes: [],
  } as any;
  let extractionCalls = 0;
  let analysisCalls = 0;
  let factSaveCalls = 0;
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async () => {
      analysisCalls++;
      if (analysisCalls === 1) {
        throw new Error("No object generated: could not parse the response.");
      }
      return { updatedResearch: { divisions: [], projects: [] }, newQuestions: [] };
    },
    extractGroundedFacts: async () => {
      extractionCalls++;
      return facts;
    },
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => {
      factSaveCalls++;
    },
  });

  await submitDocumentAnalysis(id, [{ filename: "a.pdf", text: "source", fileSize: 1 }]);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal((await getDocumentAnalysisJob(id))?.status, "failed");

  const failed = await pool.query(
    "SELECT checkpoints FROM document_analysis_jobs WHERE config_id=$1",
    [id],
  );
  assert.equal(failed.rows[0]?.checkpoints?.groundedFacts?.source, "a.pdf");
  assert.equal(failed.rows[0]?.checkpoints?.groundingSaved, true);
  assert.equal(failed.rows[0]?.checkpoints?.analysis, undefined);

  await retryDocumentAnalysis(id);
  await runDocumentAnalysisWorkerOnceForTests();
  assert.equal(extractionCalls, 1);
  assert.equal(factSaveCalls, 1);
  assert.equal(analysisCalls, 2);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
});

test("reuses grounded facts only for the unchanged uploaded-document snapshot", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  const id = await config();
  const facts = {
    source: "a.pdf",
    extractedAt: new Date(Date.now() + 5_000).toISOString(),
    documents: ["a.pdf"],
    documentSnapshotHash: documentSnapshotHash([{ filename: "a.pdf", text: "source" }]),
    executives: [],
    companyFacts: {},
    financialKpis: [],
    climateMetrics: [],
    policies: [],
    capabilities: [],
    challenges: [],
    externalInfluences: [],
    enterpriseRisks: [],
    executiveQuotes: [],
  } as any;
  let extractionCalls = 0;
  let analysisCalls = 0;
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async (_company, _research, _docs, suppliedFacts) => {
      analysisCalls++;
      assert.deepEqual(suppliedFacts, facts);
      return { updatedResearch: { divisions: [], projects: [] }, newQuestions: [] };
    },
    extractGroundedFacts: async () => {
      extractionCalls++;
      throw new Error("should use the matching stored snapshot");
    },
    getGroundedFacts: async () => facts,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => {
      throw new Error("matching stored facts are already persisted");
    },
  });
  await submitDocumentAnalysis(id, [{ filename: "a.pdf", text: "source", fileSize: 1 }]);
  await runDocumentAnalysisWorkerOnceForTests();

  assert.equal(extractionCalls, 0);
  assert.equal(analysisCalls, 1);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
});

test("upgrades legacy grounded facts to a content hash without rescanning", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  const id = await config();
  const legacyFacts = {
    source: "a.pdf",
    extractedAt: new Date(Date.now() + 5_000).toISOString(),
    documents: ["a.pdf"],
    executives: [],
    companyFacts: {},
    financialKpis: [],
    climateMetrics: [],
    policies: [],
    capabilities: [],
    challenges: [],
    externalInfluences: [],
    enterpriseRisks: [],
    executiveQuotes: [],
  } as any;
  const expectedHash = documentSnapshotHash([{ filename: "a.pdf", text: "source" }]);
  let extractionCalls = 0;
  let savedHash: string | undefined;
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async (_company, _research, _docs, suppliedFacts) => {
      assert.equal(suppliedFacts.documentSnapshotHash, expectedHash);
      return { updatedResearch: { divisions: [], projects: [] }, newQuestions: [] };
    },
    extractGroundedFacts: async () => {
      extractionCalls++;
      throw new Error("legacy facts should be reused");
    },
    getGroundedFacts: async () => legacyFacts,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async (_configId, facts) => {
      savedHash = facts.documentSnapshotHash;
    },
  });
  await submitDocumentAnalysis(id, [{ filename: "a.pdf", text: "source", fileSize: 1 }]);
  await runDocumentAnalysisWorkerOnceForTests();

  assert.equal(extractionCalls, 0);
  assert.equal(savedHash, expectedHash);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
});

test("does not reuse grounded facts when uploaded content changes under the same filename", { skip: !canUseDb }, async () => {
  await bootstrapDocumentAnalysisJobs();
  const id = await config();
  const staleFacts = {
    source: "a.pdf",
    extractedAt: new Date(Date.now() + 5_000).toISOString(),
    documents: ["a.pdf"],
    documentSnapshotHash: documentSnapshotHash([{ filename: "a.pdf", text: "old source" }]),
    executives: [],
    companyFacts: {},
    financialKpis: [],
    climateMetrics: [],
    policies: [],
    capabilities: [],
    challenges: [],
    externalInfluences: [],
    enterpriseRisks: [],
    executiveQuotes: [],
  } as any;
  const refreshedFacts = {
    ...staleFacts,
    documentSnapshotHash: documentSnapshotHash([{ filename: "a.pdf", text: "new source" }]),
  };
  let extractionCalls = 0;
  setDocumentAnalysisDependenciesForTests({
    analyzeUploadedDocuments: async (_company, _research, _docs, suppliedFacts) => {
      assert.deepEqual(suppliedFacts, refreshedFacts);
      return { updatedResearch: { divisions: [], projects: [] }, newQuestions: [] };
    },
    extractGroundedFacts: async () => {
      extractionCalls++;
      return refreshedFacts;
    },
    getGroundedFacts: async () => staleFacts,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
  });
  await submitDocumentAnalysis(id, [{ filename: "a.pdf", text: "new source", fileSize: 1 }]);
  await runDocumentAnalysisWorkerOnceForTests();

  assert.equal(extractionCalls, 1);
  assert.equal((await getDocumentAnalysisJob(id))?.status, "completed");
});

test("merges checkpointed report facts into existing research without a full-response model call", async () => {
  const facts = {
    source: "annual-report.pdf",
    extractedAt: new Date().toISOString(),
    documents: ["annual-report.pdf"],
    executives: [{ title: "Chief Executive Officer", name: "A. Executive" }],
    companyFacts: { revenue: "$10 billion", fiscalYear: "2025" },
    financialKpis: [],
    climateMetrics: [],
    policies: [],
    capabilities: [],
    challenges: [],
    externalInfluences: [],
    enterpriseRisks: [],
    executiveQuotes: [],
    businessSegments: [{ name: "PGIM", leader: "B. Leader", revenue: "$2 billion" }],
    strategicObjectives: [{ objective: "Improve customer outcomes" }],
  } as any;
  const research = {
    companyName: "Example Co",
    ceo: "Old CEO",
    revenue: "$9 billion",
    divisions: [{ id: "pgim", name: "PGIM", head: "", revenue: "", description: "Existing" }],
    projects: [{
      id: "planned-project",
      name: "Planned project",
      description: "Planning placeholder",
      source: "Inferred from strategy",
      divisionId: "pgim",
    }],
    strategicPlan: { name: "Existing plan", period: "2024", pillars: [], financialTargets: {} },
    dataSources: [],
  } as any;

  const result = await analyzeUploadedDocuments(
    "Example Co",
    research,
    [{ filename: "annual-report.pdf", text: "report text" }],
    facts,
  );

  assert.equal(result.updatedResearch.ceo, "A. Executive");
  assert.equal(result.updatedResearch.revenue, "$10 billion");
  assert.equal(result.updatedResearch.divisions[0].id, "pgim");
  assert.equal(result.updatedResearch.divisions[0].head, "B. Leader");
  assert.equal(result.updatedResearch.strategicPlan.pillars[0].name, "Improve customer outcomes");
  assert.match(result.updatedResearch.projects[0].source, /Proposed planning assumption, not a company-reported initiative/);
  assert.deepEqual(result.newQuestions, []);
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
    extractGroundedFacts: async () => ({
      source: "timeout.pdf",
      extractedAt: new Date().toISOString(),
      documents: ["timeout.pdf"],
      executives: [],
      companyFacts: {},
      financialKpis: [],
      climateMetrics: [],
      policies: [],
      capabilities: [],
      challenges: [],
      externalInfluences: [],
      enterpriseRisks: [],
      executiveQuotes: [],
    } as any),
    getGroundedFacts: async () => null as any,
    carryOverDeckFacts: () => undefined,
    saveGroundedFacts: async () => undefined,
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