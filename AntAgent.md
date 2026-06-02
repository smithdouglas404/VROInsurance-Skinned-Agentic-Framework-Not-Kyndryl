# AntAgent — a portable, SDK-free AI call harness

**Give this file to any AI (Claude Code, Cursor, etc.) and say: "implement AntAgent in this app."**

AntAgent routes **every** LLM call through one choke point so an app can switch
between transports with a single env var. Its headline feature is the **`cli`
provider**: it shells out to the **Claude Code CLI** (`claude -p ...`) which runs on
your **Pro/Max subscription** — **no API key, no per-token API bill** — and returns
the answer like any other LLM call. Your app gets real structured data back without
ever touching a paid API.

Other transports (OpenRouter, raw Anthropic/OpenAI, a platform AI gateway, or OFF)
are supported behind the same interface, but they bill per token. **Use `cli` to
spend nothing beyond your existing subscription.**

What you get:

1. **Zero-API-cost generation** via your Claude subscription (the `cli` provider).
2. **One interface, many backends** — swap providers without touching call sites.
3. **A real off-switch** — `AI_PROVIDER=off` makes every call throw.
4. **No SDK lock-in** — plain `fetch` + a subprocess. No vendor SDKs to install.

---

## 1. The `cli` provider (recommended — uses your subscription, $0 API)

The CLI provider spawns the locally-installed `claude` binary in non-interactive
"print" mode and parses its JSON envelope:

```bash
claude -p "<your prompt>" --output-format json
# → {"type":"result","is_error":false,"result":"<the answer>", ...}
```

AntAgent does this for you and hands back `result`. To use it:

```bash
# 1. Install + log in to the Claude Code CLI ONCE on the machine that runs the app:
npm i -g @anthropic-ai/claude-code
claude            # follow the login prompt (uses your Pro/Max subscription)

# 2. Turn the provider on:
AI_PROVIDER=cli
```

That's it — no `ANTHROPIC_API_KEY`, no `OPENROUTER_API_KEY`. Optional knobs:

```bash
AI_CLI_COMMAND=claude              # the executable (default "claude")
AI_CLI_ARGS="-p"                   # base args (default "-p"; AntAgent adds the rest)
AI_CLI_OUTPUT_FORMAT=json          # json (default) reads .result; text returns raw stdout
AI_CLI_TIMEOUT_MS=180000           # CLI generations can be slow; default 3 min
AI_MODEL=claude-opus-4-1           # optional; empty = the CLI's own default model
```

> **Important — where it runs.** The `cli` provider only works on a host where the
> `claude` CLI is installed **and logged in**. That's your dev machine (or any box
> where you've run `claude` and authenticated). It does **not** work on a stock
> deployment server that has no CLI / no login. For production, either (a) install +
> authenticate the CLI on that host, or (b) generate the data with the CLI offline
> and feed the resulting JSON into your app's import path (see §6).

### Headless / production auth (`CLAUDE_CODE_OAUTH_TOKEN`)

A deployment has no interactive login. To run the `cli` provider there, mint a
long-lived subscription token **once** on a logged-in machine and set it as a
deployment secret:

```bash
claude setup-token            # prints a CLAUDE_CODE_OAUTH_TOKEN
# → set CLAUDE_CODE_OAUTH_TOKEN + AI_PROVIDER=cli as deployment secrets
```

`@anthropic-ai/claude-code` is a runtime dependency, so the `claude` binary ships
with the deployment automatically; the token authenticates it without a login.

### Tenant-wide routing (`getModel` / `getAnthropic`)

`AI_PROVIDER=cli` now routes **all** tenant-facing AI onto your subscription, not
just the white-label data generation. Every tenant AI feature (executive insights,
Ask-PM, business-case AIOps, layout compose, copilot, AI ingestion) builds its
AI-SDK model via `getModel(modelId)` / `getAnthropic()` in `server/aiModels.ts`:

- `AI_PROVIDER` unset/default → the AI-integrations Anthropic **gateway** (paid),
  byte-for-byte the previous behavior.
- `AI_PROVIDER=cli` → a custom `LanguageModelV3` (`server/cliModel.ts`) that shells
  every `generateObject` / `generateText` / `streamObject` / `streamText` call to
  the `claude` CLI. Object generation is preserved (the SDK's JSON schema is
  injected into the prompt); **streaming is buffered** (the full answer arrives as
  one chunk) and **app-defined tool calls are dropped** (chat degrades to a single
  text answer) — accepted tradeoffs for $0 API cost.

---

## 2. Usage (identical for every provider)

```ts
import { antChat, antJson, isAntAgentEnabled, AntAgentDisabledError } from "./antAgent";

// Plain text
const reply = await antChat([
  { role: "system", content: "You are terse." },
  { role: "user", content: "Name three primary colors." },
]);

// Structured JSON back — this is the white-label / data-generation use case.
// (strips ```json fences and reads the CLI's result envelope for you)
type Company = { name: string; divisions: string[] };
const data = await antJson<Company>([
  { role: "system", content: "Return ONLY minified JSON: {name, divisions[]}." },
  { role: "user", content: "Summarize Acme Corp." },
]);

if (!isAntAgentEnabled()) {
  // provider=off → skip the AI feature / run a deterministic fallback
}
```

`antChat` resolves config from env on **every** call, so flipping `AI_PROVIDER` takes
effect immediately. Failures throw `AntAgentRequestError`; `provider=off` throws
`AntAgentDisabledError`. **Nothing is ever faked** — on error it throws, it never
returns placeholder data.

---

## 3. The other transports (API-billed alternatives)

Set one of these only if you *want* to pay per token. Inference precedence when
`AI_PROVIDER` is unset: `cli (if AI_CLI_COMMAND set) → openrouter → openai →
anthropic → replit → off`.

| Transport | Wire | Endpoint | Key env |
|---|---|---|---|
| **cli** | subprocess | `claude -p … --output-format json` | *(none — subscription)* |
| **openrouter** | OpenAI-compatible | `POST {base}/chat/completions` | `OPENROUTER_API_KEY` |
| **openai** | OpenAI-compatible | `POST {base}/chat/completions` | `OPENAI_API_KEY` (+ `OPENAI_BASE_URL` for Groq/Together/local) |
| **anthropic** | Anthropic Messages | `POST {base}/v1/messages` | `ANTHROPIC_API_KEY` |
| **replit** | Anthropic Messages | platform gateway | `AI_INTEGRATIONS_ANTHROPIC_API_KEY` + `AI_INTEGRATIONS_ANTHROPIC_BASE_URL` |
| **off** | — | throws `AntAgentDisabledError` | — |

```bash
# Example: OpenRouter (one key → hundreds of models, but billed per token)
AI_PROVIDER=openrouter
OPENROUTER_API_KEY=sk-or-...
AI_MODEL=anthropic/claude-3.5-sonnet
AI_APP_URL=https://your-app.example     # optional attribution
AI_APP_TITLE=Your App Name

# Shared tunables (all optional)
AI_MAX_TOKENS=2048
AI_TEMPERATURE=0.2
AI_TIMEOUT_MS=60000      # HTTP transports
AI_MAX_RETRIES=2
```

**Never hard-code keys** — read them from the environment / secret store only.

---

## 4. Design rules (so a future AI implements it consistently)

- **One choke point.** All model calls go through `antChat` / `antJson`. No feature
  imports a vendor SDK directly — that's what makes the off-switch and provider
  swapping actually work.
- **Pure core, thin I/O shell.** Config resolution, request/argv building, and
  response parsing are **pure functions** (no `fetch`, no spawn) and unit-tested with
  no network and no credits. Only two functions touch the outside world: the `fetch`
  caller and the `execFile` caller.
- **Fail loud, never fabricate.** On error, throw — do not return fake/placeholder
  data. `provider=off` must throw.
- **No accidental billing.** With no key, no CLI command, and no explicit provider,
  resolve to `off` rather than guessing a paid provider.
- **Secrets from env only.** Never log keys; never commit them.

---

## 5. Testing without spending a cent

Test the pure helpers — no network, no subprocess, no credits:

- `pickProvider(env)` / `resolveAntAgentConfig(env)` — pass fake env, assert resolution.
- `buildCliInvocation` — assert the command + argv (`-p --output-format json … prompt`).
- `parseCliOutput` — feed a canned `{result: "..."}` envelope, assert the text; feed
  `{is_error:true}`, assert it throws.
- `buildOpenAIRequest` / `buildAnthropicRequest` — assert URL, headers, body shape.
- `parse*Response` / `extractJson` — feed canned JSON / fenced text, assert output.

You only need a live, logged-in CLI for an optional end-to-end smoke test.

---

## 6. Companion: the no-AI import path

The `cli` provider and the off-switch pair with a **deterministic import path**: when
a host can't run the CLI (e.g. a bare production server), generate the data with the
CLI **offline**, then have the app **store + apply** that JSON with all paid AI passes
skipped — while keeping every *deterministic* (non-AI) transform running so the result
is still fully populated.

Rule of thumb: **thread a `skipAi` flag through your apply pipeline** that gates only
the calls that hit a model — never the free, deterministic logic. `AI_PROVIDER=off`
enforces the same intent at the call site as a safety net.

---

## 7. Drop-in module

A complete reference implementation lives at **`server/antAgent.ts`** (plain `fetch` +
`node:child_process`, no dependencies, Node 18+). Copy that file into any
TypeScript/Node project and set the env vars above. For other languages, port the same
pieces: resolve config → build request/argv → call (fetch **or** subprocess) → parse.
