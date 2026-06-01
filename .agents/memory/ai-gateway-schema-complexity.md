---
name: AI-integration gateway schema complexity
description: Why generateObject calls hang/abort or return "Schema is too complex" against the Replit AI-integration (modelfarm) Anthropic gateway, and the fix.
---

# generateObject schemas must avoid many `.optional()` fields

When calling `generateObject` (Vercel AI SDK) against the Replit AI-integration
Anthropic gateway (client built from `AI_INTEGRATIONS_ANTHROPIC_API_KEY` /
`AI_INTEGRATIONS_ANTHROPIC_BASE_URL`), a zod schema with **many `.optional()`
fields** is rejected by the gateway with **"Schema is too complex."** With an
`abortSignal` set, the rejection retries internally and surfaces instead as
**"This operation was aborted"** at the timeout — so the symptom can look like a
slow/hung model when the real cause is the schema.

**Why:** each `.optional()` becomes an `anyOf`/union in the generated JSON schema;
enough of them blow the gateway's schema-complexity budget. It is the optionals,
not the field count: a ~17-field object with all fields **required** is accepted
and returns in ~5–7s, while the same object with ~16 optionals fails fast (no
abort) or aborts (with a timeout signal).

**How to apply:** for structured-output calls through this gateway, make schema
fields **required** (drop `.optional()`). Keep the *consumer* TypeScript type
optional/permissive and let a downstream reconcile/merge step clamp and validate —
so a fully-populated model response stays non-destructive. A tiny schema (2–3
fields) works fine optional; the limit bites once you stack ~10+ optionals.
Verify a schema change against the live gateway, not just typecheck — this failure
is invisible to `tsc`.
