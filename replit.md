# Enterprise Transformation Dashboard

## Overview

White-Label Enterprise Transformation Dashboard with full SAFe PPM-ART ontology. Full-stack TypeScript app with MCP server integrations for external PPM tools (OpenProject, Jira, Azure DevOps, ServiceNow, Planview, MS Project, Smartsheet, Rally and Monday), AI-powered analysis via Anthropic/xAI/Gemini/Perplexity, and per-tenant data isolation via `config_id` on tenant-scoped tables. Allianz's Asana delivery connection is separate: it reads one approved private Asana project and stores task-to-project mappings in Allianz only; it does not write to Asana.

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
| Asana | `server/asanaManagedClient.ts`, surfaced in PMO Agent → Asana work | Replit-managed connector; read-only for the approved private Allianz project. Do not enable the legacy PAT/OAuth adapter for Allianz. |
| OpenProject | `openProjectClient.ts` | full CRUD + bidirectional sync at `/api/integrations/openproject/*` |

## Swappable AI provider (tenant-wide, $0 API option)

All tenant-facing AI (executive insights, Ask-PM, business-case AIOps, layout compose, copilot, AI ingestion — not just the white-label wizard) builds its AI-SDK model through `getModel(modelId)` / `getAnthropic()` in `server/aiModels.ts`. One env var flips every feature:
- **Default / `AI_PROVIDER` unset** → the AI-integrations Anthropic gateway (paid), identical to prior behavior.
- **`AI_PROVIDER=cli`** → a custom `LanguageModelV3` (`server/cliModel.ts`) that shells every `generateObject`/`generateText`/`streamObject`/`streamText` call to the local `claude` CLI (your Pro/Max subscription, zero API credits). Object generation works (SDK JSON schema injected into the prompt); streaming is buffered into one chunk and app-defined tool calls are dropped (chat degrades to a single text answer).

Production: `@anthropic-ai/claude-code` is a runtime dependency so the binary ships automatically; authenticate headlessly with `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`) + `AI_PROVIDER=cli` as deployment secrets. See `AntAgent.md` §1 for full details.

Sync: cron-scheduled jobs (60-s tick), webhook receivers, conflict strategies (`source_wins` / `target_wins` / `last_write_wins` / `manual`). MCP tables: `sync_jobs`, `sync_job_runs`, `webhook_endpoints`, `webhook_events`, `ingestion_sessions`, `qa_reviews`, `clarifying_questions`.

## Dev / prod database

Dev and production use separate Replit-managed Postgres databases. Publishing applies development schema changes to production, but normal republishing does not copy development records. To replace production with current development data, the user must explicitly select the development-data/overwrite option in Publishing's production database settings. Do not restore old bundled SQL/snapshot files, point production at the development database, or add custom production schema migrations to startup/build scripts.

A full replacement **overwrites prod-only writes across all companies**. Explain this before replacement, preserve any needed production data, and let the user confirm the operation in Publishing. Afterwards, verify the active company, project values, and retained uploaded-document records using read-only production queries. Dev and prod remain independent after the copy; later development changes require another explicit data copy. The white-label wizard is destructive, so it is not a substitute for data synchronization. Uploaded reports retain parsed content in the database, not their original binary files.

Deployment payload: `.gitignore` and `.dockerignore` exclude `.local/`, `.cache/`, `.config/`, `*.sql`, and bulk source files (`attached_assets/*.{pdf,mp3,xlsx,docx,zip}`). Subdirectories of `attached_assets/` (e.g. `project_templates/`, `generated_images/`) are still shipped because the wildcards only match top-level files. **If you add new runtime assets under `attached_assets/`, put them in a subdirectory.**

## Automated regression gates

Two gates run on every code change and every `mark_task_complete`:

1. **Tests** — `node --import tsx --test tests/*.test.ts` (or the `test` workflow). 228+ tests covering OKR/KR shaping, layout schema, dashboard initiative counts, white-label research validation, multi-tenant isolation, and the scoped-storage guardrail.
2. **Typecheck** — `npm run check` (`tsc --noEmit`) across `client/`, `server/`, `shared/`.

Both gates also run in `.github/workflows/test.yml` on every push and PR. To make them hard-required for merging into `main`, add `Tests / Run regression tests` and `Tests / TypeScript type check` to GitHub branch-protection.

To add a regression test, drop `*.test.ts` into `tests/` using `node:test` + `node:assert/strict` — it's auto-discovered by both runners.

### Log volume matters for publishing

Two publish failures happened because workflow logs (`.local/state/workflow-logs`) grew to ~15 GB, pushing the deployment image past its ~8 GiB cap and failing the layer push. Root causes: (1) the demo simulator logged several lines per 12s tick, and (2) the express request logger dumped full JSON response bodies for every /api call (~40 MB/min). Rules for contributors:

- **Never log per-tick** in background loops (`server/agentSimulation.ts` etc.). Log at startup and on error (`console.error`) only.
- **Keep the request-logger truncation** in `server/index.ts` (bodies capped to 120 chars).
- Guards: `tests/logVolumeGuard.test.ts` fails if the truncation is removed or per-tick logging returns; `server/logVolumeWatchdog.ts` measures the log dir at boot + hourly and warns loudly past 1 GiB.

### Test import hygiene

`server/storage.ts` exports `bootstrapStorage()` for seed side-effects. Module-load is side-effect-free; only `server/index.ts` calls `bootstrapStorage()` at boot. **If you add new seed logic, place it inside `bootstrapStorage()` — not at module top-level** (otherwise every test that transitively imports storage will trigger 10–12 s of seed queries). Heavy SDK clients in `whiteLabelWizard.ts` are lazy-instantiated via `getAnthropic()` / `getXai()` getters for the same reason.

## Recent changes (compressed)

Detail for any entry below is in git log. For the full change history, see `docs/CHANGELOG.md`. Most recent first.

- **Dec 2 2026 — MetLife operating detail**: `server/metlifeOperatingDetail.ts` (run via `scripts/enrich-metlife-operating-detail.ts`) gives MetLife 9 fully scored business cases (modeled cash flows matched to project_financials), 28 KPIs (reported segment earnings/AUM/expense ratio plus one modeled KPI per project) and a focused 8-service AIOps catalog with linked incidents and deploy gates. `aiopsCatalogScope: "focused"` in grounded_facts disables per-project modeled service coverage. `server/metlifeMnaDeals.ts` (run via `scripts/seed-metlife-mna-deals.ts`) adds MetLife's 4 public transactions (PineBridge, Mesirow teams, Talcott VA transfer, Chariot Re) to the M&A workspace with labeled illustrative workstreams, value cases, risks and IMO checklist.
- **Dec 2 2026 — MetLife onboarding finished safely**: report grounding recovers from oversized windows (split + checkpoint resume), fails fast on permanent provider errors and records unreadable sections as partial coverage; re-extraction keeps curated grounded_facts keys. MetLife was enriched in place (`server/metlifeEnrichment.ts`, profile in `shared/metlifeProfile.ts`): 19 sourced projects (≥3 per segment), named value streams, verified 3Q26 segment KPIs, 10-K risk factors, dated news/M&A and a grounded executive overview. The failed duplicate draft is archived (status `archived`, hidden from the company list, restorable).
- **Jun 1 2026 — Business-case risk now derives from delivery health, not priority**: users saw EVERY generated business case as "high risk". Two-part root cause: (1) the wizard seeded ~16/22 projects as `priority="critical"`, and (2) `business_cases.risk_level` was a function of priority (critical→high), so all cases inherited "high" — priority (importance) was conflated with risk (likelihood of failure). Fix in `server/whiteLabelEnrichment.ts`: the realism pass now also assigns a realistic project priority MIX (required `priority` z.enum added to `RealismItemSchema`/`ProjectContext` + `ProjectRealismOverlay` in `documentGrounding.ts`; prompt guidance against all-critical; `applyRealismOverlay` writes `normalizePriority()`) — but priority is presentation only and never feeds risk. New `riskFromProjectHealth()` scores status/predictability/flow/budget-burn-vs-scope-delivered (≥3→high, ≥1→medium, else low). New `ensureBusinessCaseRisk(configId)` recomputes each case's band from its anchor (first linked) project's health; `rejected` stays high; unknown anchor is SKIPPED (no fabrication); idempotent. Wired as non-blocking step 8 of `enrichWhiteLabelData` (new tenants) and into `observabilityBackfillRunner` (existing tenants, reports `businessCaseRiskUpdated`). Ops Risk (`operationalRiskScore`) was already live-computed and self-corrected once realism projected real health. Validated live on Chubb: 6/6 high → 2 high / 2 medium / 2 low. Tests in `tests/businessCaseRisk.test.ts` (368 total).
- **Jun 1 2026 — Value streams renamed to genuine FLOWS OF VALUE (not org segments)**: the wizard seeded `value_streams` 1:1 from divisions, so every stream carried an org/segment name (e.g. Chubb's "North America Commercial P&C Insurance") — which is org structure, NOT a value stream. New `ensureTenantValueStreams(configId)` (`server/valueStreamNamer.ts`) AI-renames each tenant's segment-named streams IN PLACE (keeps ids → ART/epic/project FKs intact) into real flows of value (operational e.g. "Quote-to-Bind", "Claims Intake-to-Settlement", "Policy Servicing & Renewals"; development e.g. "Core Platform Modernization", "Digital Customer Experience"), grounded in the tenant's industry + each stream's OWN projects (Anthropic haiku→sonnet). Same **run-once-then-replay** pattern as the realism/observability passes: rename map cached in `grounded_facts` BEFORE persist (`valueStreamNames` + `valueStreamsNamedAt` marker), keyed by the **stable value-stream id** (`${configId}-vs-${div.id}`, deterministic across purge+reseed) with normalized seed name as fallback — so a re-apply REPLAYS with zero AI spend. A valid-but-empty AI result still sets the marker (no repeat spend); only an all-models-failed result is left unmarked to retry. Wired as non-blocking **step 7** of `enrichWhiteLabelData` (every new tenant gets it) and backfilled all 9 existing tenants via the existing `/api/admin/observability/backfill` route (its runner now also calls the namer). Gated off in tests/CI via `SKIP_VALUE_STREAM_NAMING=1` / `SKIP_STRATEGY_RESEARCH=1`. Pure helpers `shouldNameValueStreams` / `normalizeValueStreamNames` / `planRenames` unit-tested in `tests/valueStreamNamer.test.ts` (355 total). Validated live: Chubb → 6 genuine streams; re-run renamed 0 (idempotent).
- **Jun 1 2026 — Per-tenant value-stream drivers + generated observability catalog (no more shared/curated-only data)**: two white-label robustness additions wired as non-blocking steps 5 & 6 of `enrichWhiteLabelData()` so EVERY tenant gets them automatically, plus a one-time backfill of all existing tenants. (1) **Value-stream Key Drivers are now per-stream from real DB rows.** `/api/value-streams/dashboard` was rewritten to call `computeStreamDrivers(type, streamProjects)` (`server/valueStreamDrivers.ts`, pure + unit-tested) so each stream's cards derive from THAT stream's own projects (operational → ROI/delivery + cycle/flow/throughput; development → OKR/predictability/velocity + WIP) instead of mapping the same 9 global vro/pmo metrics onto every card; empty streams yield no drivers (no fabricated constants). Credit-free `ensureValueStreamMetrics(configId)` rolls up per-stream leadTime/throughput onto `value_streams`. (2) **Observability service catalog generated per tenant.** `ensureTenantObservability(configId)` (`server/observabilityGenerator.ts`) generates a realistic, project-linked catalog (services + dependencies + SOPs) grounded in the tenant's real projects/divisions via Anthropic (two SEPARATE calls — services+deps, then SOPs — splitting fixed a ~2-min single-call timeout; haiku→sonnet, maxRetries 1). **Run-once-then-replay**: the catalog is cached in `grounded_facts` (`observability` + `observabilityGeneratedAt` marker) BEFORE persistence, so an interrupted persist never loses paid AI output — every later run RECONCILES the cached catalog onto whatever exists (conflict-safe services by slug, deps deduped by upstream→downstream id pair, SOPs guarded) and converges to the full catalog with zero AI re-spend. Idempotent, per-`config_id`, `storage.scoped()` writes, gated off in tests/CI via `SKIP_OBSERVABILITY=1` / `SKIP_STRATEGY_RESEARCH=1`. Curated WTW/Tokio seeds left as reference quality. Backfilled all 9 tenants (each now has 13–19 services + deps + 3 SOPs, most project-linked) via a dev-only admin route (`server/observabilityBackfillRunner.ts` + `/api/admin/observability/backfill[/status]` in `adminSeedRoutes.ts`, hard-disabled in production). Tests: `tests/valueStreamDrivers.test.ts` (8) + `tests/observabilityGenerator.test.ts` (3); 348 total.
- **May 31 2026 — Projects-per-segment FLOOR enforced at apply**: added `ensureSegmentProjectFloor(configId)` to `server/whiteLabelDensity.ts` and wired it into `enrichWhiteLabelData()` as step "2b" — BEFORE the realism pass and the per-project depth fill, so generated projects pick up realistic numbers + full feature/story/resource/milestone/intervention depth. It guarantees every OPERATING (leaf) division anchors **≥3 projects**, generating the deficit as deterministic, currency-aware, *industry-typical* transformation initiatives (labelled as such — never fabricated company facts) plus exactly one `project_financials` row each. Leaf detection (`leafDivisionIds()`, pure + unit-tested) keys off the parent/child graph, NOT the `level` label, because hierarchy shape is inconsistent across tenants: WTW segments are containers with leaf children, but **AXA is inverted** (its `division` rows are parents, its `segment` rows are the leaves). Idempotent (deterministic ids `${divisionId}-segproj-${idx}` + `ON CONFLICT DO NOTHING`), per-`config_id`, gated off in tests/CI via `SKIP_DENSITY_FILL=1` / `SKIP_STRATEGY_RESEARCH=1`. This is the one density path that adds net-new projects (to reach the per-segment floor); it does NOT chase a flagship's absolute count (40–64), which still needs curated seeds. Validated live on a thin EUR tenant: 2 leaves at 1 project → +4 (3 each), € currency correct, re-run added 0. Tests in `tests/whiteLabelDensity.test.ts`; docs in `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` §12.
- **May 31 2026 — Density now ENFORCED automatically at apply (no more skeletons)**: added `server/whiteLabelDensity.ts` (`ensureTenantDensity`) and wired it as the final, non-blocking step of `enrichWhiteLabelData()` — the single apply entry point shared by wizard apply (Phase Final), every re-apply, and the doc-grounding endpoint. It audits each project's row counts and **deterministically (credit-free) backfills only the per-project deficit** to the §12 bar: features (3–4) + ~3 stories each, resources (6–7), milestones (3–4), dependencies (2–3), interventions (12–15). Idempotent (deterministic ids + `ON CONFLICT DO NOTHING`), currency-aware, multi-tenant safe (per-`config_id`). The only AI touch is one executive-insight generation, gated to fire **only** when the filled tenant is the active config. Story depth is audited PER FEATURE so wizard-seeded features that sit at the feature floor but have no stories also get topped up. Gated off in tests/CI via `SKIP_DENSITY_FILL=1` (and the existing `SKIP_STRATEGY_RESEARCH=1`). Validated live on a thin tenant (UnipolSai): one run added 398 rows and every per-project ratio reached the bar; re-run added 0 (idempotent). Tests in `tests/whiteLabelDensity.test.ts` (334 total now); docs in `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` §12 "Automatic enforcement".

Older entries (May 31 2026 and earlier) have moved to `docs/CHANGELOG.md`.
