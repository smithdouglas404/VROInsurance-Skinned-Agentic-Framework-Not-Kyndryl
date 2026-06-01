---
name: Zero-cost AI via Claude CLI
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

**Rule:** `AI_PROVIDER=off` must throw, and with no key + no CLI command + no explicit
provider, resolution defaults to `off` — never guess a paid provider.

`AntAgent.md` (repo root) is the portable, copy-paste doc; it leads with the CLI path.
