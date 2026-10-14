import { test } from "node:test";
import assert from "node:assert/strict";
import { validDocumentResearch } from "./fixtures/documentAnalysisResearch";
import {
  parseRetainedAnalysis, retainAnalysisStream, RESPONSE_LIMIT_BYTES,
  RESPONSE_RETENTION_MS, type RetainedAnalysisResponse,
} from "../server/documentAnalysisResponse";

const text = JSON.stringify({ updatedResearch: validDocumentResearch, newQuestions: [] });
function response(overrides: Partial<RetainedAnalysisResponse> = {}): RetainedAnalysisResponse {
  return { version: 1, text, complete: true, overflow: false, finishReason: "stop",
    retainedAt: new Date().toISOString(), ...overrides };
}
async function* events(value = text, finishReason = "stop") {
  yield { type: "text-delta", text: value };
  yield { type: "finish", finishReason };
}

test("strict reparse accepts complete JSON and whole JSON fences only", () => {
  for (const value of [text, `\n\`\`\`json\n${text}\n\`\`\`\n`]) {
    assert.deepEqual(parseRetainedAnalysis(response({ text: value })).updatedResearch,
      validDocumentResearch);
  }
  for (const value of [text.slice(0, -1), `${text} extra`, `prefix ${text}`, '{"updatedResearch":{}}',
    '{"updatedResearch":{"divisions":[],"projects":[{"id":7}]}}']) {
    assert.throws(() => parseRetainedAnalysis(response({ text: value })), /not valid complete/);
  }
});

test("truncation, missing finish, expiry, and byte overflow cannot be repaired", async () => {
  for (const overrides of [
    { complete: false }, { overflow: true }, { finishReason: "length" },
    { retainedAt: new Date(Date.now() - RESPONSE_RETENTION_MS - 1000).toISOString() },
    { text: "x".repeat(RESPONSE_LIMIT_BYTES + 1) },
  ]) assert.throws(() => parseRetainedAnalysis(response(overrides)), /incomplete or expired/);
  const overflow = await retainAnalysisStream(events("é".repeat(RESPONSE_LIMIT_BYTES)));
  assert.equal(overflow.overflow, true);
  assert.ok(Buffer.byteLength(overflow.text) <= RESPONSE_LIMIT_BYTES);
  assert.throws(() => parseRetainedAnalysis(overflow));
  const truncated = await retainAnalysisStream(events(text, "length"));
  assert.equal(truncated.complete, false);
});

test("raw malformed and interrupted responses are retained before validation", async () => {
  let saved: RetainedAnalysisResponse | undefined;
  const malformed = await retainAnalysisStream(events("sensitive document"), async value => { saved = value; });
  assert.equal(saved?.text, "sensitive document");
  assert.throws(() => parseRetainedAnalysis(malformed), error =>
    error instanceof Error && !error.message.includes("sensitive document"));
  async function* interrupted() {
    yield { type: "text-delta", textDelta: text };
    throw new Error("secret provider token");
  }
  const incomplete = await retainAnalysisStream(interrupted(), async value => { saved = value; });
  assert.equal(saved?.complete, false);
  assert.throws(() => parseRetainedAnalysis(incomplete));
});

test("retention write failure stops parsing and exposes no provider material", async () => {
  await assert.rejects(retainAnalysisStream(events(), async () => {
    throw new Error("secret database token and document");
  }), error => error instanceof Error && /Could not retain/.test(error.message)
    && !error.message.includes("secret"));
});