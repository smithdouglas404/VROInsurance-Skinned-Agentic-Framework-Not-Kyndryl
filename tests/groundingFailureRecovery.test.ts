import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { MockLanguageModelV3 } from "ai/test";
import { extractGroundedFacts, PermanentGroundingError } from "../server/documentGrounding";
import { recoverGroundingResponse } from "../server/groundingResponseRecovery";
import { isOversizedWindowFailure, isPermanentProviderError } from "../server/groundingProviderRecovery";
import type { GroundingCheckpoints } from "../server/groundingCheckpoints";

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 10, text: 10, reasoning: 0 },
};

function emptyFor(prompt: string): Record<string, unknown> {
  if (prompt.includes("executiveQuotes")) {
    return { executives: [], employees: "", revenue: "", currency: "", ticker: "", headquarters: "", founded: "", fiscalYear: "", regulatoryBody: "", tagline: "", competitors: [], executiveQuotes: [{ speaker: "Michel Khalaf", role: "CEO", quote: "New Frontier is working.", topic: "strategy" }] };
  }
  if (prompt.includes("financialKpis")) return { financialKpis: [], climateMetrics: [] };
  if (prompt.includes("policies:")) return { policies: [], capabilities: [], challenges: [] };
  if (prompt.includes("externalInfluences")) return { externalInfluences: [], enterpriseRisks: [] };
  return { businessSegments: [], strategicObjectives: [], initiatives: [] };
}

function promptText(options: any): string {
  return JSON.stringify(options.prompt.filter((message: any) => message.role === "user"));
}

function reply(text: string, finish: "stop" | "length" = "stop") {
  return {
    content: [{ type: "text" as const, text }],
    finishReason: { unified: finish, raw: finish },
    usage,
    warnings: [],
  };
}

function memoryCheckpoints(saved = new Map<string, unknown>()): GroundingCheckpoints & { saved: Map<string, unknown> } {
  return {
    saved,
    loadCheckpoint: async key => saved.get(key),
    saveCheckpoint: async (key, value) => { saved.set(key, value); },
  };
}

test("permanent provider failures are recognized; ordinary schema failures are not", () => {
  assert.equal(isPermanentProviderError({ statusCode: 404, message: "model: claude-x" }), true);
  assert.equal(isPermanentProviderError({ statusCode: 401 }), true);
  assert.equal(isPermanentProviderError(new Error("not_found_error: model not found")), true);
  assert.equal(isPermanentProviderError(new Error("No object generated: response did not match schema.")), false);
  assert.equal(isPermanentProviderError({ statusCode: 429 }), false);
});

test("only truncation or timeouts count as an oversized window", () => {
  assert.equal(isOversizedWindowFailure({ finishReason: "length", message: "No object generated" }), true);
  assert.equal(isOversizedWindowFailure(new Error("This operation was aborted")), true);
  assert.equal(isOversizedWindowFailure({ finishReason: "stop", message: "No object generated: response did not match schema." }), false);
});

test("a complete response with minor shape errors is recovered without guessing", () => {
  const schema = z.object({ rows: z.array(z.object({ name: z.string(), value: z.string() })) });
  const recovered = recoverGroundingResponse(schema, '```json\n{"rows":[{"name":"Group Benefits","value":523},{"name":null,"value":null}]}\n```');
  assert.deepEqual(recovered, { rows: [{ name: "Group Benefits", value: "523" }] });
  assert.equal(recoverGroundingResponse(schema, '{"rows":[{"name":"Asia"'), undefined, "truncated JSON is never completed");
  assert.equal(recoverGroundingResponse(schema, ""), undefined);
});

test("an unrecoverable section becomes a visible gap instead of failing the whole report, and is retried later", async () => {
  let failStrategy = true;
  let calls = 0;
  const model = new MockLanguageModelV3({
    doGenerate: async options => {
      calls++;
      const prompt = promptText(options);
      if (failStrategy && prompt.includes("policies:")) return reply("I could not find anything.");
      return reply(JSON.stringify(emptyFor(prompt)));
    },
  });
  const checkpoints = memoryCheckpoints();
  const documents = [{ filename: "report.pdf", text: "MetLife annual report text. ".repeat(200) }];
  const facts = await extractGroundedFacts("MetLife", documents, checkpoints, { model });
  assert.equal(calls, 5, "no extra paid calls for an unparseable but complete response");
  assert.equal(facts.coverage?.gaps.length, 1);
  assert.equal(facts.coverage?.gaps[0].group, "strategy");
  assert.equal(facts.coverage?.gaps[0].reason, "response did not match the extraction format");
  assert.equal(checkpoints.saved.has("strategy:v2:0"), false, "a gap is never checkpointed");
  assert.equal(checkpoints.saved.has("profile:v2:0"), true);

  failStrategy = false;
  calls = 0;
  const retried = await extractGroundedFacts("MetLife", documents, checkpoints, { model });
  assert.equal(calls, 1, "retry re-attempts only the failed section");
  assert.equal(retried.coverage?.gaps.length, 0);
});

test("a truncated response splits into smaller saved pieces and retry resumes from them", async () => {
  let truncate = true;
  const calls: string[] = [];
  const model = new MockLanguageModelV3({
    doGenerate: async options => {
      const prompt = promptText(options);
      calls.push(prompt.includes("subwindow") ? "sub" : "root");
      if (prompt.includes("financialKpis") && !prompt.includes("subwindow")) {
        return reply('{"financialKpis":[{"name":"Adjusted', "length");
      }
      if (truncate && prompt.includes("financialKpis") && /subwindow b+\)/.test(prompt)) {
        return reply('{"financialKpis":[', "length");
      }
      return reply(JSON.stringify(emptyFor(prompt)));
    },
  });
  const checkpoints = memoryCheckpoints();
  const documents = [{ filename: "qfs.pdf", text: Array.from({ length: 2000 }, (_, i) => `line ${i} adjusted earnings`).join("\n") }];
  const facts = await extractGroundedFacts("MetLife", documents, checkpoints, { model });
  assert.equal(facts.coverage?.gaps.length, 1);
  assert.equal(facts.coverage?.gaps[0].group, "financial");
  assert.equal(facts.coverage?.gaps[0].reason, "response too large or timed out");
  assert.match(facts.coverage!.gaps[0].window, /subwindow bbb/);
  assert.equal(checkpoints.saved.has("financial:v2:0"), false);
  assert.equal(checkpoints.saved.has("financial:v2:0:split1:0"), true, "completed left half is saved");

  truncate = false;
  calls.length = 0;
  const retried = await extractGroundedFacts("MetLife", documents, checkpoints, { model });
  assert.equal(retried.coverage?.gaps.length, 0);
  assert.equal(calls.includes("root"), false, "retry never repeats the oversized root request");
  assert.equal(calls.length, 1, "only the missing piece is requested again");
  assert.equal(checkpoints.saved.has("financial:v2:0"), true);
});

test("an unavailable model fails fast with a clear message and no repeated calls", async () => {
  let calls = 0;
  const model = new MockLanguageModelV3({
    doGenerate: async () => {
      calls++;
      throw Object.assign(new Error("model: claude-sonnet-4-5"), { statusCode: 404 });
    },
  });
  await assert.rejects(
    extractGroundedFacts("MetLife", [{ filename: "r.pdf", text: "text ".repeat(100) }], memoryCheckpoints(), { model }),
    (error: any) => error instanceof PermanentGroundingError && /not available/.test(error.message),
  );
  assert.equal(calls, 5, "one call per category, no retries or splits");
});

test("widespread failures stop the analysis instead of saving a mostly-empty result", async () => {
  const model = new MockLanguageModelV3({ doGenerate: async () => reply("not json") });
  await assert.rejects(
    extractGroundedFacts("MetLife", [{ filename: "r.pdf", text: "text ".repeat(100) }], memoryCheckpoints(), { model }),
    /could not read 5 report sections/,
  );
});
