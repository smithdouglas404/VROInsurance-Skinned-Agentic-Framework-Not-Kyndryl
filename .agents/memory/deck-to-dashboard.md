---
name: Deck-to-dashboard mapping
description: How slide-deck content (e.g. a QBR pptx) becomes tenant OKRs/OCM narrative safely.
---
Rule: when mapping a specific uploaded deck into a tenant's data, extract the content deterministically (unzip pptx, read <a:t> runs), hardcode the structured result in a seeder module, cache it in that config's grounded_facts, and replay from the cache in the enrichment pipeline (delete+reinsert with deterministic ids so re-runs converge).

**Why:** grounded_facts survives the wizard's purge+reseed, so deck-derived OKRs come back automatically after a re-apply with zero AI spend; delete+reinsert with stable ids makes the pass idempotent.

Refresh path: when a NEWER deck of the same kind is uploaded, decide via a content fingerprint (hash of normalized slide text) cached alongside the facts — same fingerprint replays with zero AI spend, a changed one triggers one AI re-extraction cached BEFORE persist; a failed extraction keeps the old facts but flags them stale (and does NOT record the new fingerprint, so the next upload retries). Legacy hand-extracted facts without a fingerprint key off the source filename.

Trap: document re-grounding rebuilds the grounded_facts blob from scratch — any deck-derived keys (and their markers) must be explicitly carried over at every extract→save call site or they are silently dropped.

**How to apply:** gate the replay on the facts key existing (no-op for other tenants); any tenant-specific UI addition (e.g. an OCM journey card) must be driven by a nullable API field so tenants without the facts render exactly as before. Watch a stale-test trap: if an earlier task intentionally removed a UI element, shared smoke tests may still assert it — make the expectation nullable rather than reverting the removal.
