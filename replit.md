# Enterprise Transformation Dashboard

## Overview

White-Label Enterprise Transformation Dashboard with full SAFe PPM-ART ontology. Full-stack TypeScript app with MCP server integration for bidirectional sync to external PPM tools (OpenProject, Jira, Azure DevOps, ServiceNow, Planview, MS Project, Smartsheet, Rally, Monday, Asana), AI-powered analysis via Anthropic/xAI/Gemini/Perplexity, and per-tenant data isolation via `config_id` on all tenant-scoped tables.

## User Preferences

Preferred communication style: simple, everyday language.

## System Architecture

### Stack
- **Frontend**: React 18 + TypeScript, Wouter routing, TanStack Query, Tailwind v4, shadcn/ui (Radix), Framer Motion, Recharts, Vite.
- **Backend**: Node.js + Express (ESM), tsx in dev, esbuild for prod bundling.
- **Data**: PostgreSQL via Drizzle ORM (schema in `shared/schema.ts`, validation via drizzle-zod). Storage abstraction in `server/storage.ts` (`IStorage` interface).
- **Sessions**: `express-session` + `connect-pg-simple` (ready for auth).

### Project structure
```
client/   # React app (components/, hooks/, lib/, pages/)
server/   # Express backend
shared/   # Schema + types shared by client/server
migrations/
```
Path aliases: `@/` → `client/src/`, `@shared/` → `shared/`.

### Key design patterns
1. **Monorepo with shared schema** — types flow from `shared/schema.ts` to both sides.
2. **Storage interface pattern** — all DB access goes through `IStorage` in `server/storage.ts`.
3. **Database-first AI** — `executiveInsights.ts`, `askPM.ts`, `impactAnalysis.ts` read from PostgreSQL only. **Do NOT import `client/src/lib/safe6Data.ts` or `lgData.ts` from server files** — they're legacy static fixtures.
4. **Registry-based drill-downs** — `client/src/lib/drilldownRegistry.ts` maps 25+ entity types to dossiers; `getDrilldownContent()` returns registry data or null (no fabricated content).
5. **Component-registry surface** — agent-composed dashboards stream typed components via `streamObject` / `useObject`.

## Multi-tenant isolation

- Every tenant-scoped table has a `config_id` column. Tenant resolution: per-request `getRequestConfigId(req)` (header `x-config-id`, validated against known configs) with global `getActiveConfigId()` fallback (5-second cache).
- **Sensitive writes are gated through `storage.scoped(configId)`**, a typed view in `server/storage.ts` that binds the tenant id once and removes it from the method signatures (so handlers can't silently fall back to the global active config). 20 methods are currently scoped (projects, interventions, alerts, discussions, OKRs, KPIs, policies, layouts, conversations, audit trail, executive insights, etc.).
- A regression guard (`tests/scopedStorageGuardrail.test.ts`) scans `server/routes.ts`, `server/agentTools.ts`, `server/webhookHandler.ts`, `server/websocket.ts` and fails if any sensitive method is called on the bare `storage` symbol. Append `// scoped-exempt` to intentionally exempt a line (background jobs only).
- Background jobs (`server/agentSimulation.ts`, `server/reactiveMetricWatcher.ts`, `server/executiveInsights.ts`, `*Client.ts`) keep the un-scoped variant — they have no request context.

## White-label wizard

- 6-step wizard at `/white-label`: company selector → name+logo → docs upload → AI research → review → atomic apply.
- Research chain: SEC EDGAR → D&B → FMP → European IR (40+ country TLDs, multilingual PDF scraping) → company website → 4 parallel Perplexity calls (overview / financials / projects / governance) → AI extraction (Grok primary → Haiku fallback → Sonnet validation).
- Document grounding: `server/documentGrounding.ts` extracts authoritative facts from uploaded PDFs via Claude into a `grounded_facts` JSON column; PDF facts override Perplexity output.
- `applyWhiteLabel()` populates: company overview, divisions+KPIs+OKRs+risks, projects+features+stories, full SAFe hierarchy, financials/resources/milestones, interventions, themes, leadership insights, carbon/benchmarks, project metrics, company OKRs+KRs, governance + OCM snapshots, agent memory.
- **Completeness bar (definition of done — DENSITY, not just existence).** A tenant is only "done" when it matches the DENSITY of the reference tenants (**AXA, Burns & McDonnell, WTW, Tokio Marine**), not merely when every table has ≥1 row. Every current AND future company must reach those levels. Per-entity targets, per-unit ratios, and a copy-paste density-audit query live in `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` §12. Key ratios: **≥3 projects per operating (leaf) division**, 3–5 features/project, ~3 stories/feature, ~1 epic/project, 6–8 resources/project, 3–6 milestones/project, 2–4 dependencies/project, ≥3 KPIs/division, exactly 1 financials row/project, interventions in the hundreds+ (never <100). By-design zero: the flat `kpis` table is never seeded (dashboards read `division_kpis`).
- **Realism ≠ completeness.** The project-realism pass makes NUMBERS look real but adds NO volume — it cannot turn 22 projects into 40. Populate the portfolio to the density bar FIRST, then run realism over the full portfolio.
- Quota-aware retry: `QuotaExhaustedError` flips status to `quota-wait` and polls every 60 s until the API recovers, then auto-resumes.
- After every apply, `runDataQualityAudit()` produces a score + Fix buttons. The data-quality agent (`server/dataQualityAgent.ts`) self-heals via compute + research rules.
- 4-layer duplicate prevention; auto-reapply on doc upload or config patch.
- Dynamic skinning: `CompanyConfigProvider` context drives logo / colors / currency / locale / favicon / hero image / tagline / footer; widget storage keys are scoped per slug.

## Design tokens

Brand/UI colors live as CSS custom properties on `:root` in `client/src/index.css`:
- **Brand**: `--color-brand-primary` (#183A56), `--color-brand-secondary` (#2E7D32), `--color-brand-accent` (#C8102E), plus `*-hover` and `*-light` variants.
- **Semantic**: `--color-semantic-{success,warning,warning-amber,error,info}`.
- **Neutral**: `--color-neutral-{white,black,grey100,grey300,grey500,grey700}`.
- **Utility**: `--color-util-{purple,cyan,gold}`.

Use via Tailwind arbitrary values (`text-[var(--color-brand-primary)]`) or the typed `cssVar` export from `client/src/lib/designTokens.ts`. White-label override: `company-config-context.tsx` calls `document.documentElement.style.setProperty()` to swap CSS vars at runtime when an active tenant config has overrides.

## MCP integration

`/mcp-config` page exposes 10 tools (AI Ingestion Wizard, Connect & Analyze, Field Mapping, QA Gate, Sync Status, AI Data Analysis, Schema Explorer, Conflict Resolver, Health Monitor, Batch Import). Production-ready API clients live in `server/`:

| Client | File | Auth |
|---|---|---|
| Jira | `jiraClient.ts` | Basic + API Token |
| ServiceNow | `serviceNowClient.ts` | Basic |
| Azure DevOps | `azureDevOpsClient.ts` | PAT |
| Planview | `planviewClient.ts` | API Key / OAuth |
| MS Project Online | `msProjectClient.ts` | Azure AD client credentials |
| Smartsheet | `smartsheetClient.ts` | Access Token |
| Rally / Broadcom | `rallyClient.ts` | API Key (ZSESSIONID) |
| Monday.com | `mondayClient.ts` | API Key |
| Asana | `asanaClient.ts` | PAT / OAuth |
| OpenProject | `openProjectClient.ts` | full CRUD + bidirectional sync at `/api/integrations/openproject/*` |

Sync: cron-scheduled jobs (60-s tick), webhook receivers, conflict strategies (`source_wins` / `target_wins` / `last_write_wins` / `manual`). MCP tables: `sync_jobs`, `sync_job_runs`, `webhook_endpoints`, `webhook_events`, `ingestion_sessions`, `qa_reviews`, `clarifying_questions`.

## Dev / prod database

Dev uses the Repl's Replit-managed Postgres. Production deployment gets its own Replit-managed Postgres (auto-provisioned on first publish). Workflow: `pg_dump` from dev → restore into prod via `psql "$PROD_DATABASE_URL" < .local/backups/<dump>.sql`. After that, dev and prod are independent — agent experiments in dev don't affect live users.

A re-sync **overwrites prod-only writes**. The white-label wizard is destructive (`purgeConfigData()` truncates 30+ tables); with separate DBs that risk is contained to whichever environment ran the wizard. On first publish before the seed restore runs, the prod app briefly shows default seed data — the restore replaces it within ~1 minute.

Deployment payload: `.gitignore` and `.dockerignore` exclude `.local/`, `.cache/`, `.config/`, `*.sql`, and bulk source files (`attached_assets/*.{pdf,mp3,xlsx,docx,zip}`). Subdirectories of `attached_assets/` (e.g. `project_templates/`, `generated_images/`) are still shipped because the wildcards only match top-level files. **If you add new runtime assets under `attached_assets/`, put them in a subdirectory.**

## Automated regression gates

Two gates run on every code change and every `mark_task_complete`:

1. **Tests** — `node --import tsx --test tests/*.test.ts` (or the `test` workflow). 228+ tests covering OKR/KR shaping, layout schema, dashboard initiative counts, white-label research validation, multi-tenant isolation, and the scoped-storage guardrail.
2. **Typecheck** — `npm run check` (`tsc --noEmit`) across `client/`, `server/`, `shared/`.

Both gates also run in `.github/workflows/test.yml` on every push and PR. To make them hard-required for merging into `main`, add `Tests / Run regression tests` and `Tests / TypeScript type check` to GitHub branch-protection.

To add a regression test, drop `*.test.ts` into `tests/` using `node:test` + `node:assert/strict` — it's auto-discovered by both runners.

### Test import hygiene

`server/storage.ts` exports `bootstrapStorage()` for seed side-effects. Module-load is side-effect-free; only `server/index.ts` calls `bootstrapStorage()` at boot. **If you add new seed logic, place it inside `bootstrapStorage()` — not at module top-level** (otherwise every test that transitively imports storage will trigger 10–12 s of seed queries). Heavy SDK clients in `whiteLabelWizard.ts` are lazy-instantiated via `getAnthropic()` / `getXai()` getters for the same reason.

## Recent changes (compressed)

Detail for any entry below is in git log. Most recent first.

- **Jun 1 2026 — Business-case risk now derives from delivery health, not priority**: users saw EVERY generated business case as "high risk". Two-part root cause: (1) the wizard seeded ~16/22 projects as `priority="critical"`, and (2) `business_cases.risk_level` was a function of priority (critical→high), so all cases inherited "high" — priority (importance) was conflated with risk (likelihood of failure). Fix in `server/whiteLabelEnrichment.ts`: the realism pass now also assigns a realistic project priority MIX (required `priority` z.enum added to `RealismItemSchema`/`ProjectContext` + `ProjectRealismOverlay` in `documentGrounding.ts`; prompt guidance against all-critical; `applyRealismOverlay` writes `normalizePriority()`) — but priority is presentation only and never feeds risk. New `riskFromProjectHealth()` scores status/predictability/flow/budget-burn-vs-scope-delivered (≥3→high, ≥1→medium, else low). New `ensureBusinessCaseRisk(configId)` recomputes each case's band from its anchor (first linked) project's health; `rejected` stays high; unknown anchor is SKIPPED (no fabrication); idempotent. Wired as non-blocking step 8 of `enrichWhiteLabelData` (new tenants) and into `observabilityBackfillRunner` (existing tenants, reports `businessCaseRiskUpdated`). Ops Risk (`operationalRiskScore`) was already live-computed and self-corrected once realism projected real health. Validated live on Chubb: 6/6 high → 2 high / 2 medium / 2 low. Tests in `tests/businessCaseRisk.test.ts` (368 total).
- **Jun 1 2026 — Value streams renamed to genuine FLOWS OF VALUE (not org segments)**: the wizard seeded `value_streams` 1:1 from divisions, so every stream carried an org/segment name (e.g. Chubb's "North America Commercial P&C Insurance") — which is org structure, NOT a value stream. New `ensureTenantValueStreams(configId)` (`server/valueStreamNamer.ts`) AI-renames each tenant's segment-named streams IN PLACE (keeps ids → ART/epic/project FKs intact) into real flows of value (operational e.g. "Quote-to-Bind", "Claims Intake-to-Settlement", "Policy Servicing & Renewals"; development e.g. "Core Platform Modernization", "Digital Customer Experience"), grounded in the tenant's industry + each stream's OWN projects (Anthropic haiku→sonnet). Same **run-once-then-replay** pattern as the realism/observability passes: rename map cached in `grounded_facts` BEFORE persist (`valueStreamNames` + `valueStreamsNamedAt` marker), keyed by the **stable value-stream id** (`${configId}-vs-${div.id}`, deterministic across purge+reseed) with normalized seed name as fallback — so a re-apply REPLAYS with zero AI spend. A valid-but-empty AI result still sets the marker (no repeat spend); only an all-models-failed result is left unmarked to retry. Wired as non-blocking **step 7** of `enrichWhiteLabelData` (every new tenant gets it) and backfilled all 9 existing tenants via the existing `/api/admin/observability/backfill` route (its runner now also calls the namer). Gated off in tests/CI via `SKIP_VALUE_STREAM_NAMING=1` / `SKIP_STRATEGY_RESEARCH=1`. Pure helpers `shouldNameValueStreams` / `normalizeValueStreamNames` / `planRenames` unit-tested in `tests/valueStreamNamer.test.ts` (355 total). Validated live: Chubb → 6 genuine streams; re-run renamed 0 (idempotent).
- **Jun 1 2026 — Per-tenant value-stream drivers + generated observability catalog (no more shared/curated-only data)**: two white-label robustness additions wired as non-blocking steps 5 & 6 of `enrichWhiteLabelData()` so EVERY tenant gets them automatically, plus a one-time backfill of all existing tenants. (1) **Value-stream Key Drivers are now per-stream from real DB rows.** `/api/value-streams/dashboard` was rewritten to call `computeStreamDrivers(type, streamProjects)` (`server/valueStreamDrivers.ts`, pure + unit-tested) so each stream's cards derive from THAT stream's own projects (operational → ROI/delivery + cycle/flow/throughput; development → OKR/predictability/velocity + WIP) instead of mapping the same 9 global vro/pmo metrics onto every card; empty streams yield no drivers (no fabricated constants). Credit-free `ensureValueStreamMetrics(configId)` rolls up per-stream leadTime/throughput onto `value_streams`. (2) **Observability service catalog generated per tenant.** `ensureTenantObservability(configId)` (`server/observabilityGenerator.ts`) generates a realistic, project-linked catalog (services + dependencies + SOPs) grounded in the tenant's real projects/divisions via Anthropic (two SEPARATE calls — services+deps, then SOPs — splitting fixed a ~2-min single-call timeout; haiku→sonnet, maxRetries 1). **Run-once-then-replay**: the catalog is cached in `grounded_facts` (`observability` + `observabilityGeneratedAt` marker) BEFORE persistence, so an interrupted persist never loses paid AI output — every later run RECONCILES the cached catalog onto whatever exists (conflict-safe services by slug, deps deduped by upstream→downstream id pair, SOPs guarded) and converges to the full catalog with zero AI re-spend. Idempotent, per-`config_id`, `storage.scoped()` writes, gated off in tests/CI via `SKIP_OBSERVABILITY=1` / `SKIP_STRATEGY_RESEARCH=1`. Curated WTW/Tokio seeds left as reference quality. Backfilled all 9 tenants (each now has 13–19 services + deps + 3 SOPs, most project-linked) via a dev-only admin route (`server/observabilityBackfillRunner.ts` + `/api/admin/observability/backfill[/status]` in `adminSeedRoutes.ts`, hard-disabled in production). Tests: `tests/valueStreamDrivers.test.ts` (8) + `tests/observabilityGenerator.test.ts` (3); 348 total.
- **May 31 2026 — Projects-per-segment FLOOR enforced at apply**: added `ensureSegmentProjectFloor(configId)` to `server/whiteLabelDensity.ts` and wired it into `enrichWhiteLabelData()` as step "2b" — BEFORE the realism pass and the per-project depth fill, so generated projects pick up realistic numbers + full feature/story/resource/milestone/intervention depth. It guarantees every OPERATING (leaf) division anchors **≥3 projects**, generating the deficit as deterministic, currency-aware, *industry-typical* transformation initiatives (labelled as such — never fabricated company facts) plus exactly one `project_financials` row each. Leaf detection (`leafDivisionIds()`, pure + unit-tested) keys off the parent/child graph, NOT the `level` label, because hierarchy shape is inconsistent across tenants: WTW segments are containers with leaf children, but **AXA is inverted** (its `division` rows are parents, its `segment` rows are the leaves). Idempotent (deterministic ids `${divisionId}-segproj-${idx}` + `ON CONFLICT DO NOTHING`), per-`config_id`, gated off in tests/CI via `SKIP_DENSITY_FILL=1` / `SKIP_STRATEGY_RESEARCH=1`. This is the one density path that adds net-new projects (to reach the per-segment floor); it does NOT chase a flagship's absolute count (40–64), which still needs curated seeds. Validated live on a thin EUR tenant: 2 leaves at 1 project → +4 (3 each), € currency correct, re-run added 0. Tests in `tests/whiteLabelDensity.test.ts`; docs in `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` §12.
- **May 31 2026 — Density now ENFORCED automatically at apply (no more skeletons)**: added `server/whiteLabelDensity.ts` (`ensureTenantDensity`) and wired it as the final, non-blocking step of `enrichWhiteLabelData()` — the single apply entry point shared by wizard apply (Phase Final), every re-apply, and the doc-grounding endpoint. It audits each project's row counts and **deterministically (credit-free) backfills only the per-project deficit** to the §12 bar: features (3–4) + ~3 stories each, resources (6–7), milestones (3–4), dependencies (2–3), interventions (12–15). Idempotent (deterministic ids + `ON CONFLICT DO NOTHING`), currency-aware, multi-tenant safe (per-`config_id`). The only AI touch is one executive-insight generation, gated to fire **only** when the filled tenant is the active config. Story depth is audited PER FEATURE so wizard-seeded features that sit at the feature floor but have no stories also get topped up. Gated off in tests/CI via `SKIP_DENSITY_FILL=1` (and the existing `SKIP_STRATEGY_RESEARCH=1`). Validated live on a thin tenant (UnipolSai): one run added 398 rows and every per-project ratio reached the bar; re-run added 0 (idempotent). Tests in `tests/whiteLabelDensity.test.ts` (334 total now); docs in `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` §12 "Automatic enforcement".
- **May 31 2026 — Completeness bar documented (DENSITY = definition of done)**: pinned the standard that every current AND future tenant must match the DENSITY of the reference flagships (AXA, Burns & McDonnell, WTW, Tokio Marine), not merely have ≥1 row per table. Added `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` §12 (per-entity targets + per-unit ratios + a copy-paste density-audit SQL) and a matching bullet in the White-label wizard section above. Clarified **realism ≠ completeness** (the realism pass projects realistic numbers but adds no volume; populate to the bar first, then run realism). Audit of live tenants showed Chubb below the bar on epics/resources/milestones/dependencies and critically thin on interventions (17) + executive_insights (0), while its corporate/division layer is solid; `kpis`-flat=0 is a by-design non-gap (dashboards read `division_kpis`).
- **May 31 2026 — Project realism pass (run-once, then replay)**: added a credit-safe AI step to the White-Label Data Enrichment Service (`server/whiteLabelEnrichment.ts`) so portfolio numbers look real instead of name-hash-derived. `ensureProjectRealism(configId)` runs Anthropic (haiku→sonnet, batches of 8) over ALL of a tenant's projects to project realistic, internally-consistent budgets/ROI/scope/velocity/OKRs, writes them back (`projects` + `project_financials`), and **caches the overlay in `grounded_facts` keyed by normalized project name** with a `projectsEnrichedAt` marker. Re-applies (which purge+reseed) REPLAY the cached overlay with zero Anthropic spend; a document upload rebuilds `grounded_facts` and clears the marker (intentional retry). Pure, unit-tested core: `shouldEnrichProjects()` (marker gating) + `reconcileProjectMetrics()` (non-destructive merge — keeps good values, clamps spent≤total, delivered≤total, realized ROI≤expected for in-flight, pct 0..100). Gated off in tests/CI via `SKIP_PROJECT_REALISM=1` (also honors the existing `SKIP_STRATEGY_RESEARCH=1`). Wired as step 3 of `enrichWhiteLabelData`, non-blocking. Tests in `tests/projectRealism.test.ts` (327 total now).
- **May 12 2026 — Task #21 WTW portfolio rebuild**: 40 WTW projects (9 completed, 31 active across green/amber/at-risk/delayed/red/active) covering full agentic-AI use-case set. Anthropic-driven generator (`server/projectGenerator.ts` + `generateObject`/zod, claude-haiku-4-5, 300s timeout, lenient schema with `.optional()` defaults + `.catch()` enums); seeder (`server/wtwLlmSeeder.ts`, 24 seeds) with idempotent inserts; admin POST/GET routes (`server/adminSeedRoutes.ts`, dev-only) hosted in long-lived dev server to avoid 2-min shell timeouts. KPIs normalized to 15 canonical buckets (Observability/Reliability, Governance/Compliance, Financial/FinOps, OCM/Adoption, Operational, Strategic, Risk, Data/AI Quality, Delivery, Security, Quality, Business Outcome, Customer, People, ESG) via `normalizeKpiCategory()` applied at write-time and via one-shot DB migration (177 KPIs reduced from 97 messy categories). Side-by-side Tavily vs Perplexity research evaluation in `.local/api-comparison/README.md` — verdict: keep Perplexity for wizard deep-research, add Tavily as cheap structured-chunks layer for grounding + per-project citations. Retrofit runner (`server/wtwRetrofitRunner.ts` + admin routes) partially completed (~6 deps, 48 resources, 46 interventions added before in-memory state reset bug — see follow-up). Total: 40 projects, 163 features, 177 KPIs, 168 deps, 270 resources, 421 interventions.
- **May 12 2026 — Task #19 HITL/HOOTL Phase 1**: shared `<AutonomyBadge>` (green/amber/grey tri-state) with policy-explainer tooltip; 30-day rollup strip on Agent Command Center with click-to-filter (auto-approved / human-approved / dismissed / pending); `autonomy_mode` column on `white_label_configs` (default `hitl`); Settings → System tab picker (Off / HITL / HOOTL / Full Auto). **Visibility-only — no decision logic changed.**
- **May 4 2026** — WTW data alignment: division hierarchy aligned to 10-K reporting segments (3 segments + 12 child divisions); 5 completed projects added for demo; 11 active projects with full SAFe hierarchy and source citations; Fall 2025 doc data ingested (employee count, OKRs, acquisitions, executives).
- **May 2 2026 — Tasks #123 & #125**: mandatory tenant scoping. `storage.scoped(configId)` view added to `server/storage.ts`; 20 sensitive write methods migrated; regression guardrail in `tests/scopedStorageGuardrail.test.ts`.
- **Apr 30 2026 — Tasks #87, #89, #108, #114**: agent-first foundation (component-registry surface via `streamObject`/`useObject`, `MessageParts` chat, `agentTools.ts`); rolled out to FinOps / Planning / OCM pages; agent-composed dashboards (`dashboard_layouts` table + 5 CRUD endpoints, LayoutSpec Zod, 5 component kinds, Compose/Pin/Save UI); default-template support with partial unique index.
- **Apr 29 2026** — Dev/prod DB split (Option 2); deployment payload exclusions; white-label super-prompt at `docs/WHITE_LABEL_ONBOARDING_PROMPT.md`; TMO dashboard data hardening (`parseKeyResults`/`formatKeyResult`, accessible sparklines).
- **Apr 28 2026** — Project Progress tick-and-tie: Features/Stories/Tasks/Burndown reconciled across 64 AXA projects; `/api/projects/enriched` now returns done counts.
- **Apr 20 2026** — Document grounding: `server/documentGrounding.ts` + `grounded_facts` JSON column; PDF facts override Perplexity at apply Phase 0; idempotent insertion of policies/capabilities/climate metrics at Phase Final.
- **Apr (early) 2026** — Ask the PM full-screen redesign (`FullScreenChat.tsx`, conversation sidebar, ownership-checked CRUD); dataset context now includes OKRs+KRs, KPIs, active interventions.
- **Mar 2026** — Company-agnostic simulation engine (`agentSimulation.ts` reads project names from active config); research prompt overhaul (per-segment KPI/OKR extraction in parallel, deterministic VRO metrics, multi-model pipeline, quota-aware retry, self-healing data agent).
- **Feb 2026** — AI output persistence (chat messages, executive insights, impact analyses written to PostgreSQL); static-data elimination (6 legacy files removed; `dataHub.ts` switched to data-store pattern populated by `/api/portfolio-data`); VROMetricCard migrated from static `OKRS` constant to `/api/okrs`.
