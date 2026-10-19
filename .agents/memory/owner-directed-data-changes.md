---
name: Owner-directed data changes
description: Keep business-data reviews read-only until the owner explicitly directs the correction.
---

**Rule:** Treat stored business-data audits as read-only unless the owner specifically authorizes a correction. For Nextera, the owner explicitly directs filling missing underlying planning records and displaying demo values without synthetic-versus-actual labels or gates. Preserve existing owner-entered values and approval history.

**Why:** The owner corrected the presentation-only approach: “I never asked you to add these things to my screens ensure we have data.” The Nextera workspace is a synthetic demonstration, so missing internal company verification must not prevent planning-data population.

**How to apply:** Audit the selected tenant, fill missing planning fields with reproducible stored inputs, and wire existing views to those records. Do not add hardcoded numerical UI fallbacks, invent source documents, or manufacture historical human approvals.

**Presentation rule:** Do not add missing-data or provenance badges such as “Progress not reported” or “Reported actual” to segment OKR/key-result cards. Show normal measured progress when available; otherwise omit the badge rather than substituting a warning label.

Also omit provenance disclaimers such as “(illustrative; not company-reported)” and “(currency or scale not established)” from budget, ROI, scenario and AI-summary presentation.

**Why:** The owner repeatedly rejected these unrequested tags and explicitly asked to remove progress labels and budget/ROI disclaimers.

**How to apply:** Keep this presentation-only: preserve stored progress, targets and tenant data.

**Report-linked OKR rule:** Application objectives may organize published company
measures, but prior-year benchmarks must remain distinguishable from published
forward targets. Keep future guidance separate from measured results.

**Why:** The owner requested Allianz OKRs built from its annual-report goals and
metrics, including FY2026 guidance alongside FY2025 results.

**How to apply:** Retain reporting periods and source links, preserve existing
planning objectives, and do not apply demo progress boosts to report-linked
results or turn an absent future actual into zero.

**Tenant isolation rule:** Making repair logic reusable across tenants is not permission to run repairs across all tenants. Keep another company's demo data read-only unless the owner explicitly authorizes changes to that tenant.

**Why:** The owner emphasized that Prudential must not be cross-contaminated while preparing a demo. Shared behavior must never imply shared company facts or an automatic bulk data rewrite.

**How to apply:** Use explicit tenant IDs, perform isolation checks with read-only queries, and do not switch the active tenant, reseed, refresh source facts, or apply another company's corrections as part of an unrelated repair.

**Recovery note:** A Replit checkpoint rollback does not restore the development database by default; the owner must select **Database** under **Additional rollback options**.

**Why:** A code rollback can leave PostgreSQL rows untouched, so checking the live database alone cannot establish whether a prior checkpoint contains the missing data.

**How to apply:** For data-recovery requests, first establish whether the database option was selected and which checkpoint was used. Do not conclude data is unrecoverable based only on the current database.
