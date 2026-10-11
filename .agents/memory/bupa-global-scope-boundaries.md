---
name: Bupa Global scope boundaries
description: Source-scope and valuation rules for modeling Bupa Global without attributing Bupa Group or composite data.
---

# Bupa Group and Global evidence scope

**Rule:** Bupa Group is the target tenant for the Group annual report; Bupa Global is a subsidiary and must remain a separate tenant. If Bupa Group has no profile, create it separately rather than renaming or repurposing Bupa Global.

**Why:** On 2026-10-11, the user clarified that Group report data belongs on Bupa Group and that earlier Global-targeted changes had to be rolled back.

**How to apply:** Check tenant names before applying Bupa report data. Keep the report and its Group results on Bupa Group; preserve Bupa Global's own scope and data.

**Rule:** Do not attribute Bupa Group or composite Bupa Global, India and UK revenue, employee counts, executives, operating profit, or climate values to standalone Bupa Global. Preserve raw extraction for audit, but show Group sustainability information only as clearly labeled Group context. Leave unsupported company-profile fields blank; do not display absence or source-review disclaimers unless the user asks for them.

**Rule:** Bupa Global's modeled projects, statuses, budget envelopes, KPIs and targets, staffing, service topology, incidents, change gates, and observability signals are planning scenarios—not reported, approved, funded, staffed, or actual outcomes. Modeled budget envelopes are allowed when labeled; keep ROI, NPV, IRR, payback, and realized financial returns unvalued when evidence is insufficient.

**Why:** The reviewed source set combines Group reporting with a composite Bupa Global, India and UK unit, while standalone financial inputs are not disclosed. Mixing those scopes would create false standalone facts. The user also explicitly rejected absence/provenance notices in the company profile.

**How to apply:** Keep entity and period boundaries in internal evidence and prevent cross-entity substitutions. In company identity/profile cards, show only supported values and leave unsupported ticker, headquarters, or financial fields empty. Label planning scenarios and modeled budgets only where they are actually presented as planning content.
