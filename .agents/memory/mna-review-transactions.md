---
name: M&A review transaction boundaries
description: Prevent committed human reviews from being falsely reported as failed.
---
Every audit write required to describe an accepted candidate and its new opportunity belongs in the same transaction as that acceptance. Only best-effort insight refresh may run after commit; its failure must not change the saved review's successful response.

**Why:** A post-commit opportunity audit can fail after the review has already saved, producing a false error followed by an already-reviewed conflict on retry.

**How to apply:** Fault-inject each distinct audit write and confirm the entire acceptance rolls back. Separately fail post-commit refresh and confirm the review still returns success with complete persisted audit history and no finance-ledger change.
