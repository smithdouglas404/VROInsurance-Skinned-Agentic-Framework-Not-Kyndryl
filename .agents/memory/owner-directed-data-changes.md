---
name: Owner-directed data changes
description: Keep business-data reviews read-only until the owner explicitly directs the correction.
---

**Rule:** Treat data audits as read-only unless the owner specifically authorizes a correction. Do not infer intended business values, remap relationships, or manufacture missing values. Report confirmed discrepancies and ask how the owner wants them handled.

**Why:** The owner explicitly said they are the human in the loop and corrections must not be made by guessing on their behalf.

**How to apply:** This covers tenant-specific project statuses, resource allocations, business-case links and scores, and other portfolio facts. A display change that alters how missing data is interpreted also needs approval.

**Tenant isolation rule:** Making repair logic reusable across tenants is not permission to run repairs across all tenants. Keep another company's demo data read-only unless the owner explicitly authorizes changes to that tenant.

**Why:** The owner emphasized that Prudential must not be cross-contaminated while preparing a demo. Shared behavior must never imply shared company facts or an automatic bulk data rewrite.

**How to apply:** Use explicit tenant IDs, perform isolation checks with read-only queries, and do not switch the active tenant, reseed, refresh source facts, or apply another company's corrections as part of an unrelated repair.

**Recovery note:** A Replit checkpoint rollback does not restore the development database by default; the owner must select **Database** under **Additional rollback options**.

**Why:** A code rollback can leave PostgreSQL rows untouched, so checking the live database alone cannot establish whether a prior checkpoint contains the missing data.

**How to apply:** For data-recovery requests, first establish whether the database option was selected and which checkpoint was used. Do not conclude data is unrecoverable based only on the current database.
