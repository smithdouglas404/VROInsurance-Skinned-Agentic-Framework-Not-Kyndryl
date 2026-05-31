---
name: White-label onboarding (research → grounding → apply)
description: Authoritative spec locations + non-obvious gotchas for making a NEW company come out fully populated like the reference companies.
---

# White-label onboarding — where the spec lives + the traps

## Read the spec docs BEFORE changing wizard behavior
The intended onboarding behavior is written down; do not reinvent it. Authoritative docs:
- `attached_assets/datacollection_*.md` — the intake template (§11 project portfolio: status, priority, budget, **start/end dates**, dependencies; 12–25 projects). The `(1)_*.md` variant also documents the full wizard flow + the "still hardcoded" gap table.
- `docs/research-pipeline-reference.md` — 3-tier project generation: Tier1 real (Perplexity, exact names) → Tier2 inferred (report/pillars/capex/M&A) → Tier3 industry-typical (company-branded, not generic); every division ≥1 project; budget ∝ revenue; industry-specific KPIs.
- `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` — mandatory bold fields per table; "complete" = data-quality audit ≥80 and zero critical; every project linked to a division; every division ≥1 OKR/KPI/risk. **Line ~31: use the actual current date for today/as-of; never bake a fixed year into seeds.**

**Why:** the user repeatedly flagged "incomplete" because changes were made on assumption instead of these specs.

## Gotcha: project dates must be relative to *now*, status-consistent
Project generation in `whiteLabelWizard.ts` previously hard-coded `new Date(2024, …)`, so "active" projects were already past their end date relative to the present. Fixed via `projectDatesForStatus(status)` (exported) anchored to `new Date()`: completed=recent past, active=spans now, delayed/at-risk=end soon. Build dates at **hour 12 (local noon)** so `toISOString().split("T")[0]` stays on the intended calendar day across server TZ offsets. Regression: `tests/projectDates.test.ts`.

## Gotcha: SEC EDGAR full-text search matches the WRONG filer
Full-text EDGAR search returns any filing that *mentions* the name, not the company's own. Resolve the registrant by CIK via the ticker registry (`resolveSecMatch`) then pull its own 10-K/20-F from the submissions API (`fetchFilingsByCik`); keep full-text only as fallback. `resolveSecMatch` confidence gate: accept an exact core-name match, or a *single* fuzzy hit; on multiple fuzzy hits return null so the caller falls back rather than guessing.
**Why:** wrong-filer resolution silently fabricates a different company's financials.

## Gotcha: the grounding schema is too big for jsonTool mode
`extractGroundedFacts()` in `documentGrounding.ts` always failed "response did not match schema" when the full `GroundedFactsSchema` was requested in one call. Split into 4 small parallel groups (profile/financial/strategy/risk) via `runGroup` + `buildDocBlock(windowChars)` and merge, with graceful per-group degradation. Risk factors live deep in the 10-K → use a large window (≥150k chars).
**Why:** one oversized structured-output schema is the single biggest cause of empty grounded_facts.
