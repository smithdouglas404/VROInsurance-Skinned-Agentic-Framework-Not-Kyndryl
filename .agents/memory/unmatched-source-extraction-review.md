---
name: Unmatched source-extraction review
description: Preserve extracted candidates and provenance so unmatched source evidence can be audited later.
---

When recording extraction coverage, retain the original candidate rows and their source locations, including unmatched items. Keep unmatched rows outside the application-ready allowlist until they are verified; do not retain only aggregate matched/unmatched counts.

**Why:** A later review cannot verify the original unmatched candidates if only counts survive. Reconstructing facts from the source can still add useful verified evidence, but it is not equivalent to auditing those exact candidates.

**How to apply:** Persist raw candidates with page/section provenance, record each review outcome separately, and distinguish exact-match counts from facts reconstructed directly from the source.
