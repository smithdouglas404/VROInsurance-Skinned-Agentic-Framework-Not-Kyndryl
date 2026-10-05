---
name: Owner-directed data changes
description: Keep business-data reviews read-only until the owner explicitly directs the correction.
---

**Rule:** Treat data audits as read-only unless the owner specifically authorizes a correction. Do not infer intended business values, remap relationships, or manufacture missing values. Report confirmed discrepancies and ask how the owner wants them handled.

**Why:** The owner explicitly said they are the human in the loop and corrections must not be made by guessing on their behalf.

**How to apply:** This covers tenant-specific project statuses, resource allocations, business-case links and scores, and other portfolio facts. A display change that alters how missing data is interpreted also needs approval.

**Confirmed handling:** When allocation is missing or invalid, show “Unspecified” and exclude it from assigned FTE; leave the stored allocation unchanged.
