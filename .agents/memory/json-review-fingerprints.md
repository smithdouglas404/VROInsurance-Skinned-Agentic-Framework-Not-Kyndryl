---
name: JSON review fingerprints
description: Stable immutable-preview hashing across PostgreSQL JSONB round trips
---

Canonicalize object keys recursively before hashing immutable review previews or comparing idempotent request content; preserve array order.

**Why:** PostgreSQL JSONB can reorder object keys. A preview that passed in-memory tests failed its real database retry check because ordinary JSON serialization produced a different hash for equivalent content.

**How to apply:** Use canonical content hashes for saved review snapshots, stale-write detection and retry comparison. Include a real database round-trip test; pure object tests alone do not catch storage normalization.
