---
name: White-label onboarding (research → grounding → apply)
description: Durable principles + non-obvious traps for making a NEW company come out fully populated like the reference tenants.
---

# White-label onboarding — durable principles & traps

## Read the spec docs BEFORE changing wizard behavior
The intended behavior is written down; do not reinvent it from assumptions (the user repeatedly flagged "incomplete" when changes were made on guesses). Authoritative sources:
- `attached_assets/datacollection_*.md` — intake template (project portfolio fields, 12–25 projects; the `(1)_*` variant also has the wizard flow + "still hardcoded" gap table).
- `docs/research-pipeline-reference.md` — 3-tier project generation (real → inferred → industry-typical; no per-division minimum; budget ∝ revenue).
- `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` — mandatory fields per table; "complete" = DQ audit ≥80 and zero critical; use the **actual current date** for today/as-of, never a baked-in year.

## Principle: never leave a table empty just because a document was missing
When document grounding yields nothing, fall back to web research (Perplexity for sourced context) → model knowledge (Anthropic), in that order — but **never fabricate** (prompts must permit empty arrays, and the source must be labelled). This is what the strategy-fact fallback does for policies/capabilities/challenges.
**Why:** the user's explicit rule — empty tables read as "broken", but invented facts are worse.

## Modeled portfolio realism is meaningful scope, not a verification counter or a quota
Value-stream project counts include stored planning projects. Disclose project and assignment provenance separately; do not replace the project count with a source-verification count. Improve thin portfolios with distinct, strategy-informed work packages and capability-based assignments, not identical division templates or randomly varied metrics.
**Why:** the user rejected zero “verified links” as a substitute for project counts and uniform three-project stream populations compared with richer reference tenants. Modeled work is intentionally part of this product, but models must not be presented as announced initiatives or measured actuals.
**How to apply:** preserve existing project identities and business content when repairing modeled assignments. Give new proposals meaningful delivery scope and tenant-local hierarchy, retain the strategic rationale, and leave unestablished actuals, funding and approved targets unset. Count planning records in portfolio breadth but exclude them from operational delivery scoring.

## Principle: an attempted-but-empty research result must be CACHED
Any fallback that spends API credits must persist a marker (e.g. `strategyResearchedAt`) even when it returns nothing, so a re-apply doesn't re-spend. A later document upload that rebuilds the facts blob naturally clears the marker (intentional retry). A pure predicate decides "research or not" so it can be unit-tested without network/DB.
**Why:** the first version re-queried Perplexity/Anthropic on every re-apply because only non-empty results were saved.

## Trap: automated tests run the FULL apply for synthetic tenants
Integration tests that call `applyWhiteLabel` will trigger any live-API fallback for junk company names (30s+ timeouts, real credit spend, flakiness). Gate such fallbacks behind an env off-switch (`SKIP_STRATEGY_RESEARCH=1`) set on the Replit `test` workflow and in `.github/workflows/test.yml`; keep deterministic unit tests for the decision logic.

## Rule: re-apply is not permission to erase a tenant
Offer overlay or an explicitly confirmed remove/start-from-zero choice. Automatic repair, document updates and background resume must never silently purge an existing tenant or replay financial assumptions over owner edits.
**Why:** the owner rejected destructive reapplication and required linked, consistent tenant data instead of isolated screen patches.
**How to apply:** use the current company-onboarding pipeline in preservation mode for repairs. Rebuild from stored research only after a confirmed reset. Verify the whole tenant graph, financial-value retention and record retention, not only the edited screen.

## Trap: SEC EDGAR full-text search matches the WRONG filer
Full-text search returns any filing that *mentions* the name. Resolve the registrant by CIK via the ticker registry, then pull its own 10-K/20-F; accept only an exact core-name match or a single fuzzy hit, else return null and fall back. Wrong-filer resolution silently fabricates another company's financials.

## Trap: one oversized structured-output schema = empty grounded_facts
Requesting the full grounding schema in a single structured call reliably fails "response did not match schema". Split into small parallel groups and merge with per-group degradation; risk factors sit deep in the 10-K so use a large context window.

## How to read a per-tenant table audit (many zeros are EXPECTED)
- Runtime/usage tables fill from activity, not setup (incidents, services, chat_messages, conversations, dashboard_layouts, audit_trail, podcasts, uploaded docs…).
- Data often lives elsewhere than the obvious table: leadership insights → `alerts` (not `executive_insights`); epics/PIs are "backfilled from projects"; `agent_memory` keys configId inside `metadata` JSON; division KPIs/risks live in `division_*` + `enterprise_risks`, while formal project KPIs live in flat `kpis`; `project_metrics` is not a substitute.

## Convention: one enrichment service is the apply entry point
Company creation and overlay repairs must use the common enrichment entry point; overlay runs only preservation-safe reconciliation, while an explicitly confirmed rebuild may apply cached source and research outputs.
**Why:** the user asked for "one clearly-named service" and the fallback + credit-marker semantics must live in exactly one place.
**How to apply:** never call `applyGroundedFactsToDashboard` directly and never re-add research into it — route new grounded-apply paths through `enrichWhiteLabelData`.

## Pattern: any per-tenant live-AI enrichment must be "run once, then replay" via grounded_facts
An explicitly confirmed rebuild can remove generated project rows. Cache paid AI outputs under stable semantic keys so rebuilding can reuse them without another paid scan. Preservation-mode overlays must not replay cached financial or realism assumptions over current owner edits. Changing the document snapshot can intentionally invalidate its prior analysis.
**Why:** the user's explicit constraint — "we should not try to rerun every time"; numbers must look real but credits must not be re-spent on every re-apply.
**How to apply:** gate the live pass behind its own env off-switch (`SKIP_PROJECT_REALISM=1`, also honoring `SKIP_STRATEGY_RESEARCH=1`) so integration tests that run a full applyWhiteLabel for synthetic tenants don't fire live calls; keep the merge/clamp logic pure + unit-tested (`reconcileProjectMetrics`) so realism stays non-destructive (keep good values, clamp spent≤total etc.).

## Pattern: "run once then replay" must also be RESUMABLE (cache the AI output BEFORE persisting)
A run-once-then-replay AI pass (project realism, observability catalog) needs more than a marker — it must survive a persist that fails *partway*. Two rules: (1) write the AI OUTPUT into `grounded_facts` BEFORE inserting rows, so an interrupted persist never loses paid output; (2) on every later run, RECONCILE the cached catalog onto whatever currently exists (conflict-safe inserts — services by stable slug, dependency edges deduped by upstream→downstream id pair, child rows guarded) so the run converges to the full set with zero AI re-spend. Do NOT early-return just because "some rows already exist" — that path can leave a tenant permanently partial (marker set + a few rows in, but generation skipped and replay blocked).
**Why:** the first observability version early-returned on `services.length > 0` and set the marker before persisting; a mid-insert failure (e.g. a duplicate dependency edge throwing) left the tenant stuck incomplete with no way to recover and no replay.
**How to apply:** reconcile-from-cache is the FIRST branch; only if there's no cached catalog do you check existing-rows / marker / SKIP gates and then generate. Make every insert in the persist step individually idempotent (pre-check sets), not just the top-level "should I run".

## Trap: a single large LLM structured call can blow the ~2-min request timeout
Generating a whole catalog (services + dependencies + SOPs) in ONE Anthropic call reliably hit the ~2-minute timeout. Split into SEPARATE smaller calls (services+deps first, then SOPs) with their own time caps and `maxRetries: 1`, haiku→sonnet fallback. Same family of failure as the oversized grounding schema — break big AI work into smaller independent calls.

## Document-first intake must reuse the research population generators
Keep document-first AI extraction compact, then run the existing deterministic research generators before apply. Do not assume apply/enrichment alone creates every missing hierarchy or delivery collection.
**Why:** A complete report response exceeded the output budget, but simply omitting the large collections left portfolios, value streams, ARTs, teams and delivery tasks empty: their generators originally ran during web research, not apply.
**How to apply:** Reuse the same generation functions for both intake paths, cache their output before apply, and audit actual final table counts rather than relying on the apply success flag or its initial-generation summary.

## Completion is a field-and-relationship contract, not a successful job or row count
Saved-draft preparation must also be checked against the full onboarding breadth/depth contract, including AI-assisted gap review and explicitly labeled modeled delivery data. Correcting reported financial facts alone does not complete onboarding.
**Why:** The user reiterated that project depth, OKRs/KPIs, business cases, AIOps severity scenarios, governance and working drilldowns are part of client onboarding, not optional follow-up work.
**How to apply:** Audit draft coverage separately from materialized dashboard coverage. A restriction against changing/reapplying the live tenant permits preparing the draft, but does not permit claiming live drilldowns were fixed or verified.

Reported prior values and targets must never be estimated from current observations while retaining an annual-report citation. Missing observations mean “Not disclosed”; explicitly modeled delivery measures are a separate category. Preserve currency magnitude and qualifiers (for example “more than”, “nearly”, and “Top 10”) through display and comparison.
**Why:** The Pacific Life source review exposed fabricated 92%/110% comparatives, fractional state/rank counts, and a genuine $967B observation displayed without its billion scale. Filled fields alone do not establish accuracy.
**How to apply:** Validate source facts separately from completeness, including years, metric scope, and units. Reconcile both cached research and materialized rows so refresh/reapply cannot restore rejected values.

Keep activation/visibility separate from full onboarding completion. Activation requires valid core identity, minimum populated company structure, and tenant-local relationships; density, governance/OCM, and optional source coverage remain visible audit findings rather than blockers. Do not hide a safe partial tenant or report it as fully complete. Enrichment failures that corrupt required data must still fail apply. Explicit source non-disclosure is different from an unfilled field.
**Why:** A document job reported success while company OKRs lacked values, stories lacked tasks, and generated projects lacked delivery links. Aggregate data-quality scores and nonempty tables concealed these gaps, and the user rejected repeated completion claims.
**How to apply:** Keep the full density/source audit, but let activation block only core identity, missing company/division/project rows, and actual cross-tenant or broken hierarchy references. Reconcile incorrect same-tenant hierarchy chains, not just null links. Never manufacture corporate figures, OKR targets, or a ticker to satisfy completeness.

## Trap: tsx dev server has no hot-reload
Editing server code does NOT affect the running server. Restart the "Start application" workflow before exercising apply/reapply endpoints, or you'll test stale in-memory code.

## Rule: failed duplicate onboarding drafts are never the tenant data source
When a company already has an applied tenant, repair and enrich that tenant in place. Do not promote, merge, or use facts from a separate failed onboarding draft unless the owner explicitly chooses it. Keep failed drafts out of active tenant choices; archive them reversibly and retain their audit/source records unless the owner authorizes deletion.
**Why:** a failed retry created a duplicate MetLife record and left the owner uncertain which company data was live; using that draft risks creating another tenant fork or mixing records.
**How to apply:** inspect applied and draft configs before any repair, confirm the selected target, use preservation-safe tenant-scoped enrichment, and verify the failed draft remains inactive without deleting its records.

## Trap: integration tests LEAK test tenants into the dev DB (they show up in the real company list)
The apply integration tests create configs named with a `wl-int-<uuid>-...` prefix and run a FULL `applyWhiteLabel` against the **dev DATABASE_URL** (tests share the dev DB). Cleanup is a best-effort `after()` teardown — when a test run is killed mid-way (the dev process recycles under memory pressure), teardown never runs and the applied test tenant is left in the DB. Because "active tenant" and the company list are just "most-recently-applied row", a leaked `wl-int-*` config can become the ACTIVE tenant and hijack the whole dashboard.
**Why:** the user was angry to see `wl-int-*` TEST companies in their list — twice. A best-effort cleanup is not a guarantee; the real defense is a query-level filter, not teardown.
**How to apply:** the permanent guard is `excludeTestTenants` (exported from `server/storage.ts`: `companyName NOT ILIKE 'wl-int-%'`). It MUST be applied to EVERY query that resolves "active" or lists tenants — in storage.ts: `getActiveConfigId`, `warmCurrencyCache`, `getActiveCurrencySymbol`; in routes.ts: `/api/white-label/configs` (list), `/api/white-label/active`, `/api/white-label/favicon`. If you add a NEW endpoint or helper that reads `white_label_configs` for selection/listing, apply `excludeTestTenants` there too. Do NOT blanket-delete `wl-int-*` on boot — that races with concurrent test runs; filtering is the safe guard. To clean EXISTING leaks, delete via `deleteWhiteLabelConfig(id)` (full data purge), not a raw config-row delete.

## Tenant completeness bar — full onboarding means DENSITY; activation is separate
A tenant is only "fully populated" when it matches the DENSITY of the flagship tenants — AXA, Burns & McDonnell, WTW, Tokio Marine — not merely when every table has at least one row. A safely-scoped partial tenant may still be applied and shown. Full per-entity targets, per-unit ratios, and a copy-paste density-audit SQL live in `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` §12. Key ratios to audit: 3–5 features/project, ~3 stories/feature, ~1 epic/project, 6–8 resources/project, 3–6 milestones/project, 2–4 dependencies/project, ≥3 KPIs/division, exactly 1 financials row/project, interventions in the hundreds+ (never <100) for the full target. Flat `kpis` rows are required for formal project KPI definitions; division KPI fallback remains separate.
**Why:** the user repeatedly had to re-explain that new companies must reach the same level as the flagships; the bar was never written down, only the existence checks were.
**How to apply:** after apply, run the §12 density audit and report gaps. Backfill source-backed or clearly labeled modeled data where appropriate, but do not block visibility solely because the audit is below the full target. Realism is NOT completeness — it adds no volume (can't turn 22 projects into 40); do not imply otherwise.

## Formal project KPIs are separate from delivery telemetry
Every project needs a directly linked formal record in `kpis`; `project_metrics` rows do not satisfy that requirement. For evidence-backed KPI records, missing actuals or approved targets remain undisclosed. For the near-realistic synthetic project portfolio, fill generated KPI scaffolds with explicitly modeled measurements from the existing generated delivery records; do not present them as reported actuals or sponsor-approved targets. Keep project KPI rows project-scoped so they do not suppress division KPI fallback.
**Why:** the user explicitly corrected an earlier assumption that flat `kpis` were intentionally unused; delivery telemetry is not a formal, owner-approved KPI record.
**How to apply:** seed one project-linked KPI per project, distinguish modeled snapshots from measured/approved evidence, do not copy unrelated telemetry into KPI actuals, and verify division-level KPI fallback still appears in the dashboard.

## Use the existing project-creation rules for synthetic completeness
The user reiterated that near-realistic synthetic project data must not be left blank and must follow the established project-generation business logic, not a parallel set of ad hoc formulas.
**Why:** Treating modeled labels as a reason to leave generated measurement scaffolds empty ignored the intended populated demo portfolio.
**How to apply:** Read the intake and pipeline rules first. Reconcile the final project set after late additions, reuse the established generation contracts, and keep corporate disclosures separate from modeled delivery data. Static synthetic initialization is allowed; random runtime drift must not persist or execute autonomous actions.

## Portfolio breadth must be visible
The user expects 30+ projects in the portfolio, not merely a small per-division floor.
**Why:** Small counts on individual value-stream cards made the portfolio appear to contain only a few projects, even when the overall population met the expectation. Thematic stream names also concealed Asia Pacific Property-Casualty ownership, making populated projects appear missing.
**How to apply:** Distinguish total portfolio coverage from per-stream counts when auditing or explaining project volume. Keep actual division ownership discoverable independently of thematic names; thematic groupings can span divisions and must not imply exclusive ownership. Do not infer a request for 30+ projects per stream from the overall portfolio requirement.

## Deterministic depth fill is automatic, but does not guarantee full density
The wizard runs deterministic per-project depth fill during apply, but does not add projects to satisfy a per-division floor. A partial tenant can be activated after safety checks; the full audit must still disclose remaining gaps.
**Why:** deterministic depth fill cannot manufacture source-backed company facts or scale every portfolio to flagship volume. Treating its presence as proof of full completion caused inaccurate completion claims.
**How to apply:**
- Keep it CREDIT-FREE: generate content deterministically (seeded hashes for stable, idempotent rows). The ONLY AI touch is one executive-insight generation, gated to fire solely when the tenant being filled is the ACTIVE config (so re-applying a background tenant spends nothing).
- IDEMPOTENT via deterministic ids (`${projectId}-df<kind>-${idx}`) + `ON CONFLICT DO NOTHING`; measure deficits per `config_id`; currency-aware monetary fields.
- Gate off in tests/CI with `SKIP_DENSITY_FILL=1` AND honor the master `SKIP_STRATEGY_RESEARCH=1` (so full-suite integration runs of applyWhiteLabel never touch the DB via this path). Keep the deficit math pure (`densityTopUp`) for unit tests.
- **Gotcha — story depth is INDEPENDENT of feature creation.** Creating stories only inside the "new feature" loop leaves wizard-seeded features (already at the feature floor) with few/no stories, so a project passes the feature-count check but is still skeleton-like at story level. Audit stories PER FEATURE (`storiesPerFeature` floor) across ALL pre-existing features, not just ones this run added.
- Sequence the per-project DEPTH fill (`ensureTenantDensity`) after the realism pass inside `enrichWhiteLabelData` so the children land on already-realistic projects.
- Never call a tenant fully complete unless the full §12 audit passes; leave unsupported OKR targets and segment figures unset rather than inventing them.

## Project financial completeness is a fail-closed apply invariant
Every applied project must finish with positive, bounded, internally consistent budget, spend, scope, deliverables, ROI, flow metrics, and exactly one complete financial row. Preserve existing figures only when they pass plausibility and relationship checks; “positive” alone is not realistic. Generated initiatives must vary by stable project identity, use industry-specific language where available, and say that their values are modeled planning telemetry rather than reported results. Run the repair atomically and let failure fail the apply instead of logging and returning a superficially successful but incomplete tenant.
**Why:** A credit-free import skipped AI realism, leaving missing financial rows and deliverable totals; older deterministic floor seeds also repeated names and values. A non-blocking final repair would still allow the broken tenant to be marked successfully applied.
**How to apply:** Keep this as the final deterministic completeness gate after all replay paths that can restore projects. Bound all retained percentages and totals, reconcile spent/delivered against their totals, and audit zero counts plus duplicate names before declaring a tenant complete.

## Curated depth-fill replay
**Curated depth-fill replay:** purge on re-apply deletes business_cases, vro_metrics, alerts and rebuilds value_streams — any curated depth data in those tables is lost unless cached in grounded_facts under `depthFill` and replayed by `ensureDepthFillReplay` (called from `enrichWhiteLabelData`, no-op without the key). Observability tables (services/deps/incidents/gates) are NOT purged and survive. Also: AIOps business-case derivation resolves through `business_cases.linked_projects` → `services.project_id`; leave those unset and cases fall back to portfolio/LLM instead of real incident/gate signals. `BusinessCaseAssessment` expects `investment_breakdown` rows shaped `{category,capex,opex,year1..3}`, and `incidents.assigned_agents` is a Postgres text[] (array literal, not JSON). Extra tenant VRO business metrics use key `dash-<cfg>-biz-<slug>` (flagship 18 = 12 canonical + 6 of these).

## Project counts and value-stream links must not be padded
Preserve projects produced by extraction/research, including inferred and industry-typical rows with their evidence labels, but do not add projects to reach a per-division minimum. Keep research-supplied project source labels distinct from modeled delivery metrics, and treat those labels as unverified unless independently reviewed. Do not assign a project's direct `value_stream_id` merely because it has a division. Completeness may create modeled streams/ARTs/teams for internal delivery records, but must leave the project's direct stream link unset unless one was explicitly provided.
**Why:** the user asked to stop three-per-division padding and the completeness fallback that made modeled division projects count as linked value-stream work. Existing direct links have no association provenance, so they must not be presented as source-verified counts. Existing tenant rows must remain unchanged unless the user explicitly requests re-apply.
**How to apply:** remove count-floor project generators and their apply hooks, preserve extracted/inferred rows and provenance, disclose source labels separately from modeled delivery telemetry, and keep internal delivery hierarchy links separate from direct project-to-stream associations. Count only source-verified stream associations; keep other linked rows visible with a separate modeled/unverified link label.

## Domain rule: a value stream is a FLOW OF VALUE, never an org segment/geography
The wizard seeds `value_streams` 1:1 from `divisions`, so each stream inherits a segment/geography/org-unit NAME (e.g. "North America Commercial P&C Insurance"). That is org structure, not a value stream. A value stream names a flow that delivers value end-to-end — operational (e.g. Quote-to-Bind, Claims Intake-to-Settlement, Policy Servicing & Renewals) or development (e.g. Core Platform Modernization, Digital Customer Experience). The fix renames in place (keeps the seeded ids so ART/epic/project FKs stay intact) via AI grounded in industry + each stream's OWN projects, classifying each as operational vs development.
**Why:** the user flagged segment-named streams as wrong; downstream value-stream dashboards/drivers are meaningless if the stream is really an org unit.
**How to apply:** same run-once-then-replay shape as realism/observability — cache the rename map in `grounded_facts` BEFORE persist, keyed by the STABLE value-stream id (`${configId}-vs-${div.id}`, deterministic across purge+reseed) with normalized seed name as fallback. A valid-but-empty AI result still sets the marker (no re-spend); only an all-models-failed result is left unmarked to retry. Gate via `SKIP_VALUE_STREAM_NAMING=1` (+ `SKIP_STRATEGY_RESEARCH=1`). Leave the wizard's `generateSafeHierarchy` seed (name=div.name) UNCHANGED — it's the stable cache-match key the AI pass overrides at apply.

## Remediating an EXISTING tenant to density (without re-running the destructive wizard)
To raise an already-applied tenant to the density bar, do NOT re-run the wizard (it purges + re-spends credits). Instead: (1) add the tenant to the project-regeneration TENANT_PLANS and run the regen route to rewrite project narratives — it is IDEMPOTENT (skip-already-rewritten), so if the dev process recycles mid-run (it does, under the memory pressure of concurrent large LLM generations) just re-POST and it resumes; smaller batch sizes reduce restarts. (2) Backfill volume tables (resources, interventions) with DETERMINISTIC generators that mirror a flagship's distribution (sample a flagship like WTW for role mix / intervention type+severity+status weights), insert with `ON CONFLICT (id) DO NOTHING` using config+project-prefixed ids so re-runs can't double-insert or collide. (3) Match inserted currency-bearing fields (e.g. resource `cost_rate`) to the tenant's CONFIG currency symbol, not a hardcoded `$`, or the UI shows mixed currencies.
**Why:** the wizard is destructive and credit-heavy; density is mostly a VOLUME problem that deterministic generators solve for free, and the regen route already exists.
**How to apply — executive_insights gotcha:** insight generation (`generateExecutiveInsights`) runs ONLY for the active config, and "active" = the config with the most-recent `applied_at` (`getActiveConfigId`), behind a 5s cache. To generate a tenant's first insight, bump its `applied_at` to NOW(), wait out the cache, then hit `GET /api/insights/executive`. Caveat: this makes that tenant the global active config (background jobs then write to it) — intended/fine if it's a real tenant, but note it.
**Open gap class:** deterministic backfill cannot raise the absolute PROJECT count (flagships 40–64) — net-new projects need curated, non-fabricated seeds, so report that as a remaining gap rather than padding with invented projects.

## Doc-grounded onboarding path (non-EDGAR filers, e.g. SEDAR companies)
When a company has no EDGAR filings, ground from uploaded report PDFs, then run a PREP pass before apply. The PREP pass must fix what extraction/research can't: currency+locale (extraction defaults can be wrong — a CAD filer came out USD), division hierarchy (research may return zero divisions), and project division ids/budget units.
**Why:** grounded extraction only patches config scalars; divisions/projects are research-time artifacts that stay empty or generic unless a prep pass rebuilds them before apply.
**How to apply — three traps:**
- **Research-time hierarchy is not authoritative after document prep.** Reconcile at apply against operating leaves, preserving a matching saved hierarchy rather than regenerating every time. **Why:** document-first companies can acquire divisions only after research; unconditional regeneration would discard curated edits and reroll modeled metrics. **How to apply:** retain the stable `vs-<divisionId>` convention so cached value-stream naming survives repair and re-apply; determine leaves by parent links, not level labels.
- **Exec role matching is unscoped and order-dependent.** `findExecutiveByRole` regexes (e.g. /chief financial/) can match a SUBSIDIARY exec (Ireland CFO) before the group CFO. Fix in grounded_facts.executives: retitle subsidiary execs with an entity suffix AND sort group CEO/CFO/CRO first — the override replays at every apply, so the facts blob itself must be correct.
- **Source-document retention is independent of dashboard regeneration.** Preserve uploaded sources when rebuilding a company; remove them only on explicit document/company deletion. **Why:** re-apply previously destroyed Intact's parsed reports while cached grounded facts hid the loss. Previously deleted reports cannot be recovered from those facts. **How to apply:** treat sources as user-owned inputs, and retain original PDFs as a recovery option for historical losses.

## Long-running ops: detached shell processes get killed
`nohup`/`setsid` background processes die silently after the shell call returns (empty logs). Drive long work through the RUNNING dev server instead: async job endpoints where they exist, or fire curl with --max-time and let the server finish after the client timeout, then poll the DB for completion markers (applied_at, job status).
**Why:** two detached onboarding attempts died silently before this was understood; server-side execution survives because the workflow process persists.

## Official website counters and mixed-period fact sheets
Do not treat a text-extracted zero on an animated corporate website as a reported observation. Check the raw counter's final value or an equivalent static statement. Preserve each fact's own reporting period; a year-end fact sheet may carry later-dated ratings and rankings.
**Why:** Pacific Life's CSR text extraction returned zero for nonzero animated counters. Its year-end financial fact sheet also includes ratings and rankings with separate subsequent-year footnotes.
**How to apply:** verify the rendered counter or its end-value attribute, retain annual versus cumulative versus commitment qualifiers, and keep dated ratings/rankings separate from fiscal-year results.

Source-backed observations must never be inputs to random demo drift. Simulation records must be labeled as modeled and must link to actual tenant-owned identifiers, not identifiers derived from display names.
**Why:** periodic simulation can silently undo a fact correction or recreate broken links after an otherwise successful reconciliation.
**How to apply:** permit drift only for explicitly modeled sources and capture the tenant and real project ID together when creating a simulated event.

## Hierarchy + grounded KPI attach traps (found in density audit)
- Wizard once wrote division parent_id with an 8-char configId prefix while ids use the full configId — every parent link dangled, so ALL divisions looked like leaves (segments got floor projects, KPI root pick was arbitrary). Fixed in wizard; older tenants may still carry dangling parent_ids — repair with `UPDATE ... parent_id = config_id || substring(parent_id from 9)`.
- Grounded (10-K/AR) financial KPIs are delete/reinserted on every apply and attached to a "root" division: root now prefers a corporate-named parentless division, and KPIs whose name contains a division name attach there. Multi-root tenants without a Corporate division pile ~150 consolidated KPIs onto an arbitrary segment — give doc-grounded tenants a real "Corporate & Other"-style root segment (with 3 projects + vs/ART/teams in safeHierarchy so its epics associate correctly).
- **Why:** density bar says every leaf ≥3 projects/≥3 KPIs and ~1 epic/project; wizard epic fallback only covers the first 10 projects — put full epicsData in research so replay regenerates all of them.

## Report analysis vs. curated enrichment (Dec 2026)
- Document analysis writes `grounded_facts` when it finishes; anything written to grounded_facts while it runs is lost. Run curated enrichment after the job completes, and keep enrichments idempotent so they can simply be re-run.
- Re-extraction carries forward all non-report keys (deals, news, profile markers, caches); only report-extraction and `reviewed*` keys are replaced.
- **Why:** MetLife's curated deals/news disappeared once because the re-queued analysis finished after enrichment.
- Executive overview text is passed through a narrative guard that blanks any figure not printed in the executive context; a "$550M" claim needs the context to carry the value in that form (verified division KPIs now print a `(= $550M)` shorthand and their comparator).
