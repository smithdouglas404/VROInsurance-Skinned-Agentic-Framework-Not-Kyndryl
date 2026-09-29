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