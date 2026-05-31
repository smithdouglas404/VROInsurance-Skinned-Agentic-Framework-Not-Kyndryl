---
name: White-label onboarding (research → grounding → apply)
description: Durable principles + non-obvious traps for making a NEW company come out fully populated like the reference tenants.
---

# White-label onboarding — durable principles & traps

## Read the spec docs BEFORE changing wizard behavior
The intended behavior is written down; do not reinvent it from assumptions (the user repeatedly flagged "incomplete" when changes were made on guesses). Authoritative sources:
- `attached_assets/datacollection_*.md` — intake template (project portfolio fields, 12–25 projects; the `(1)_*` variant also has the wizard flow + "still hardcoded" gap table).
- `docs/research-pipeline-reference.md` — 3-tier project generation (real → inferred → industry-typical; every division ≥1 project; budget ∝ revenue).
- `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` — mandatory fields per table; "complete" = DQ audit ≥80 and zero critical; use the **actual current date** for today/as-of, never a baked-in year.

## Principle: never leave a table empty just because a document was missing
When document grounding yields nothing, fall back to web research (Perplexity for sourced context) → model knowledge (Anthropic), in that order — but **never fabricate** (prompts must permit empty arrays, and the source must be labelled). This is what the strategy-fact fallback does for policies/capabilities/challenges.
**Why:** the user's explicit rule — empty tables read as "broken", but invented facts are worse.

## Principle: an attempted-but-empty research result must be CACHED
Any fallback that spends API credits must persist a marker (e.g. `strategyResearchedAt`) even when it returns nothing, so a re-apply doesn't re-spend. A later document upload that rebuilds the facts blob naturally clears the marker (intentional retry). A pure predicate decides "research or not" so it can be unit-tested without network/DB.
**Why:** the first version re-queried Perplexity/Anthropic on every re-apply because only non-empty results were saved.

## Trap: automated tests run the FULL apply for synthetic tenants
Integration tests that call `applyWhiteLabel` will trigger any live-API fallback for junk company names (30s+ timeouts, real credit spend, flakiness). Gate such fallbacks behind an env off-switch (`SKIP_STRATEGY_RESEARCH=1`) set on the Replit `test` workflow and in `.github/workflows/test.yml`; keep deterministic unit tests for the decision logic.

## Trap: re-apply rebuilds from the stored research blob
`applyWhiteLabel` purges ~30 tables then re-seeds from the frozen research blob. Consequences:
- Values baked at research time (e.g. project dates) are NOT refreshed by a generation-time-only fix — recompute them at APPLY time from status, anchored to `new Date()` (build at local noon so ISO date stays on the intended day).
- Runtime-grown rows (interventions, agent activity) reset to the apply baseline and then regrow. Warn the user before re-applying.

## Trap: SEC EDGAR full-text search matches the WRONG filer
Full-text search returns any filing that *mentions* the name. Resolve the registrant by CIK via the ticker registry, then pull its own 10-K/20-F; accept only an exact core-name match or a single fuzzy hit, else return null and fall back. Wrong-filer resolution silently fabricates another company's financials.

## Trap: one oversized structured-output schema = empty grounded_facts
Requesting the full grounding schema in a single structured call reliably fails "response did not match schema". Split into small parallel groups and merge with per-group degradation; risk factors sit deep in the 10-K so use a large context window.

## How to read a per-tenant table audit (many zeros are EXPECTED)
- Runtime/usage tables fill from activity, not setup (incidents, services, chat_messages, conversations, dashboard_layouts, audit_trail, podcasts, uploaded docs…).
- Data often lives elsewhere than the obvious table: leadership insights → `alerts` (not `executive_insights`); epics/PIs are "backfilled from projects"; `agent_memory` keys configId inside `metadata` JSON; real KPI/risk data is in `division_*` + `enterprise_risks` (flat `kpis`/`risks` unused); `divisions` is the unit (not `business_units`).

## Convention: one enrichment service is the apply entry point
Apply-time enrichment (date-currency helpers + strategy-fact fallback + grounded-facts application + project realism) is consolidated in `server/whiteLabelEnrichment.ts`, exposing `enrichWhiteLabelData(configId)`. Both `applyWhiteLabel` Phase Final and the reapply endpoint call it. `applyGroundedFactsToDashboard` (in `documentGrounding.ts`) is now a PURE consumer of grounded_facts.
**Why:** the user asked for "one clearly-named service" and the fallback + credit-marker semantics must live in exactly one place.
**How to apply:** never call `applyGroundedFactsToDashboard` directly and never re-add research into it — route new grounded-apply paths through `enrichWhiteLabelData`.

## Pattern: any per-tenant live-AI enrichment must be "run once, then replay" via grounded_facts
Re-apply PURGES and reseeds projects, so AI work written straight to project rows is wiped and would re-spend credits every apply. The credit-safe pattern (used by the project-realism pass): cache the AI OUTPUT in the `grounded_facts` JSON blob (which survives purge) keyed by a STABLE key (project NAME, not id — ids are regenerated), plus an attempt marker (`projectsEnrichedAt`). On re-apply, if the marker is set, REPLAY the cached overlay onto the freshly seeded rows with no AI call. A document upload rebuilds grounded_facts and naturally clears the marker (intentional retry). Same shape as the strategy-fact `strategyResearchedAt` guard.
**Why:** the user's explicit constraint — "we should not try to rerun every time"; numbers must look real but credits must not be re-spent on every re-apply.
**How to apply:** gate the live pass behind its own env off-switch (`SKIP_PROJECT_REALISM=1`, also honoring `SKIP_STRATEGY_RESEARCH=1`) so integration tests that run a full applyWhiteLabel for synthetic tenants don't fire live calls; keep the merge/clamp logic pure + unit-tested (`reconcileProjectMetrics`) so realism stays non-destructive (keep good values, clamp spent≤total etc.).

## Trap: tsx dev server has no hot-reload
Editing server code does NOT affect the running server. Restart the "Start application" workflow before exercising apply/reapply endpoints, or you'll test stale in-memory code.
