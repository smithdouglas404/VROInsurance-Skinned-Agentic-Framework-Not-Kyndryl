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

## Gotcha: project dates are baked at RESEARCH time — recompute them at APPLY time
`generateProjects` bakes synthetic start/end dates into the stored research blob (`white_label_configs.projects_data` / `ai_research_data`). `applyWhiteLabel` restores projects from that blob, so **re-applying an existing company keeps whatever dates were frozen when it was first researched** — a generation-time-only date fix does nothing for existing tenants. Fix: in the apply project-insert loop, recompute `startD`/`endD` from the project's status via `projectDatesForStatus(projStatus)` instead of reading `proj.startDate`/`proj.endDate`. Then every (re)apply yields current, status-consistent dates with no research re-run.
**Why:** dates are the most visible "stale company" symptom and synthetic anyway; apply-time is the single source of truth.

## Gotcha: re-apply rebuilds — runtime-grown rows are lost (they regrow)
`applyWhiteLabel` calls `purgeConfigData()` (truncates ~30 tables) then re-seeds. A re-apply resets counts to the apply baseline (e.g. interventions ~12, not the 90 accumulated by the agent simulation). Those regrow at runtime. Tell the user before re-applying.

## How to read the per-tenant table audit (what's "missing" vs normal)
Counting rows by `config_id` for a tenant: many zeros are EXPECTED, not bugs.
- **Runtime/usage tables** (fill from activity, not company setup): incidents, services, service_dependencies, deploy_gates, sops, agent_messages, agent_discussions, agent_patterns, chat_messages, conversations, dashboard_layouts, audit_trail, podcasts, research_jobs, uploaded_document_files (only if a doc was uploaded).
- **`executive_insights` stays 0 by design**: applyWhiteLabel writes "leadership insights" into the `alerts` table (look for "Saved N leadership insights as alerts"), not `executive_insights`. The insights table is populated later by the runtime AI engine. Likewise epics/PIs show "Inserted 0 … Backfilled N from projects" — backfilled counts (epics, program_increments) are the real totals.
- **Looks empty but data lives elsewhere**: `agent_memory` stores configId inside `metadata` JSON (config_id column is null — count by `metadata LIKE '%<cid>%'`); flat `kpis`/`risks` tables are unused — real data is in `division_kpis` / `division_risks` + `enterprise_risks`; `business_units` is unused — `divisions` is the equivalent (projects link via `businessUnitId` → division id).
- **Genuine gap tied to the grounding/SEC bug**: `grounded_facts` NULL + empty `ticker` ⇒ `policies` / `capabilities` / `challenges` all 0 (they only populate from 10-K grounding at Phase Final). Only a FULL refresh (re-pull SEC + grounding) fills these; a quick re-apply cannot.

## Gotcha: tsx dev server has no hot-reload — restart before testing apply changes
The app runs under tsx without watch, so editing `whiteLabelWizard.ts` does NOT affect the running server. Restart the "Start application" workflow before hitting `/api/internal/reapply`, or you'll test stale in-memory code (symptom: identical results after a code change).

## Gotcha: the grounding schema is too big for jsonTool mode
`extractGroundedFacts()` in `documentGrounding.ts` always failed "response did not match schema" when the full `GroundedFactsSchema` was requested in one call. Split into 4 small parallel groups (profile/financial/strategy/risk) via `runGroup` + `buildDocBlock(windowChars)` and merge, with graceful per-group degradation. Risk factors live deep in the 10-K → use a large window (≥150k chars).
**Why:** one oversized structured-output schema is the single biggest cause of empty grounded_facts.
