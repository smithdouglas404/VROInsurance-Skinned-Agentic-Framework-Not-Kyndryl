---
name: Anthropic structured-output schema complexity
description: Why generateObject calls hang/abort or return "Schema is too complex" against Anthropic (gateway OR direct API key), and the fix.
---

# generateObject schemas must avoid many `.optional()`/nullable/nested fields

The managed Anthropic structured-output endpoint also rejects array bounds
emitted as JSON Schema `maxItems`, even for a small required-field schema.
Use a simple transport schema for generation, then parse the response against
the full bounded application schema before saving it.

**Why:** A live opportunity discovery request returned HTTP 400 for `maxItems`,
while a minimal request to the same model succeeded. It was not an account,
credential or browser-session failure.

**How to apply:** Keep maximum counts/text lengths and required business
validation enforced locally. Do not remove validation to make a provider accept
the request, and do not substitute fabricated questions when a response fails it.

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

## Open-ended objects and native output format

Open-ended records are not compatible with Anthropic's native output-format schema restrictions. Use JSON-tool mode when a genuinely dynamic research payload cannot be expressed as a closed object, retaining local SDK validation.

**Why:** Authentication can succeed while the document request fails on `additionalProperties: object`; a text-only connection test does not exercise this constraint.

**How to apply:** Verify the actual schema and provider options against the selected live model with a short prompt. Do not treat a successful text request as verification of structured document analysis.

## Long document output needs an actively consumed stream

Large non-streaming document responses can hit the HTTP client's five-minute headers timeout even when the application deadline is longer. Stream long responses rather than only increasing the abort timer.

**Why:** Full annual-report generation exceeded both the original two-minute application timer and the client's headers timeout. With this AI SDK version, awaiting `streamObject().object` alone does not drain the stream and can leave completion unresolved.

**How to apply:** Actively consume `partialObjectStream`, handle the object promise rejection while consuming, then await the validated complete object. Verify receipt of actual partial responses, not just an open connection.
