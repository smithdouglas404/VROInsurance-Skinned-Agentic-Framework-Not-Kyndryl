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

**How to apply:** Scope reconstructed views to the identified placeholder and tenant, disclose synthetic demo context, retain original records and links, and leave other tenants and genuine historical narratives untouched.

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

**Rule:** Bupa Global's modeled projects, statuses, budget envelopes, KPIs and targets, staffing, service topology, incidents, change gates, and observability signals are planning scenarios—not reported, approved, funded, staffed, or actual outcomes. Modeled budget envelopes are allowed when labeled; keep ROI, NPV, IRR, payback, and realized financial returns unvalued when evidence is insufficient.

**Why:** The reviewed source set combines Group reporting with a composite Bupa Global, India and UK unit, while standalone financial inputs are not disclosed. Mixing those scopes would create false standalone facts. The user also explicitly rejected absence/provenance notices in the company profile.

**How to apply:** Keep entity and period boundaries in internal evidence and prevent cross-entity substitutions. In company identity/profile cards, show only supported values and leave unsupported ticker, headquarters, or financial fields empty. Label planning scenarios and modeled budgets only where they are actually presented as planning content.
