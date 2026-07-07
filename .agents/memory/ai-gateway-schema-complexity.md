---
name: Anthropic structured-output schema complexity
description: Why generateObject calls hang/abort or return "Schema is too complex" against Anthropic (gateway OR direct API key), and the fix.
---

# generateObject schemas must avoid many `.optional()`/nullable/nested fields

When calling `generateObject` (Vercel AI SDK) against Anthropic, a zod schema with
**many `.optional()`/`.nullable()` fields** (especially combined with a **nested
object**) is rejected with **"AI_APICallError: Schema is too complex."** This is
**NOT gateway-specific** — it happens on the Replit AI-integration Anthropic
gateway AND on a **direct `ANTHROPIC_API_KEY`** (`createAnthropic({apiKey})`).
Confirmed against `claude-haiku-4-5`.

The failure is **masked by the section abort timeout**: with a large prompt each
rejected attempt is slow (~40s for ~135k input), and the SDK's default retries
push total time past the `abortSignal` deadline, so the surfaced error is the
misleading **"This operation was aborted"** — looking like a slow/hung model when
the real cause is the schema. Repro with a SMALL prompt + `maxRetries:0` to see
the true "Schema is too complex" fast.

**Why:** each `.optional()` becomes an `anyOf`/union in the generated JSON schema;
enough of them blow the gateway's schema-complexity budget. It is the optionals,
not the field count: a ~17-field object with all fields **required** is accepted
and returns in ~5–7s, while the same object with ~16 optionals fails fast (no
abort) or aborts (with a timeout signal).

**How to apply:** for structured-output calls, make schema fields **required**
(drop `.optional()`/`.nullable()`), **flatten nested objects** into top-level
fields, and prompt the model to fill every field with `"unknown"`/estimates when
data is missing. Keep the *consumer* permissive and let a downstream
reconcile/merge/`cleanValue()` step sanitize `"unknown"` placeholders — so a
fully-populated model response stays non-destructive. Drop schema fields that have
their own defaults downstream rather than carrying them optional. A tiny schema
(2–3 fields) works fine optional; the limit bites once you stack ~10+ optionals or
add nesting. Verify a schema change against the LIVE API, not just typecheck —
this failure is invisible to `tsc`.
