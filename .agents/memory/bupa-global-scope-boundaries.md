---
name: Bupa Group scope boundaries
description: Parent-company reporting scope and boundaries between Bupa Group, its composite market unit, and standalone Bupa Global.
---

# Bupa Group evidence scope

**Rule:** The Bupa tenant represents Bupa Group, the parent company. Use the three reportable market units in the Group annual report: Bupa Asia Pacific; Europe and Latin America; and Bupa Global, India and UK. Keep Other Businesses and Saudi associate customer totals separate from those units.

**Rule:** Never allocate the composite Bupa Global, India and UK unit's revenue, profit, or customer totals to standalone Bupa Global. Standalone Bupa Global may appear only as qualitative context unless it has its own source-backed figures.

**Rule:** Preserve the original standalone Bupa Global extraction as audit history and append a separate Group review. Keep unsupported company-profile fields blank; do not display absence or source-review disclaimers unless asked.

**Rule:** Annual-report activities are not a Group project register. Do not invent Group projects, budgets, owners, delivery statuses, staffing, or realized returns. If standalone Bupa Global planning scenarios are reintroduced, label them as scenarios rather than approved or reported outcomes; leave ROI, NPV, IRR, and payback unvalued without evidence.

**Rule:** The Bupa tenant exists for Bupa Group; its annual report is the source for company facts, not a replacement project plan. Preserve existing Bupa planning records during report extraction or restoration. Never run a destructive replace/apply to load report facts, and verify project counts before declaring a Bupa data repair complete.

**Rule:** Preserve the existing Bupa Global tenant and its project identity as a subsidiary/child of Bupa Group; do not rename or replace that tenant in place. Add Group reporting above it while keeping subsidiary projects and their history attached.

**Rule:** Do not assume the user saw or approved the seeded Bupa Global projects; they say they never had a chance to review them. Do not ask them to guess when records disappeared. Railway is not a recovery source for this project.

**Why:** The user explicitly corrected the tenant scope to Bupa Group. The report's market-unit table combines Bupa Global with India and the UK, while Other Businesses and an associate customer count are separate disclosures. Mixing those scopes would create false facts.

**Why:** `applyWhiteLabel` has an explicitly confirmed replace path that deletes tenant-scoped projects and related planning records. Report facts must be restored without invoking that path.

**Why:** The original Bupa Global config was changed in place to Bupa Group, while historical onboarding evidence still references Bupa Global projects. Treat the parent/subsidiary relationship as explicit, not as a company-name rename.

**Why:** The user states the planning data was not presented for review and that Railway is unrelated. A recovery discussion must not shift the burden to the user to identify the loss time or send the investigation toward an unrelated service.

**How to apply:** Keep entity, period, currency, and CER/AER bases attached to financial figures. Use Group reporting for the parent profile and three market-unit rows; keep standalone Bupa Global qualitative-only. Preserve source history when adding a new scope review, leave unsupported profile fields empty, and compare pre/post project counts for any Bupa data change. If tenant hierarchy cannot be represented without moving records, inspect the schema and ask before migrating.
