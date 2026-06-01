import { test } from "node:test";
import assert from "node:assert/strict";

import {
  pickProvider,
  resolveAntAgentConfig,
  splitSystem,
  buildOpenAIRequest,
  buildAnthropicRequest,
  buildRequest,
  parseOpenAIResponse,
  parseAnthropicResponse,
  parseResponse,
  extractJson,
  isRetryableStatus,
  isAntAgentEnabled,
  parseArgs,
  flattenMessagesToPrompt,
  buildCliInvocation,
  parseCliOutput,
  antChat,
  AntAgentRequestError,
  type AntAgentConfig,
  type AntMessage,
} from "../server/antAgent.ts";

// ── pickProvider ────────────────────────────────────────────────────────────

test("pickProvider: explicit AI_PROVIDER wins over inferred credentials", () => {
  assert.equal(pickProvider({ AI_PROVIDER: "anthropic", OPENROUTER_API_KEY: "x" }), "anthropic");
  assert.equal(pickProvider({ AI_PROVIDER: "OpenRouter" }), "openrouter"); // case-insensitive
  assert.equal(pickProvider({ AI_PROVIDER: "off", OPENROUTER_API_KEY: "x" }), "off");
});

test("pickProvider: infers from whichever credential is present (precedence order)", () => {
  assert.equal(pickProvider({ OPENROUTER_API_KEY: "x" }), "openrouter");
  assert.equal(pickProvider({ OPENAI_API_KEY: "x" }), "openai");
  assert.equal(pickProvider({ ANTHROPIC_API_KEY: "x" }), "anthropic");
  assert.equal(pickProvider({ AI_INTEGRATIONS_ANTHROPIC_API_KEY: "x" }), "replit");
});

test("pickProvider: openrouter beats the rest when several keys exist", () => {
  assert.equal(
    pickProvider({ OPENROUTER_API_KEY: "x", OPENAI_API_KEY: "y", ANTHROPIC_API_KEY: "z" }),
    "openrouter",
  );
});

test("pickProvider: no credentials and no override → off", () => {
  assert.equal(pickProvider({}), "off");
});

test("pickProvider: unknown AI_PROVIDER value falls through to inference", () => {
  assert.equal(pickProvider({ AI_PROVIDER: "bananas", ANTHROPIC_API_KEY: "x" }), "anthropic");
  assert.equal(pickProvider({ AI_PROVIDER: "bananas" }), "off");
});

// ── resolveAntAgentConfig ─────────────────────────────────────────────────────

test("resolveAntAgentConfig: openrouter defaults + overrides", () => {
  const cfg = resolveAntAgentConfig({ OPENROUTER_API_KEY: "sk-or" });
  assert.equal(cfg.provider, "openrouter");
  assert.equal(cfg.wire, "openai");
  assert.equal(cfg.apiKey, "sk-or");
  assert.equal(cfg.baseUrl, "https://openrouter.ai/api/v1");
  assert.ok(cfg.model.length > 0);

  const cfg2 = resolveAntAgentConfig({
    OPENROUTER_API_KEY: "sk-or",
    AI_MODEL: "openai/gpt-4o",
    OPENROUTER_BASE_URL: "https://proxy.example/api/v1",
  });
  assert.equal(cfg2.model, "openai/gpt-4o");
  assert.equal(cfg2.baseUrl, "https://proxy.example/api/v1");
});

test("resolveAntAgentConfig: replit provider maps to the AI-integration gateway env", () => {
  const cfg = resolveAntAgentConfig({
    AI_PROVIDER: "replit",
    AI_INTEGRATIONS_ANTHROPIC_API_KEY: "gw-key",
    AI_INTEGRATIONS_ANTHROPIC_BASE_URL: "https://gateway.replit/anthropic",
  });
  assert.equal(cfg.provider, "replit");
  assert.equal(cfg.wire, "anthropic");
  assert.equal(cfg.apiKey, "gw-key");
  assert.equal(cfg.baseUrl, "https://gateway.replit/anthropic");
});

test("resolveAntAgentConfig: numeric tunables parse, bad values fall back", () => {
  const cfg = resolveAntAgentConfig({
    OPENROUTER_API_KEY: "x",
    AI_MAX_TOKENS: "512",
    AI_TEMPERATURE: "0.7",
    AI_TIMEOUT_MS: "not-a-number",
  });
  assert.equal(cfg.maxTokens, 512);
  assert.equal(cfg.temperature, 0.7);
  assert.equal(cfg.timeoutMs, 60_000); // fallback on garbage
});

test("resolveAntAgentConfig: off provider yields empty key/baseUrl (no accidental billing)", () => {
  const cfg = resolveAntAgentConfig({});
  assert.equal(cfg.provider, "off");
  assert.equal(cfg.apiKey, "");
  assert.equal(cfg.baseUrl, "");
});

test("isAntAgentEnabled reflects provider resolution", () => {
  assert.equal(isAntAgentEnabled({}), false);
  assert.equal(isAntAgentEnabled({ OPENROUTER_API_KEY: "x" }), true);
  assert.equal(isAntAgentEnabled({ AI_PROVIDER: "off", OPENROUTER_API_KEY: "x" }), false);
});

// ── splitSystem ───────────────────────────────────────────────────────────────

test("splitSystem: pulls system messages out and joins them", () => {
  const msgs: AntMessage[] = [
    { role: "system", content: "A" },
    { role: "system", content: "B" },
    { role: "user", content: "hi" },
    { role: "assistant", content: "yo" },
  ];
  const { system, rest } = splitSystem(msgs);
  assert.equal(system, "A\n\nB");
  assert.deepEqual(rest, [
    { role: "user", content: "hi" },
    { role: "assistant", content: "yo" },
  ]);
});

// ── request builders ──────────────────────────────────────────────────────────

const openrouterCfg: AntAgentConfig = {
  provider: "openrouter",
  wire: "openai",
  apiKey: "sk-or",
  baseUrl: "https://openrouter.ai/api/v1",
  model: "anthropic/claude-3.5-sonnet",
  appUrl: "https://myapp.example",
  appTitle: "My App",
  anthropicVersion: "2023-06-01",
  maxTokens: 1024,
  temperature: 0.2,
  timeoutMs: 60_000,
  maxRetries: 2,
};

test("buildOpenAIRequest: correct url, bearer auth, attribution headers, body shape", () => {
  const req = buildOpenAIRequest(
    [{ role: "user", content: "hi" }],
    openrouterCfg,
    { json: true },
  );
  assert.equal(req.url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(req.headers["Authorization"], "Bearer sk-or");
  assert.equal(req.headers["HTTP-Referer"], "https://myapp.example");
  assert.equal(req.headers["X-Title"], "My App");
  const body = JSON.parse(req.body);
  assert.equal(body.model, "anthropic/claude-3.5-sonnet");
  assert.equal(body.max_tokens, 1024);
  assert.deepEqual(body.response_format, { type: "json_object" });
  assert.deepEqual(body.messages, [{ role: "user", content: "hi" }]);
});

test("buildOpenAIRequest: trailing slash in baseUrl is normalized", () => {
  const req = buildOpenAIRequest(
    [{ role: "user", content: "x" }],
    { ...openrouterCfg, baseUrl: "https://openrouter.ai/api/v1/" },
  );
  assert.equal(req.url, "https://openrouter.ai/api/v1/chat/completions");
});

test("buildAnthropicRequest: x-api-key, version header, system split out", () => {
  const cfg: AntAgentConfig = { ...openrouterCfg, provider: "anthropic", wire: "anthropic", baseUrl: "https://api.anthropic.com" };
  const req = buildAnthropicRequest(
    [
      { role: "system", content: "be terse" },
      { role: "user", content: "hi" },
    ],
    cfg,
  );
  assert.equal(req.url, "https://api.anthropic.com/v1/messages");
  assert.equal(req.headers["x-api-key"], "sk-or");
  assert.equal(req.headers["anthropic-version"], "2023-06-01");
  assert.equal(req.headers["Authorization"], undefined);
  const body = JSON.parse(req.body);
  assert.equal(body.system, "be terse");
  assert.deepEqual(body.messages, [{ role: "user", content: "hi" }]);
});

test("buildRequest dispatches on wire", () => {
  const oa = buildRequest([{ role: "user", content: "x" }], openrouterCfg);
  assert.ok(oa.url.endsWith("/chat/completions"));
  const an = buildRequest([{ role: "user", content: "x" }], { ...openrouterCfg, wire: "anthropic" });
  assert.ok(an.url.endsWith("/v1/messages"));
});

// ── response parsers ──────────────────────────────────────────────────────────

test("parseOpenAIResponse extracts choices[0].message.content", () => {
  assert.equal(
    parseOpenAIResponse({ choices: [{ message: { content: "hello" } }] }),
    "hello",
  );
  assert.throws(() => parseOpenAIResponse({ choices: [] }), AntAgentRequestError);
});

test("parseAnthropicResponse concatenates text blocks", () => {
  assert.equal(
    parseAnthropicResponse({ content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] }),
    "ab",
  );
  assert.throws(() => parseAnthropicResponse({ content: [] }), AntAgentRequestError);
});

test("parseResponse dispatches on wire", () => {
  assert.equal(parseResponse("openai", { choices: [{ message: { content: "x" } }] }), "x");
  assert.equal(parseResponse("anthropic", { content: [{ type: "text", text: "y" }] }), "y");
});

// ── extractJson ───────────────────────────────────────────────────────────────

test("extractJson: parses raw JSON", () => {
  assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
});

test("extractJson: strips ```json fences", () => {
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('```\n[1,2,3]\n```'), [1, 2, 3]);
});

test("extractJson: grabs the outermost object span amid prose", () => {
  assert.deepEqual(extractJson('Sure! Here:\n{"a":1, "b":[2]}\nThanks'), { a: 1, b: [2] });
});

test("extractJson: throws when nothing parseable", () => {
  assert.throws(() => extractJson("no json here"), AntAgentRequestError);
});

// ── retry classification ──────────────────────────────────────────────────────

test("isRetryableStatus: 429/5xx retry, 4xx (except 408) do not", () => {
  for (const s of [408, 429, 500, 502, 503, 504]) assert.equal(isRetryableStatus(s), true);
  for (const s of [400, 401, 403, 404, 422]) assert.equal(isRetryableStatus(s), false);
});

// ── CLI provider (subscription, no API key) ───────────────────────────────────

test("pickProvider: AI_PROVIDER=cli and inferred-from-command select cli", () => {
  assert.equal(pickProvider({ AI_PROVIDER: "cli" }), "cli");
  assert.equal(pickProvider({ AI_PROVIDER: "CLI" }), "cli");
  assert.equal(pickProvider({ AI_CLI_COMMAND: "claude" }), "cli");
  assert.equal(pickProvider({ CLAUDE_CLI_COMMAND: "claude" }), "cli");
  // cli inference beats credential inference (it's the zero-API-cost path)
  assert.equal(pickProvider({ AI_CLI_COMMAND: "claude", OPENROUTER_API_KEY: "x" }), "cli");
});

test("parseArgs splits on whitespace, undefined when empty", () => {
  assert.deepEqual(parseArgs("-p --output-format json"), ["-p", "--output-format", "json"]);
  assert.equal(parseArgs(undefined), undefined);
  assert.equal(parseArgs("   "), undefined);
});

test("resolveAntAgentConfig: cli provider needs no key and defaults to json output", () => {
  const cfg = resolveAntAgentConfig({ AI_PROVIDER: "cli" });
  assert.equal(cfg.provider, "cli");
  assert.equal(cfg.wire, "cli");
  assert.equal(cfg.apiKey, "");
  assert.equal(cfg.cliCommand, "claude");
  assert.deepEqual(cfg.cliArgs, ["-p"]);
  assert.equal(cfg.cliOutputFormat, "json");
  assert.equal(cfg.model, ""); // empty = let the CLI pick its default

  const custom = resolveAntAgentConfig({
    AI_PROVIDER: "cli",
    AI_CLI_COMMAND: "/usr/bin/mycli",
    AI_CLI_ARGS: "chat --quiet",
    AI_CLI_OUTPUT_FORMAT: "text",
    AI_MODEL: "claude-opus-4-1",
  });
  assert.equal(custom.cliCommand, "/usr/bin/mycli");
  assert.deepEqual(custom.cliArgs, ["chat", "--quiet"]);
  assert.equal(custom.cliOutputFormat, "text");
  assert.equal(custom.model, "claude-opus-4-1");
});

test("isAntAgentEnabled: cli counts as enabled", () => {
  assert.equal(isAntAgentEnabled({ AI_PROVIDER: "cli" }), true);
});

test("flattenMessagesToPrompt: lone user message passes through verbatim", () => {
  assert.equal(flattenMessagesToPrompt([{ role: "user", content: "hello" }]), "hello");
});

test("flattenMessagesToPrompt: system becomes a preamble", () => {
  const p = flattenMessagesToPrompt([
    { role: "system", content: "Be terse." },
    { role: "user", content: "hi" },
  ]);
  assert.equal(p, "Be terse.\n\nhi");
});

test("flattenMessagesToPrompt: multi-turn is role-labelled", () => {
  const p = flattenMessagesToPrompt([
    { role: "user", content: "a" },
    { role: "assistant", content: "b" },
    { role: "user", content: "c" },
  ]);
  assert.equal(p, "User: a\n\nAssistant: b\n\nUser: c");
});

const cliCfg: AntAgentConfig = {
  provider: "cli",
  wire: "cli",
  apiKey: "",
  baseUrl: "",
  model: "",
  anthropicVersion: "2023-06-01",
  cliCommand: "claude",
  cliArgs: ["-p"],
  cliOutputFormat: "json",
  cliTimeoutMs: 180_000,
  maxTokens: 2048,
  temperature: 0.2,
  timeoutMs: 60_000,
  maxRetries: 2,
};

test("buildCliInvocation: appends --output-format json, a -- separator, then the prompt", () => {
  const { command, args } = buildCliInvocation([{ role: "user", content: "ping" }], cliCfg);
  assert.equal(command, "claude");
  assert.deepEqual(args, ["-p", "--output-format", "json", "--", "ping"]);
});

test("buildCliInvocation: adds --model when a model is set, omits otherwise", () => {
  const withModel = buildCliInvocation(
    [{ role: "user", content: "x" }],
    { ...cliCfg, model: "claude-opus-4-1" },
  );
  assert.deepEqual(withModel.args, [
    "-p", "--output-format", "json", "--model", "claude-opus-4-1", "--", "x",
  ]);
});

test("buildCliInvocation: a prompt starting with -- is isolated by the separator", () => {
  const { args } = buildCliInvocation([{ role: "user", content: "--dangerous-prompt" }], cliCfg);
  // the "--" terminator must come BEFORE the prompt so it's never parsed as a flag
  const sepIdx = args.indexOf("--");
  assert.ok(sepIdx >= 0);
  assert.equal(args[args.length - 1], "--dangerous-prompt");
  assert.equal(args.indexOf("--dangerous-prompt"), sepIdx + 1);
});

test("buildCliInvocation: text format adds no --output-format", () => {
  const { args } = buildCliInvocation(
    [{ role: "user", content: "x" }],
    { ...cliCfg, cliOutputFormat: "text" },
  );
  assert.deepEqual(args, ["-p", "--", "x"]);
});

test("buildCliInvocation: respects an --output-format already in cliArgs", () => {
  const { args } = buildCliInvocation(
    [{ role: "user", content: "x" }],
    { ...cliCfg, cliArgs: ["-p", "--output-format", "stream-json"] },
  );
  // should not double-add
  assert.deepEqual(args, ["-p", "--output-format", "stream-json", "--", "x"]);
});

test("parseCliOutput: json mode reads the result field of the Claude envelope", () => {
  const stdout = JSON.stringify({ type: "result", is_error: false, result: "pong" });
  assert.equal(parseCliOutput(stdout, cliCfg), "pong");
});

test("parseCliOutput: json mode throws on is_error", () => {
  const stdout = JSON.stringify({ is_error: true, result: "rate limited" });
  assert.throws(() => parseCliOutput(stdout, cliCfg), AntAgentRequestError);
});

test("parseCliOutput: json mode tolerates plain-text stdout", () => {
  assert.equal(parseCliOutput("just text\n", cliCfg), "just text");
});

test("parseCliOutput: text mode returns trimmed stdout", () => {
  assert.equal(parseCliOutput("  hi there \n", { ...cliCfg, cliOutputFormat: "text" }), "hi there");
});

test("antChat: a missing CLI binary fails fast (ENOENT, not retried)", async () => {
  const saved = {
    AI_PROVIDER: process.env.AI_PROVIDER,
    AI_CLI_COMMAND: process.env.AI_CLI_COMMAND,
  };
  process.env.AI_PROVIDER = "cli";
  process.env.AI_CLI_COMMAND = "definitely-not-a-real-binary-xyz";
  try {
    const started = Date.now();
    await assert.rejects(
      antChat([{ role: "user", content: "hi" }]),
      (err: unknown) =>
        err instanceof AntAgentRequestError && /command not found/i.test(err.message),
    );
    // ENOENT is non-retryable, so this must return well before the retry backoff
    // (first backoff alone is 400ms * 2^1 = 800ms); allow generous slack for CI.
    assert.ok(Date.now() - started < 1500, "ENOENT should not trigger retry backoff");
  } finally {
    if (saved.AI_PROVIDER === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = saved.AI_PROVIDER;
    if (saved.AI_CLI_COMMAND === undefined) delete process.env.AI_CLI_COMMAND;
    else process.env.AI_CLI_COMMAND = saved.AI_CLI_COMMAND;
  }
});
