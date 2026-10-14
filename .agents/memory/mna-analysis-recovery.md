---
name: M&A analysis recovery
description: Credit-safe interruption handling, claim-time deadlines and atomic output publication.
---
Recover abandoned M&A analysis as an explicit failure, not automatic provider replay. Retain older partial findings and review items, and warn that an interrupted provider call may already have been charged.

**Why:** A missing response does not establish whether the provider finished. Automatically repeating the run could repeat billable work or create duplicate actions.

**How to apply:** Measure stale execution from worker claim time, not when work entered a queue. Sweep periodically as well as at startup so recently abandoned jobs eventually recover. Fence late provider responses and publish findings, actions, notifications and completion atomically; a worker that lost its claim cannot publish. Explicit retries are new runs, not rewrites of historical ones.
