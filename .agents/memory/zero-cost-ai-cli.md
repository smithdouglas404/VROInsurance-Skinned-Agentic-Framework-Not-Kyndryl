---
name: AI provider routing + zero-cost CLI
description: How to get LLM output without paid API credits when only a Claude subscription is available
---

# Zero-cost AI generation (subscription, no API key)

When the user has a Claude Pro/Max **subscription** but **no API key** (and is
frustrated about paid AI usage), do NOT reach for OpenRouter, the Replit AI gateway,
or any per-token API — they all bill. Two zero-API-cost paths exist:

1. **Shell out to the local `claude` CLI.** `claude -p "<prompt>" --output-format json`
   returns `{"type":"result","is_error":false,"result":"<answer>",...}` and runs on the
   subscription. `server/antAgent.ts` wraps this as the `cli` provider (`AI_PROVIDER=cli`)
   and returns parsed text/JSON like any LLM call. Use `execFile` (argv array, never a
   shell) and put a `--` end-of-options separator before the prompt so a model/user
   prompt starting with `-`/`--` can't be parsed as a flag.
   **Why:** the prompt is fully model/user-controlled — defense-in-depth against arg
   injection. ENOENT (binary missing) is non-retryable; abort is non-retryable.
   **Limit:** only works where the `claude` CLI is installed AND logged in (dev/local),
   NOT a stock deployment server.

2. **No-AI import path.** Thread a `skipAi` flag through the apply/enrich pipeline
   (`applyWhiteLabel` → `enrichWhiteLabelData` → `ensureTenantDensity`) that gates ONLY
   the model-hitting passes (strategy facts, project realism, observability, value-stream
   naming, the lone executive-insight call) while keeping every deterministic pass
   (date re-anchor, segment floor, density fill, vs metrics, health signals, business-case
   risk). Generate the JSON offline with the CLI, POST it to `/api/white-label/import`,
   apply with `skipAi:true` → fully populated tenant at zero credits. Deploy-safe.

**Rule:** Explicit provider selection must win over the mere presence of a saved API key, including in wizard-specific model factories.
**Why:** A stale direct Anthropic key previously overrode the Replit selection and blocked document analysis with an authentication error.
**How to apply:** Never automatically fall back between billed providers on authentication failure; honor the selected provider and obtain approval before switching billing accounts.

**Provider routing gotcha (bit us):** `AI_PROVIDER` in `pickProvider` (antAgent.ts)
is explicit-wins. The white-label ENRICHMENT passes (value-stream naming,
observability, realism, business-case risk — all `antChat()`/`resolveAntAgentConfig`
based) follow it. So if the user gives a direct `ANTHROPIC_API_KEY` and wants "their"
Anthropic used, set **`AI_PROVIDER=anthropic`** (or leave it unset so it infers
`anthropic` from the key). Setting `AI_PROVIDER=replit` forces those calls onto the
paid AI-integrations GATEWAY instead of the user's key. Note `aiModels.ts` TENANT
surface (executive insights/Ask-PM/copilot) ALWAYS uses the gateway regardless of
`AI_PROVIDER` (by design, for streaming/tool reliability) — only `cli` and the
whitelabel surface honor the flag.

**Completing an interrupted onboarding without a destructive re-run:** the dev-only
`POST /api/admin/observability/backfill {only:[configId]}` replays realism +
value-stream metrics/naming + observability + health-signals + business-case risk
for one tenant (poll `/status`). It does NOT regenerate the observability catalog if
`grounded_facts.observability.services` is cached — it reconciles the cache. So if an
interrupted run cached services but empty `sops`, the backfill inserts services but
SOPs stay 0; generate SOPs directly (same schema, write to `sops` + patch the cache).

**Rule:** `AI_PROVIDER=off` must throw, and with no key + no CLI command + no explicit
provider, resolution defaults to `off` — never guess a paid provider.

`AntAgent.md` (repo root) is the portable, copy-paste doc; it leads with the CLI path.
