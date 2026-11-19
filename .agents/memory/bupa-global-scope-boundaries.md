---
name: Bupa Global scope boundaries
description: Source-scope and valuation rules for modeling Bupa Global without attributing Bupa Group or composite data.
---

# Bupa Group and Global evidence scope

**Rule:** Bupa's synthetic demo records are intended product content, not invalid data to discard or replace.

**Why:** On 2026-11-18 the owner explicitly clarified that the fully running Bupa demo used synthetic data. Earlier recovery reasoning incorrectly treated synthetic content as evidence that the demo was unavailable.

**How to apply:** Preserve and reconnect the existing demo records. Evaluate completeness and historical fidelity separately from whether records are synthetic; never require real-world reported data as a prerequisite for restoring the demo.

**Rule:** Rebuilt demo summaries must remain distinguishable from recovered historical content, and must not overwrite saved insight records.

**Why:** The available Bupa snapshots can already contain generic planning placeholders. Re-copying those rows cannot recover earlier narrative; deriving a usable overview from saved statuses is reconstruction, not historical recovery.

**How to apply:** Scope reconstructed views to the identified placeholder and tenant, retain synthetic provenance internally without repeated screen caveats, retain original records and links, and leave other tenants and genuine historical narratives untouched.

**Rule:** Preserve Bupa's established AXA-style demo interface and loaded dataset independently of Allianz work.

**Why:** The owner explicitly stated that Bupa was a fully running October demo and had not authorized changing its UI or data.

**How to apply:** Keep Allianz workbench presentation and lifecycle-specific filtering tenant-scoped. When Bupa appears empty, compare saved source records and their links before regenerating or replacing anything; database presence alone is not proof that the demo works. Include Business Segments and the projects, KPIs, OKRs and risks attached to each. Validate their navigation and nested screens, not just top-level module counts.

**Rule:** Recover Bupa selectively without undoing Allianz development or data.

**Why:** The owner explicitly rejected a whole-project or whole-database recovery because it would lose Allianz work.

**How to apply:** Compare historical Bupa-owned rows before any selective restoration. Never treat the request to recover Bupa as permission to roll back other tenants or replay Group report data into Global.

**Rule:** Historical executive-insight payloads must retain their original copy and project links when read by newer screens.

**Why:** Older stored cards use risk/note and label/value shapes, and some sections contain strings. Passing them through a newer object-only reader silently substitutes generic narrative, making retained data appear lost.

**How to apply:** Adapt recognized historical shapes at the read boundary and preserve provenance; do not regenerate paid AI output or overwrite saved records to repair a rendering mismatch.

**Rule:** Do not treat matching October snapshot record IDs as proof that the original Bupa demo content survives.

**Why:** The files named as October 10 snapshots already contain the modeled planning scaffold and an executive-insight record generated on October 11. They are not evidence of the owner's earlier, richer demo.

**How to apply:** Inspect actual saved content and timestamps before describing a backup as the restoration baseline. Distinguish record existence, field-value integrity, and visible application behavior.

**Rule:** Bupa Group is the target tenant for the Group annual report; Bupa Global is a subsidiary and must remain a separate tenant. If Bupa Group has no profile, create it separately rather than renaming or repurposing Bupa Global.

**Why:** On 2026-10-11, the user clarified that Group report data belongs on Bupa Group and that earlier Global-targeted changes had to be rolled back.

**How to apply:** Check tenant names before applying Bupa report data. Keep the report and its Group results on Bupa Group; preserve Bupa Global's own scope and data.

**Rule:** Do not attribute Bupa Group or composite Bupa Global, India and UK revenue, employee counts, executives, operating profit, or climate values to standalone Bupa Global. Preserve raw extraction for audit, but show Group sustainability information only as clearly labeled Group context. Leave unsupported company-profile fields blank; do not display absence or source-review disclaimers unless the user asks for them.

**Rule:** Bupa is a synthetic demonstration. Populate coherent financials, budgets, KPIs, OKRs and delivery data; do not leave its demo empty for lack of public-company evidence or add repeated caveats to cards.

**Why:** On 2026-11-18 the owner explicitly said “everything is synthetic and not real” and “I just need data that works and ties together,” correcting the earlier requirement to leave unsupported demo values unvalued.

**How to apply:** Preserve synthetic provenance internally without calling values reported annual-report facts. Derive cross-screen totals and financial returns from shared inputs, keep IDs and links intact, remove repeated absence/approval disclaimers from demo copy, and scope repairs to Bupa without changing Allianz. Keep original uploaded reports and their extracted facts unchanged.

**Rule:** Prefer annual-report actuals over synthetic values when company scope, metric, unit and reporting period match. Revenue and profit must be separate, explicitly labeled measures.

**Why:** The owner explicitly required reported revenue and use of the annual report's data, rather than leaving available actuals unused behind small demo benefit/profit figures.

**How to apply:** Read financial notes as well as headline pages. Preserve the difference between total revenue, non-insurance revenue and geographic subsets. Retain actual target years; a 2027 ambition is not a FY2025 approved target. Keep unrelated project forecasts and human decisions unchanged during report-only enrichment.
