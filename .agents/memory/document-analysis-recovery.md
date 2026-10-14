---
name: Document analysis recovery
description: Credit-safe retries and ambiguous interruption handling for uploaded reports.
---

Persist successful AI outputs before downstream writes, including each grounding group/window, and reuse them on an explicit retry. Do not treat an empty, successfully validated extraction as missing.

**Why:** grounding is several concurrent, independently billable calls. Retrying an entire report after a single failed scan needlessly repeats successful work.

**How to apply:** keep checkpoints scoped to the exact input snapshot; fail visibly on exhausted scans in the job path, and wait for all parallel calls to settle before releasing the job lock or permitting retry.

Do not automatically replay an AI phase interrupted by a server process exit. Recover it as an explicit retry with a warning that the interrupted call may already have reached the provider.

**Why:** the database cannot prove whether a provider completed a call whose result was never saved. Exactly-once billing cannot be guaranteed across that interruption without provider-supported idempotency.

**How to apply:** distinguish a browser disconnect (work continues, reconnect only polls) from server interruption (reuse saved checkpoints, acknowledge ambiguous unfinished work). Never classify a job owned by another live worker as interrupted.

Bind saved grounding facts to the exact uploaded content, not just filenames. Store a content snapshot hash on new facts; for legacy rows, reuse only when filenames match and extraction is newer than every guarded upload, then persist the computed hash during reuse.

**Why:** replacing a report under the same filename must invalidate old facts, while older successfully extracted facts should not be needlessly scanned again when the upload history proves they are still current.

**How to apply:** compare the immutable job snapshot with current uploads before cache reuse, prefer a content hash, and use upload timestamps only as a compatibility bridge for pre-hash rows.

For PostgreSQL checkpoint merges that pass a dynamic key to `jsonb_build_object`, explicitly cast the bind parameter to `text` (and the value to `jsonb`).

**Why:** the variadic JSON builder cannot infer an untyped key parameter and fails with `could not determine data type of parameter`; the job then fails before its checkpoint is durable.

**How to apply:** exercise the real database write in retry tests and assert the saved nested JSON, not only that the provider result was produced.

Full-report grounding must serialize provider calls within a job and back off on rate limits; checkpoint successful group/window results so the slower retry does not rescan completed work.

**Why:** launching all extraction groups together exceeded the provider's request limit on large reports, while serialized retries proceeded without repeating saved windows.

**How to apply:** keep each job's provider-call queue bounded to one request at a time, honor `Retry-After` when supplied, use a bounded fallback delay, and never reduce the requested window coverage just to mask rate limiting.

Rate-limit cooldown must cover every queued category; oversized schema failures and timeouts should immediately use smaller overlapping windows rather than repeating the same large request.

**Why:** A short per-category delay let other categories keep hitting the same limit. A strategy scan then failed on timeout after an earlier schema error while the all-settled job continued displaying progress for healthy categories.

**How to apply:** share cooldown through the serialized provider queue, retain all saved windows, and inspect category-level failures before reporting a running job as error-free. Wait for healthy categories to settle before restarting and explicitly retrying failed work.

Retain bounded raw analysis text before parsing, but only reuse a clean provider finish plus strict schema-valid JSON. Removing a whole Markdown JSON fence is safe; reconstructing missing braces, fields, or truncated suffixes is not.

**Why:** a paid response can fail SDK object parsing before a successful-output checkpoint exists. Saved source documents cannot recover that lost response, and partial-JSON repair can falsely imply completion.

**How to apply:** stream text into private, time-limited storage and attempt local recovery on explicit retry before a new paid call. Never expose raw responses or provider parser errors through job APIs or logs. Operator recovery must use the same queue instead of bypassing its retention and locking.

Treat downstream completion as part of recovery validation, not just JSON parsing. Invalid dates and nested collections must fail local reuse, while an explicitly authorized retry can replace that unusable response.

**Why:** syntactically valid research can still throw during milestone or feature completion, otherwise trapping every retry in the same saved response.

**How to apply:** validate consumed fields and date ranges, catch both parsing and completion failures in the reuse branch, and test with nonempty project structures.

The AI SDK text-streaming default error callback logs provider errors before application catches sanitize them.

**Why:** provider exceptions can embed private response bodies or credentials; sanitizing only the final job error does not prevent that earlier leak.

**How to apply:** supply an explicitly redacted or silent stream error callback, and exercise the real SDK with a throwing mock provider while capturing logs.
