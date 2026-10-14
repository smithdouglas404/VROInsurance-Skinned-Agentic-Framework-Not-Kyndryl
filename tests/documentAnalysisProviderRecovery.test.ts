import { after, test } from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV3 } from "ai/test";
import { simulateReadableStream } from "ai";
import type { LanguageModelV3StreamPart } from "@ai-sdk/provider";
import { analyzeUploadedDocuments, type ResearchResult } from "../server/whiteLabelWizard";
import { pool } from "../server/db";
import { parseRetainedAnalysis, type RetainedAnalysisResponse } from "../server/documentAnalysisResponse";
import { nonemptyDocumentResearch } from "./fixtures/documentAnalysisResearch";

after(async () => { await pool.end(); });
const providerText = JSON.stringify({ updatedResearch: nonemptyDocumentResearch, newQuestions: [] });
function retained(research: unknown = nonemptyDocumentResearch): RetainedAnalysisResponse {
  return {
    version: 1, text: JSON.stringify({ updatedResearch: research }), complete: true,
    overflow: false, finishReason: "stop", retainedAt: new Date().toISOString(),
  };
}
function modelFor(onCall: () => void) {
  const chunks: LanguageModelV3StreamPart[] = [
    { type: "text-start", id: "response" },
    { type: "text-delta", id: "response", delta: providerText },
    { type: "text-end", id: "response" },
    {
      type: "finish", finishReason: { unified: "stop", raw: "stop" },
      usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 } },
    },
  ];
  return new MockLanguageModelV3({
    doStream: async () => {
      onCall();
      return { stream: simulateReadableStream({ chunks, initialDelayInMs: 0, chunkDelayInMs: 0 }) };
    },
  });
}
const existing = {} as ResearchResult;
const docs = [{ filename: "report.pdf", text: "private source document" }];

test("complete nonempty research is reused and completes without a model call", async () => {
  const result = await analyzeUploadedDocuments("Queue Test Co", existing, docs, undefined, {
    retained: retained(), allowPaidRetry: false,
    save: async () => { assert.fail("No new response should be saved"); },
  }, async () => { throw new Error("Provider must not be requested"); });
  assert.equal(result.updatedResearch.projects[0].id, "claims");
  assert.ok(result.updatedResearch.projectMilestones!.length > 0);
  for (const milestone of result.updatedResearch.projectMilestones!) {
    assert.ok(Number.isFinite(Date.parse(milestone.targetDate)));
  }
});

test("invalid project dates and nested collections require explicit replacement, not repeated replay", async () => {
  const mutations: Array<(project: any) => void> = [
    project => { delete project.startDate; },
    project => { project.startDate = "not-a-date"; },
    project => { project.endDate = "2027-02-30"; },
    project => { project.endDate = "2026-12-31"; },
    project => { project.features = {}; },
    project => { project.features = [null]; },
    project => { project.features[0].stories = {}; },
    project => { project.features[0].stories[0].tasks = "invalid"; },
    project => { project.features[0].stories[0].tasks = [null]; },
  ];
  for (const mutate of mutations) {
    const invalid = structuredClone(nonemptyDocumentResearch);
    mutate(invalid.projects[0]);
    const raw = retained(invalid);
    assert.throws(() => parseRetainedAnalysis(raw));
    let calls = 0;
    const model = modelFor(() => { calls++; });
    let saved: RetainedAnalysisResponse | undefined;
    const recovery = { retained: raw, allowPaidRetry: false,
      save: async (value: RetainedAnalysisResponse) => { saved = value; } };
    await assert.rejects(analyzeUploadedDocuments("Queue Test Co", existing, docs, undefined,
      recovery, async () => model), /Explicit retry/);
    assert.equal(calls, 0);
    const replacement = await analyzeUploadedDocuments("Queue Test Co", existing, docs, undefined,
      { ...recovery, allowPaidRetry: true }, async () => model);
    assert.equal(calls, 1);
    assert.equal(saved?.text, providerText, "raw SDK text events must be captured before completion");
    assert.equal(replacement.updatedResearch.projects[0].startDate, "2027-01-01");
    assert.ok(replacement.updatedResearch.projectMilestones!.length > 0);
  }
});

test("SDK provider errors never log private response bodies or tokens", async () => {
  const privateText = "PRIVATE_PROVIDER_BODY_AND_TOKEN";
  const model = new MockLanguageModelV3({
    doStream: async () => {
      throw Object.assign(new Error(privateText), { responseBody: privateText, token: privateText });
    },
  });
  const logs: unknown[][] = [];
  const oldError = console.error;
  const oldWarn = console.warn;
  console.error = (...args) => { logs.push(args); };
  console.warn = (...args) => { logs.push(args); };
  let saved: RetainedAnalysisResponse | undefined;
  try {
    await assert.rejects(analyzeUploadedDocuments("Queue Test Co", existing, docs, undefined, {
      allowPaidRetry: false, save: async value => { saved = value; },
    }, async () => model), error => error instanceof Error && !error.message.includes(privateText));
  } finally {
    console.error = oldError;
    console.warn = oldWarn;
  }
  assert.equal(saved?.complete, false);
  assert.equal(saved?.text, "");
  assert.equal(logs.length, 0, "provider error must not reach even the SDK's default logger");
});