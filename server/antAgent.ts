// AntAgent — a tiny, SDK-free, provider-agnostic AI call harness.
//
// Goal: route every LLM call through ONE choke point so an app can switch
// providers (OpenRouter, raw Anthropic, the Replit AI gateway, or OFF) with a
// single env var — and so a "credit-free" mode is one switch away.
//
// It speaks THREE transports (no SDK deps):
//   - cli                Claude Code CLI subprocess (`claude -p ...`) — uses your
//                        Pro/Max SUBSCRIPTION, no API key, no per-token API bill.
//   - OpenAI-compatible  (OpenRouter, Groq, Together, OpenAI, local servers)
//   - Anthropic Messages (api.anthropic.com, the Replit AI gateway)
//
// The "cli" provider is the zero-API-cost path: it shells out to the locally
// installed `claude` CLI, runs the prompt, and returns the answer like any other
// LLM call — so callers (e.g. white-label generation) get real data back without
// touching a paid API.
//
// Everything below the "RUNTIME" banner does I/O (fetch or subprocess);
// everything above it is pure and unit-tested (tests/antAgent.test.ts).

// ────────────────────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────────────────────

export type AntAgentProvider =
  | "cli" // local Claude Code CLI subprocess — uses your subscription, no API key
  | "openrouter"
  | "openai" // any OpenAI-compatible endpoint (OpenAI, Groq, Together, local…)
  | "anthropic"
  | "replit" // Replit AI integration gateway (Anthropic-compatible)
  | "off";

export type AntAgentWire = "cli" | "openai" | "anthropic";

export interface AntAgentConfig {
  provider: AntAgentProvider;
  wire: AntAgentWire;
  apiKey: string;
  baseUrl: string;
  model: string;
  /** OpenRouter attribution headers (optional, ignored by other providers). */
  appUrl?: string;
  appTitle?: string;
  /** Anthropic API version header. */
  anthropicVersion: string;
  /** CLI provider: the executable + base args (e.g. `claude`, ["-p"]). */
  cliCommand: string;
  cliArgs: string[];
  cliOutputFormat: "json" | "text";
  cliTimeoutMs: number;
  /** Per-call defaults. */
  maxTokens: number;
  temperature: number;
  timeoutMs: number;
  maxRetries: number;
}

export interface AntMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AntChatOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
  /** Hint the model to emit raw JSON (sets response_format / nudges Anthropic). */
  json?: boolean;
  /** Override the resolved config for this call. */
  config?: Partial<AntAgentConfig>;
  signal?: AbortSignal;
}

export interface AntHttpRequest {
  url: string;
  headers: Record<string, string>;
  body: string;
}

/** Thrown when the resolved provider is "off" (credit-free / no-AI mode). */
export class AntAgentDisabledError extends Error {
  constructor(message = "AntAgent is disabled (provider=off)") {
    super(message);
    this.name = "AntAgentDisabledError";
  }
}

/** Thrown for HTTP / transport failures after retries are exhausted. */
export class AntAgentRequestError extends Error {
  status?: number;
  body?: string;
  constructor(message: string, status?: number, body?: string) {
    super(message);
    this.name = "AntAgentRequestError";
    this.status = status;
    this.body = body;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Defaults
// ────────────────────────────────────────────────────────────────────────────

const DEFAULTS = {
  openrouterBaseUrl: "https://openrouter.ai/api/v1",
  openaiBaseUrl: "https://api.openai.com/v1",
  anthropicBaseUrl: "https://api.anthropic.com",
  anthropicVersion: "2023-06-01",
  openrouterModel: "anthropic/claude-3.5-sonnet",
  openaiModel: "gpt-4o-mini",
  anthropicModel: "claude-sonnet-4-5",
  cliCommand: "claude",
  cliArgs: ["-p"], // print (non-interactive) mode
  cliTimeoutMs: 180_000, // CLI generations can be slow; give them room
  maxTokens: 2048,
  temperature: 0.2,
  timeoutMs: 60_000,
  maxRetries: 2,
} as const;

const WIRE_BY_PROVIDER: Record<AntAgentProvider, AntAgentWire> = {
  cli: "cli",
  openrouter: "openai",
  openai: "openai",
  anthropic: "anthropic",
  replit: "anthropic",
  off: "anthropic", // unused; resolveConfig throws before any request
};

// ────────────────────────────────────────────────────────────────────────────
// Pure: config resolution
// ────────────────────────────────────────────────────────────────────────────

type Env = Record<string, string | undefined>;

function num(v: string | undefined, fallback: number): number {
  if (v == null || v.trim() === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Split a whitespace-separated arg string into argv. Undefined when unset. */
export function parseArgs(v: string | undefined): string[] | undefined {
  if (v == null || v.trim() === "") return undefined;
  return v.trim().split(/\s+/);
}

/**
 * Decide which provider to use. Explicit `AI_PROVIDER` wins; otherwise infer
 * from whichever credential is present. Falls back to "off" (no-AI) so a
 * mis-configured app never silently bills the wrong account.
 */
export function pickProvider(env: Env): AntAgentProvider {
  const explicit = (env.AI_PROVIDER || "").trim().toLowerCase();
  if (
    explicit === "cli" ||
    explicit === "openrouter" ||
    explicit === "openai" ||
    explicit === "anthropic" ||
    explicit === "replit" ||
    explicit === "off"
  ) {
    return explicit;
  }
  // Inference: an explicitly-set CLI command opts into the subscription path
  // first (it's the zero-API-cost route). Otherwise infer from credentials.
  if (env.AI_CLI_COMMAND || env.CLAUDE_CLI_COMMAND) return "cli";
  if (env.OPENROUTER_API_KEY) return "openrouter";
  if (env.OPENAI_API_KEY) return "openai";
  if (env.ANTHROPIC_API_KEY) return "anthropic";
  if (env.AI_INTEGRATIONS_ANTHROPIC_API_KEY) return "replit";
  return "off";
}

/**
 * Build a fully-resolved config from the environment. Pure: pass any env-like
 * object. Throws nothing here — an "off" provider only throws when you try to
 * actually send a request.
 */
export function resolveAntAgentConfig(env: Env = process.env): AntAgentConfig {
  const provider = pickProvider(env);
  const wire = WIRE_BY_PROVIDER[provider];

  const base: Omit<AntAgentConfig, "provider" | "wire" | "apiKey" | "baseUrl" | "model"> = {
    appUrl: env.AI_APP_URL || env.OPENROUTER_APP_URL,
    appTitle: env.AI_APP_TITLE || env.OPENROUTER_APP_TITLE,
    anthropicVersion: env.ANTHROPIC_VERSION || DEFAULTS.anthropicVersion,
    cliCommand: env.AI_CLI_COMMAND || env.CLAUDE_CLI_COMMAND || DEFAULTS.cliCommand,
    cliArgs: parseArgs(env.AI_CLI_ARGS) ?? [...DEFAULTS.cliArgs],
    cliOutputFormat: (env.AI_CLI_OUTPUT_FORMAT || "").toLowerCase() === "text" ? "text" : "json",
    cliTimeoutMs: num(env.AI_CLI_TIMEOUT_MS, DEFAULTS.cliTimeoutMs),
    maxTokens: num(env.AI_MAX_TOKENS, DEFAULTS.maxTokens),
    temperature: num(env.AI_TEMPERATURE, DEFAULTS.temperature),
    timeoutMs: num(env.AI_TIMEOUT_MS, DEFAULTS.timeoutMs),
    maxRetries: num(env.AI_MAX_RETRIES, DEFAULTS.maxRetries),
  };

  switch (provider) {
    case "cli":
      return {
        provider,
        wire,
        apiKey: "", // CLI uses your logged-in subscription, no key
        baseUrl: "",
        // Empty model = let the CLI use its own default; set AI_MODEL to force one.
        model: env.AI_MODEL || env.ANTHROPIC_MODEL || "",
        ...base,
      };
    case "openrouter":
      return {
        provider,
        wire,
        apiKey: env.OPENROUTER_API_KEY || "",
        baseUrl: env.OPENROUTER_BASE_URL || DEFAULTS.openrouterBaseUrl,
        model: env.AI_MODEL || env.OPENROUTER_MODEL || DEFAULTS.openrouterModel,
        ...base,
      };
    case "openai":
      return {
        provider,
        wire,
        apiKey: env.OPENAI_API_KEY || "",
        baseUrl: env.OPENAI_BASE_URL || DEFAULTS.openaiBaseUrl,
        model: env.AI_MODEL || env.OPENAI_MODEL || DEFAULTS.openaiModel,
        ...base,
      };
    case "anthropic":
      return {
        provider,
        wire,
        apiKey: env.ANTHROPIC_API_KEY || "",
        baseUrl: env.ANTHROPIC_BASE_URL || DEFAULTS.anthropicBaseUrl,
        model: env.AI_MODEL || env.ANTHROPIC_MODEL || DEFAULTS.anthropicModel,
        ...base,
      };
    case "replit":
      return {
        provider,
        wire,
        apiKey: env.AI_INTEGRATIONS_ANTHROPIC_API_KEY || "",
        baseUrl: env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL || DEFAULTS.anthropicBaseUrl,
        model: env.AI_MODEL || env.ANTHROPIC_MODEL || DEFAULTS.anthropicModel,
        ...base,
      };
    case "off":
    default:
      return {
        provider: "off",
        wire,
        apiKey: "",
        baseUrl: "",
        model: env.AI_MODEL || DEFAULTS.anthropicModel,
        ...base,
      };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Pure: request builders + response parsers
// ────────────────────────────────────────────────────────────────────────────

/** Split out the leading system message(s) for the Anthropic wire. */
export function splitSystem(messages: AntMessage[]): {
  system: string;
  rest: { role: "user" | "assistant"; content: string }[];
} {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const rest = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  return { system, rest };
}

export function buildOpenAIRequest(
  messages: AntMessage[],
  cfg: AntAgentConfig,
  opts: AntChatOptions = {},
): AntHttpRequest {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg.apiKey}`,
  };
  // OpenRouter attribution (harmless on other OpenAI-compatible endpoints).
  if (cfg.appUrl) headers["HTTP-Referer"] = cfg.appUrl;
  if (cfg.appTitle) headers["X-Title"] = cfg.appTitle;

  const body: Record<string, unknown> = {
    model: opts.model || cfg.model,
    messages,
    max_tokens: opts.maxTokens ?? cfg.maxTokens,
    temperature: opts.temperature ?? cfg.temperature,
  };
  if (opts.json) body.response_format = { type: "json_object" };

  return {
    url: `${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`,
    headers,
    body: JSON.stringify(body),
  };
}

export function buildAnthropicRequest(
  messages: AntMessage[],
  cfg: AntAgentConfig,
  opts: AntChatOptions = {},
): AntHttpRequest {
  const { system, rest } = splitSystem(messages);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-api-key": cfg.apiKey,
    "anthropic-version": cfg.anthropicVersion,
  };

  const body: Record<string, unknown> = {
    model: opts.model || cfg.model,
    max_tokens: opts.maxTokens ?? cfg.maxTokens,
    temperature: opts.temperature ?? cfg.temperature,
    messages: rest,
  };
  if (system) body.system = system;

  return {
    url: `${cfg.baseUrl.replace(/\/$/, "")}/v1/messages`,
    headers,
    body: JSON.stringify(body),
  };
}

export function buildRequest(
  messages: AntMessage[],
  cfg: AntAgentConfig,
  opts: AntChatOptions = {},
): AntHttpRequest {
  return cfg.wire === "anthropic"
    ? buildAnthropicRequest(messages, cfg, opts)
    : buildOpenAIRequest(messages, cfg, opts);
}

export function parseOpenAIResponse(json: unknown): string {
  const choices = (json as any)?.choices;
  const text = choices?.[0]?.message?.content;
  if (typeof text !== "string") {
    throw new AntAgentRequestError("OpenAI-compatible response had no message content");
  }
  return text;
}

export function parseAnthropicResponse(json: unknown): string {
  const content = (json as any)?.content;
  if (Array.isArray(content)) {
    const text = content
      .filter((b: any) => b?.type === "text" && typeof b.text === "string")
      .map((b: any) => b.text)
      .join("");
    if (text) return text;
  }
  throw new AntAgentRequestError("Anthropic response had no text content");
}

export function parseResponse(wire: AntAgentWire, json: unknown): string {
  return wire === "anthropic" ? parseAnthropicResponse(json) : parseOpenAIResponse(json);
}

/**
 * Best-effort extraction of a JSON object/array from model text. Strips
 * ```json fences and, failing a direct parse, grabs the outermost {...}/[...]
 * span. Throws if nothing parses.
 */
export function extractJson<T = unknown>(text: string): T {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // fall through to span extraction
  }
  const firstObj = cleaned.indexOf("{");
  const firstArr = cleaned.indexOf("[");
  let start = -1;
  let open = "{";
  let close = "}";
  if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
    start = firstArr;
    open = "[";
    close = "]";
  } else if (firstObj !== -1) {
    start = firstObj;
  }
  if (start !== -1) {
    const end = cleaned.lastIndexOf(close);
    if (end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
  }
  throw new AntAgentRequestError(`Could not extract JSON from model output: ${text.slice(0, 200)}`);
}

export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

// ────────────────────────────────────────────────────────────────────────────
// Pure: CLI provider (subprocess) helpers
// ────────────────────────────────────────────────────────────────────────────

/**
 * Flatten a chat into a single prompt string for a one-shot CLI call.
 * A lone user message is passed through verbatim; system text becomes a
 * preamble; multi-turn conversations are labelled by role.
 */
export function flattenMessagesToPrompt(messages: AntMessage[]): string {
  const { system, rest } = splitSystem(messages);
  if (rest.length === 1 && rest[0].role === "user") {
    return system ? `${system}\n\n${rest[0].content}` : rest[0].content;
  }
  const turns = rest
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n");
  return system ? `${system}\n\n${turns}` : turns;
}

/** Build the argv + prompt for a CLI invocation. Pure — no spawning. */
export function buildCliInvocation(
  messages: AntMessage[],
  cfg: AntAgentConfig,
  opts: AntChatOptions = {},
): { command: string; args: string[]; prompt: string } {
  const prompt = flattenMessagesToPrompt(messages);
  const args = [...cfg.cliArgs];
  if (cfg.cliOutputFormat === "json" && !args.includes("--output-format")) {
    args.push("--output-format", "json");
  }
  const model = opts.model || cfg.model;
  if (model && !args.includes("--model")) {
    args.push("--model", model);
  }
  // End-of-options separator so a prompt beginning with "-" / "--" can never be
  // parsed as a CLI flag (defense-in-depth; the prompt is model/user-controlled).
  if (!args.includes("--")) args.push("--");
  args.push(prompt); // prompt is the final positional arg
  return { command: cfg.cliCommand, args, prompt };
}

/**
 * Extract the assistant text from CLI stdout. In JSON mode this reads the
 * `result` field of the Claude Code envelope (and throws on `is_error`); in
 * text mode it returns the trimmed stdout. Non-JSON stdout falls back to raw.
 */
export function parseCliOutput(stdout: string, cfg: AntAgentConfig): string {
  if (cfg.cliOutputFormat !== "json") return stdout.trim();
  let parsed: any;
  try {
    parsed = JSON.parse(stdout.trim());
  } catch {
    return stdout.trim(); // tolerate plain-text output even in json mode
  }
  if (parsed && parsed.is_error) {
    throw new AntAgentRequestError(
      `CLI returned an error: ${parsed.result ?? parsed.error ?? "unknown"}`,
    );
  }
  if (parsed && typeof parsed.result === "string") return parsed.result;
  if (typeof parsed === "string") return parsed;
  return stdout.trim();
}

// ────────────────────────────────────────────────────────────────────────────
// RUNTIME — everything below does I/O (fetch or subprocess)
// ────────────────────────────────────────────────────────────────────────────

function mergeConfig(base: AntAgentConfig, override?: Partial<AntAgentConfig>): AntAgentConfig {
  return override ? { ...base, ...override } : base;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Resolve a neutral, writable working directory for CLI spawns. The `claude`
 * CLI is git-aware: when launched inside a git repo it touches `.git/index.lock`,
 * so multiple concurrent agent calls (e.g. a dashboard composing several widgets
 * at once) race on that lock and fail — and a killed/timed-out child can leave a
 * STALE lock that then breaks every later git op in the repo. Spawning the CLI
 * OUTSIDE the repo removes all git interaction; these one-shot prompts inline all
 * their context, so the CLI never needs repo files. Cached after first creation.
 */
let _cliCwd: string | null | undefined;
async function cliSpawnCwd(): Promise<string | undefined> {
  if (_cliCwd !== undefined) return _cliCwd ?? undefined;
  try {
    const { tmpdir } = await import("node:os");
    const { mkdirSync } = await import("node:fs");
    const path = await import("node:path");
    const dir = path.join(tmpdir(), "ant-cli");
    mkdirSync(dir, { recursive: true });
    _cliCwd = dir;
  } catch {
    _cliCwd = null; // fall back to the process cwd if tmp isn't usable
  }
  return _cliCwd ?? undefined;
}

/**
 * Run the prompt through the local CLI (e.g. `claude -p ...`) and return the
 * assistant text. Uses your logged-in subscription — no API key, no per-token
 * API billing. Requires the CLI installed and authenticated on the host.
 */
async function runCliChat(
  messages: AntMessage[],
  cfg: AntAgentConfig,
  opts: AntChatOptions,
): Promise<string> {
  const { execFile } = await import("node:child_process");
  const { command, args } = buildCliInvocation(messages, cfg, opts);
  const cwd = await cliSpawnCwd();
  let lastErr: unknown;

  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    try {
      const stdout = await new Promise<string>((resolve, reject) => {
        const child = execFile(
          command,
          args,
          { cwd, timeout: cfg.cliTimeoutMs, maxBuffer: 64 * 1024 * 1024 },
          (err, stdout, stderr) => {
            if (err) {
              const notFound = (err as NodeJS.ErrnoException).code === "ENOENT";
              const msg = notFound
                ? `CLI command not found: "${command}". Install it or set AI_CLI_COMMAND.`
                : `CLI exited with error: ${err.message}${stderr ? ` — ${stderr}` : ""}`;
              const e = new AntAgentRequestError(msg);
              // ENOENT will never succeed on retry — mark it non-retryable.
              if (notFound) (e as { nonRetryable?: boolean }).nonRetryable = true;
              reject(e);
              return;
            }
            resolve(stdout);
          },
        );
        if (opts.signal) {
          opts.signal.addEventListener("abort", () => child.kill(), { once: true });
        }
      });
      return parseCliOutput(stdout, cfg);
    } catch (err) {
      lastErr = err;
      // Don't waste backoff cycles on failures that can't recover.
      if (opts.signal?.aborted || (err as { nonRetryable?: boolean })?.nonRetryable) {
        throw err;
      }
      if (attempt < cfg.maxRetries) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
    }
  }
  if (lastErr instanceof Error) throw lastErr;
  throw new AntAgentRequestError("CLI request failed");
}

/**
 * Send a chat completion and return the raw assistant text.
 * Resolves the provider from env on every call (so it picks up runtime changes),
 * unless you pass `opts.config` to override.
 */
export async function antChat(messages: AntMessage[], opts: AntChatOptions = {}): Promise<string> {
  const cfg = mergeConfig(resolveAntAgentConfig(), opts.config);

  if (cfg.provider === "off") {
    throw new AntAgentDisabledError();
  }
  if (cfg.wire === "cli") {
    return runCliChat(messages, cfg, opts);
  }
  if (!cfg.apiKey) {
    throw new AntAgentRequestError(`AntAgent: missing API key for provider "${cfg.provider}"`);
  }

  const req = buildRequest(messages, cfg, opts);
  let lastErr: unknown;

  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    const signal = opts.signal ?? AbortSignal.timeout(cfg.timeoutMs);
    try {
      const res = await fetch(req.url, {
        method: "POST",
        headers: req.headers,
        body: req.body,
        signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        if (isRetryableStatus(res.status) && attempt < cfg.maxRetries) {
          lastErr = new AntAgentRequestError(`HTTP ${res.status}`, res.status, errBody);
          await sleep(400 * 2 ** attempt);
          continue;
        }
        throw new AntAgentRequestError(
          `AntAgent request failed: HTTP ${res.status}`,
          res.status,
          errBody,
        );
      }

      const json = await res.json();
      return parseResponse(cfg.wire, json);
    } catch (err) {
      lastErr = err;
      if (err instanceof AntAgentRequestError && err.status && !isRetryableStatus(err.status)) {
        throw err;
      }
      if (attempt < cfg.maxRetries) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
    }
  }

  if (lastErr instanceof Error) throw lastErr;
  throw new AntAgentRequestError("AntAgent request failed");
}

/** Send a chat completion and parse the assistant text as JSON. */
export async function antJson<T = unknown>(
  messages: AntMessage[],
  opts: AntChatOptions = {},
): Promise<T> {
  const text = await antChat(messages, { ...opts, json: true });
  return extractJson<T>(text);
}

/** True when AI is enabled (provider !== "off") in the current environment. */
export function isAntAgentEnabled(env: Env = process.env): boolean {
  return pickProvider(env) !== "off";
}
