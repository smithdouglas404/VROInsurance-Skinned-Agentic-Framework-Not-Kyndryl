# Enterprise Transformation Dashboard

## Overview

This is a **White-Label Enterprise Transformation Dashboard** with complete SAFe PPM-ART ontology. It's a full-stack TypeScript application featuring MCP server integration for bidirectional sync with external PPM tools (OpenProject, Jira, Azure DevOps, ServiceNow), AI-powered data analysis via Anthropic, and comprehensive project portfolio management. All data is company-agnostic and dynamically populated via the White-Label Client Onboarding Wizard. All data stored in PostgreSQL with per-company config isolation (`config_id` on all tenant-scoped tables).

## Design Tokens & Color System

All brand/UI colors are centralized via CSS custom properties defined in `client/src/index.css` on `:root`. This enables consistent white-label theming:

- **Brand tokens**: `--color-brand-primary` (#183A56), `--color-brand-secondary` (#2E7D32), `--color-brand-accent` (#C8102E), `--color-brand-yellow`, `--color-brand-primary-hover`, `--color-brand-primary-light`
- **Semantic tokens**: `--color-semantic-success`, `--color-semantic-warning`, `--color-semantic-warning-amber`, `--color-semantic-error`, `--color-semantic-info`
- **Neutral tokens**: `--color-neutral-white`, `--color-neutral-black`, `--color-neutral-grey100`/`300`/`500`/`700`
- **Utility tokens**: `--color-util-purple`, `--color-util-cyan`, `--color-util-gold`

**Usage in components**: Use `var(--color-brand-primary)` in Tailwind arbitrary values (`text-[var(--color-brand-primary)]`) or inline styles. The `cssVar` export from `client/src/lib/designTokens.ts` provides typed references (e.g., `cssVar.brandPrimary`). The `colors` export also references CSS vars.

**White-label dynamic override**: `company-config-context.tsx` calls `document.documentElement.style.setProperty()` to override CSS vars at runtime when a white-label config is active. All brand/semantic tokens are updated including hover states.

## Recent Changes (May 2026)

- **Division Hierarchy Aligned to WTW 10-K Reporting Segments (May 4 2026)**:
  - **Problem**: Division hierarchy did not match WTW's actual 10-K SEC filing structure, causing KPIs/OKRs misalignment. Sub-divisions were displaying as separate top-level segments.
  - **Division names updated to 10-K language**: Health Solutions→"Health & Benefits", Wealth Solutions→"Retirement", Career→"Talent & Rewards", Benefits Delivery & Outsourcing→"Benefits Delivery & Administration"
  - **Enterprise segment created**: Added "Corporate & Enterprise" parent segment grouping 5 support functions (Global Services & Solutions, Legal & Compliance, Data & Analytics, Cybersecurity & Risk Engineering, Finance & Corporate) — previously these were unparented `support` level items, now properly parented as `division` children.
  - **Segment financials set to 10-K values**: HWC $8.1B (+5.5% YoY), R&B $4.0B (+5.8% YoY)
  - **Dashboard hierarchy fix**: Fixed inverted filter logic in `dashboard.tsx` lines 780-785 — was treating `level==='division'` as top-level and `level==='segment'` as children (backwards). Now correctly renders 3 parent segments (HWC, R&B, Corporate & Enterprise) each with nested child divisions.
  - **Segment page project rollup fix**: Updated `SegmentPage.tsx` to include projects from child divisions when viewing a parent segment page. Added `useDivisions` hook to find children and include their IDs in the project filter. HWC now shows 6 projects, R&B shows 6 projects.
  - **Total division structure**: 15 rows — 3 segments (HWC, R&B, Corporate & Enterprise) + 12 child divisions (4 HWC, 3 R&B, 5 Enterprise)

- **5 Completed Projects Added for Demo (May 4 2026)**:
  - **TRANZACT Strategic Divestiture (HWC)**: $632M sale to Brookfield Reinsurance, regulatory filings across 50 states, 800K+ policyholder migration
  - **Retirement & Actuarial Digital Transformation (HWC)**: Cloud actuarial platform on AWS, 5,000+ pension schemes migrated, AI mortality/longevity models
  - **Radar 5 Core Platform Development & Launch (R&B)**: Cloud-native rating engine, 85+ carrier migration, 50K+ quotes/day, actuarial pricing algorithms
  - **CRB Digital Placement Platform (R&B)**: Electronic trading for specialty lines, Lloyd's PPL integration, 12 carrier APIs, broker analytics
  - **Enterprise ERP & Finance Systems Modernization (Enterprise)**: Oracle Cloud across 140 countries, 40+ legacy ERP migration, 6-day financial close
  - **Per project**: 3 features, 6 stories, 12 tasks, 3-4 milestones, 1 epic, 1 financial, 4 metrics, 2 risks — all status='done'/'completed'
  - **Totals added**: 5 epics, 15 features, 30 stories, 60 tasks, 17 milestones, 5 financials, 20 metrics, 10 risks
  - **Grand totals**: 16 projects, 16 epics, 48 features, 96 stories, 192 tasks, 53 milestones, 36 risks, 64 metrics

- **WTW Comprehensive Project Data Population (May 4 2026, task #5)**:
  - **Data source**: Web search (Perplexity) for real WTW FY2024 financials, Newfront acquisition details, Radar 5 launch, GST program results, LifeSight/Cushon/TRANZACT details. All project descriptions cite sources.
  - **Cleaned**: Removed all previous generic project data (projects, features, stories, tasks, milestones, financials, metrics, risks, dependencies, interventions, challenges, PIs, teams, ARTs, value streams, epics).
  - **SAFe Infrastructure Created**:
    - 6 Value Streams: HWC Advisory, HWC Digital Platforms, R&B Placement, Insurance Analytics, Enterprise Ops, Enterprise Data & Cyber
    - 6 ARTs: Benefits Platform, HWC Advisory, Risk Broking, Radar Analytics, Transformation, Data & Cyber
    - 12 Teams: LifeSight Platform, Cushon Integration, Benefits Engineering, Total Rewards, Health Advisory, Newfront Integration, Placement Platform, Radar Core, Radar AI/GenAI, GST Operations, Data Engineering, Cybersecurity
    - 4 Program Increments: PI 2025.1 (completed), PI 2025.2 (completed), PI 2025.3 (active), PI 2025.4 (planning)
  - **11 Projects Created** (all grounded in real WTW events with source citations):
    - **HWC Segment (4)**: LifeSight DC Master Trust Expansion (GREEN), Cushon Workplace Savings Integration (AMBER), Global Benefits Connect Platform (RED), Total Rewards & Employee Experience Suite (GREEN)
    - **R&B Segment (4)**: Newfront Acquisition Integration Program (AMBER), Radar 5 Insurance Analytics Platform (GREEN), Reinsurance Capital Markets & JV Expansion (RED), Climate Risk & Resilience Hub (GREEN)
    - **Enterprise (3)**: Grow Simplify & Transform Savings Realization (COMPLETED), Enterprise Zero-Trust Cybersecurity Program (AMBER), Enterprise Data & AI Foundations (GREEN)
  - **Full SAFe Hierarchy Per Project**: 33 features (3/project), 66 stories (2/feature), 132 tasks (2/story), 36 milestones (3-4/project), 11 project financials, 44 project metrics (VRO/PMO — SPI, CPI, value realization, quality), 26 risks (2-3/project), 11 epics
  - **Cross-Project Dependencies (10)**: Cushon↔LifeSight, Benefits Connect→Data&AI, Newfront→Radar 5, Newfront→Zero-Trust, Reinsurance→Radar 5, Climate Risk→Data&AI, Total Rewards→Benefits Connect, Radar 5→Data&AI, LifeSight→Benefits Connect, Zero-Trust→Data&AI
  - **OCM/Governance Challenges (10)**: Post-acquisition cultural integration, legacy migration resistance, CISO vacancy, FCA regulatory complexity, Lloyd's market re-entry, AI governance, cross-segment data integration, transformation fatigue, CSRD/ISSB convergence, treaty broking talent scarcity
  - **Interventions (20 custom)**: Risk (5), Governance (3), OCM (4), FinOps (2), Quality (2), PMO (2), VRO (2) — covering critical issues like Benefits Connect overrun, Newfront cultural misalignment, CISO vacancy, Lloyd's regulatory delay, budget reallocation, EU AI Act compliance
  - **No code changes** — all updates were database-only (SQL inserts).
  - **Validated**: 174/174 tests pass, typecheck clean, app running correctly.

- **WTW Config Update with Fall 2025 Document Data (May 4 2026, task #4)**:
  - **Data source**: `attached_assets/WTW_Company_Overview_Word_document_[51]_1777907432623.docx` (Fall 2025 data)
  - **Company Overview**: Updated employee count from 47,000 → 48,900 (in both `company_overview` and `white_label_configs` tables)
  - **Division Hierarchy**: Added two parent segments — "Health, Wealth & Career" (HWC, 59% revenue) and "Risk & Broking" (R&B, 41% revenue) — as `level='segment'` rows in `divisions`. Updated 8 existing divisions with `parent_id` references: HWC children (Health & Benefits, Retirement, Talent & Rewards, Benefits Delivery & Administration), R&B children (Corporate Risk & Broking, Insurance Consulting & Technology, Reinsurance). Support functions now grouped under "Corporate & Enterprise" segment. Total: 15 divisions (3 segments + 12 divisional children).
  - **Strategic Plan**: Updated `strategic_plan` JSON with "Grow, Simplify and Transform" strategy name, 3 pillars (Grow/Simplify/Transform), $425M savings target for 2024-2025, 10 CEO Priorities from the document.
  - **Company OKRs**: Added 10 Key Initiatives (KI 1–KI 10) as company-level OKRs in the `okrs` table (no `business_unit_id`), each with 3 key results in the `key_results` table (30 total). Covers: Advanced Analytics, Digital Transformation, Insurance Market Intelligence, Product Innovation, Risk Management, ESG Integration, Partnerships, Training, Claims Optimization, Global Reach.
  - **Acquisitions & Divestitures**: Populated `grounded_facts` JSON with 6 acquisitions (Newfront, FlowStone Partners, Cushon, Invoice Cover, Atomos stake, GCC) and 1 divestiture (TRANZACT $632M).
  - **Executive Details**: Added CTO (Srini Surapaneni), Global Head of Technology (Eric Latalladi), CDO/Chief Data Strategy (Kate Harb), Global Digital Platforms Leader (Dermot Sargent), and noted former CISO (Zach Kristi — departed) in `grounded_facts.additionalExecutives`.
  - **Segment KPIs/OKRs/Risks**: Added 8 KPIs, 2 OKRs, and 4 risks for the new HWC and R&B parent segments.
  - **No code changes** — all updates were database-only (SQL inserts/updates).
  - **Validated**: 174/174 tests pass, typecheck clean, app running correctly.

- **Mandatory Tenant Scoping — Round Two (May 2 2026, task #125)**:
  - **Problem**: Task #123 made the configId mandatory at the type level for the six most leak-prone writes by exposing them on `storage.scoped(cfgId)`. The remaining tenant-scoped writes (`createPolicy`, `createBusinessUnit`, `createKpi`, `updateKpi`, `createOkr`, `createKeyResult`, `upsertProjectMetric`, `createAuditTrail`, `createChatMessage`, `createConversation`, `addMessage`, `saveExecutiveInsight`, `createDashboardLayout`, `updateDashboardLayout`) still defaulted to `getActiveConfigId()` if a request handler forgot to thread the configId — the next leak surface.
  - **Solution**: Extended `TenantScopedStorage` and `storage.scoped(cfgId)` (`server/storage.ts`) with all 14 remaining writes. Underlying `IStorage` methods that previously had no `configId?` param (`createPolicy`, `createBusinessUnit`, `createOkr`, `createKeyResult`, `upsertProjectMetric`, `createAuditTrail`, `addMessage`, `saveExecutiveInsight`) now accept an optional trailing `configId?` and use the same `configId ?? input.configId ?? await getActiveConfigId()` resolution pattern as the Task #123 cohort, so background jobs (un-scoped variants in `executiveInsights.ts`, `reactiveMetricWatcher.ts`) keep working unchanged. `addMessage` is special — `messages` has no per-row configId, so the scoped variant verifies the parent conversation belongs to the tenant before inserting (extra SELECT, only on the scoped path; legacy hot-path callers skip it).
  - **Routes migration**: All 13 call sites in `server/routes.ts` migrated — `/api/chat/messages`, `/api/policies/parse`, `/api/policies`, the AI Chat conversation+user+assistant message persists, `/api/layouts` POST/PATCH, `/api/audit-trail`, `/api/okrs`, `/api/kpis` POST/PATCH, and the `/api/okrs-kpis/seed` admin endpoint. Loop bodies in `/api/okrs` and the seed endpoint use a hoisted `const tenant = storage.scoped(cfgId)`. Two routes (`/api/policies/parse`, `/api/policies`, `/api/audit-trail`, `/api/okrs`) gained an explicit `getRequestConfigId(req)` resolution since they previously relied on the silent `getActiveConfigId()` fallback.
  - **Guardrail**: `tests/scopedStorageGuardrail.test.ts` SENSITIVE_METHODS list extended from 6 to 20 names. The same scan-for-direct-`storage.<method>(`-call rule applies and existing exemption mechanism (`// scoped-exempt`) still works.
  - **Validated**: `npm run check` green; 171/171 tests pass. Verified the guardrail by injecting a fake direct `storage.createPolicy(...)` call — test failed with the new method name in the violation list before being restored.

- **Mandatory Tenant Scoping for Sensitive Writes (May 2 2026, task #123)**:
  - **Problem**: Task #121 wired the per-request tenant resolver through `IStorage` by adding an *optional* trailing `configId?` to ~70 methods. Optionality was pragmatic for that refactor (background jobs, cron, the white-label wizard all still need an un-scoped variant), but it left a footgun: a future request handler could omit the configId on `storage.createProject(...)` and silently fall back to the global active config — exactly the leak we were preventing.
  - **Solution**: Added a `TenantScopedStorage` interface and `storage.scoped(configId)` method (`server/storage.ts`) that returns a typed view binding configId once. The view exposes the six most leak-prone writes (`createProject`, `createIntervention`, `updateInterventionStatus`, `createDiscussion`, `createAlert`, `updateAlertStatus`) with the configId argument *removed* from their signatures — so the type system, not code review, forces request handlers to thread the tenant id. `scoped('')` / `scoped(undefined)` throw immediately so the binding can never be silently dropped at runtime either.
  - **Routes migration**: All 12 call sites in `server/routes.ts` (POST/PATCH `/api/interventions{,/approve,/dismiss}`, `/api/discussions`, `/api/alerts{,/:id/status}`, `/api/projects/ingest`, `/api/demo/seed-{command-center,projects,alerts}`, the PM-Chat agent cascade) now go through `storage.scoped(cfgId).foo(...)` (or a hoisted `const tenant = storage.scoped(cfgId)` for loop bodies). Background callers in `*Client.ts`, `agentSimulation.ts`, `reactiveMetricWatcher.ts`, `agentTools.ts` legitimately keep the un-scoped legacy variant — they have no request context.
  - **Guardrail**: New `tests/scopedStorageGuardrail.test.ts` scans `server/routes.ts` and fails if any of the six method names appear on the bare `storage` symbol (i.e. without `.scoped(...)` in front). Also asserts the scoped view exposes every method and that `.scoped()` rejects empty configIds. To intentionally exempt a line, append `// scoped-exempt`.
  - **Validated**: `npm run check` green; 171/171 tests pass (added 3 new ones). Verified the guardrail by injecting a fake direct call — test failed with the exact "use storage.scoped(...)" message before being restored.

## Recent Changes (Apr 2026)

- **Default Template for Saved Dashboards (Apr 30 2026, task #114)**:
  - **Problem**: Task #109 added a "Use as template" button per saved dashboard, and the agent already reads pinned layouts as soft style hints. Users still had to click "Use as template" on the right dashboard each time, and the agent had no hard structural anchor.
  - **Solution — schema/storage**: Added `is_default_template` boolean column on `dashboard_layouts` plus a partial unique index `dashboard_layouts_default_unique` on `(config_id, user_id) WHERE is_default_template = true` so the single-default invariant is also a DB-level guarantee against concurrent promotions (`shared/schema.ts` → `npm run db:push --force`). New `storage.getDefaultDashboardLayout(userId)`. `createDashboardLayout` and `updateDashboardLayout` enforce the invariant inside a `db.transaction`. The update path verifies the target row exists and is owned by the caller (with `FOR UPDATE` row lock) BEFORE demoting any existing default — so a PATCH to a stale id returns `undefined` (→ 404) without disturbing the user's current default. Two concurrent promotions race safely: the second commit fails on the partial-unique-index violation rather than leaving two defaults.
  - **Solution — routes**: `POST /api/agent/layout` falls back to the user's default template when no `templateId` is in the body (system prompt explains the fallback to the model). `POST /api/layouts` and `PATCH /api/layouts/:id` accept `isDefaultTemplate`. New `GET /api/layouts/default` returns `{ layout: {id,name,...} | null }` so the compose-mode UI can show the fallback hint without parsing the AI stream; declared before `/api/layouts/:id` so the literal segment doesn't get captured as an `:id`.
  - **Solution — UI**: `LayoutSurface` saved-mode header now has a "Set as default template" / "Clear default" toggle (Star icon, indigo when active) plus an indigo "Default" badge near the title. Compose-mode (no explicit `templateId`) queries `GET /api/layouts/default` and renders an indigo "Using your default template …" hint when the fallback is active. `ComposedDashboardPage` plumbs `isDefaultTemplate` from the layout fetch into the saved props.
  - **Validated**: `npm run check` green; 147/147 tests pass — added (1) a schema test (`insertDashboardLayoutSchema` accepts `isDefaultTemplate=true`), (2) a live persistence test that exercises the transactional demotion across three layouts, and (3) a regression guard that PATCHing a stale id (or a real id from the wrong user) with `isDefaultTemplate: true` returns `undefined` and leaves the existing default untouched.

- **Agent-Composed Dashboards — Compose / Pin / Save (Apr 30 2026, task #108)**:
  - **Problem**: The agent-first foundation could shape a single widget at a time. Users could not ask the agent to compose a multi-widget dashboard for a specific question, and there was nowhere to save / pin / revisit those compositions. The component registry was also limited to 6 block kinds.
  - **Solution — server**: Added `dashboard_layouts` table (`id, configId, userId, name, spec jsonb, pinned, timestamps`) in `shared/schema.ts` + `npm run db:push`. Added 5 IStorage methods (list/get/create/update/delete) scoped by `configId+userId`, pinned-first ordering. New `LayoutSpec` Zod (`server/agentTools.ts`, mirrored in `client/src/components/agent-first/componentSpec.ts`) — title + intent + 1..12 sections × { id, title, blocks, width: full|half }. New `POST /api/agent/layout` (streamObject, claude-sonnet-4-5) and CRUD `GET/POST/PATCH/DELETE /api/layouts[/:id]` behind `isAuthenticated` + `getRequestUserId`.
  - **Solution — registry**: Extended `componentSpec` (server + client) with 5 new kinds: `DataTable`, `Timeline`, `ComparisonGrid`, `FunnelChart`, `ProjectCard`. Block cap raised 8→12. `AgentSurface` renders all 5 and existing Bar/Line charts now use `var(--color-brand-primary,#6366F1)` so generative widgets follow the active tenant. `renderAgentBlock` exported for reuse (gallery + LayoutSurface).
  - **Solution — UI**: New `LayoutSurface` (`client/src/components/agent-first/LayoutSurface.tsx`) handles two modes: **compose** (streams a LayoutSpec via `useObject` from `?prompt=&mode=`, then offers Save) and **saved** (loads a record, supports rename / pin / move-up-down / remove-section / delete via PATCH/DELETE). New page `client/src/pages/ComposedDashboardPage.tsx` mounted at `/dashboard/composed/:layoutId` (`new` triggers compose). New "Compose dashboard" CTA in `AgentCommandCenterRedesigned.tsx` opens a Dialog with prompt + mode-aware suggestions and navigates. New "My Dashboards" sidebar section in `AgentSidebar.tsx` lists pinned layouts (queries `/api/layouts`, brand-color section, +N more hint) with empty-state CTA back to Command Center.
  - **Gallery + tests**: Extended `AdminWidgetGalleryPage.tsx` with sample renders of the 5 new components and a static composed-layout fixture (uses exported `renderAgentBlock`). New `tests/dashboardLayouts.test.ts` (9 tests) locks in: every registry kind parses, unknown kinds rejected, 1..12 block cap, multi-section LayoutSpec round-trip, section/id/blocks validation, width default, `insertDashboardLayoutSchema` accepts valid row & rejects each missing required field.
  - **Validated**: `npm run check` green; 131/132 tests pass — the single remaining failure is the pre-existing `dashboardCanvasSmoke.test.ts` (missing `jsdom`, untouched by this task). White-label brand color and tenant currency honored on every new component.

- **Agent-First Roll-out to FinOps / Planning / OCM (Apr 30 2026, task #89)**:
  - **Problem**: Foundation primitives (task #87) were only proven on the Agent Command Center. The three operational dashboards (`/dashboard/finops`, `/dashboard/planning`, `/dashboard/ocm`) still ran the legacy hand-rolled chrome — agents were a side-panel, not the canvas.
  - **Solution**: Wrapped each page's working content in `<DashboardShell>` (title + Live/mode/agent badges in `titleSlot`, ViewModeToggle in `actions`, generative `<GenerativeWidget>` hero, `<PendingInterventionsSidecar>` in `sidecar`). Added one tuned `<AgentCommentary>` per dashboard tied to the most agent-relevant headline, and converted the headline content cards (cost categories / savings / roadmap / deadlines / ADKAR / stakeholders / training) to `<AgentWidgetCard>`. ActionItemsPanel, AIRecommendations, segment grids, CrossAgentActivityFeed, CrossAgentCollaboration, DrillDownDrawer, expandable sub-cards, useFinOpsData/usePlanningData/useOCMData, useAgentData, useSimulation, page context, and tenant scoping (`configId`) are all preserved untouched.
  - **Shared composition (not a new primitive)**: `client/src/components/PendingInterventionsSidecar.tsx` polls `/api/interventions?status=pending&agent=<Name>` every 20s and renders the rows as `<ToolCallIntervention>` cards with approve/dismiss wired to `/api/interventions/approve` and `/api/interventions/dismiss`. Reused by all three dashboards; no schema or endpoint changes.
  - **GenerativeWidget contract fix**: The hero widget endpoint expects lowercase `mode` (`'vro' | 'pmo'`); the dashboards pass `dataMode.toLowerCase()` to match the proven Command Center pattern. `cs()` (active currency symbol) and `formatMoney` flow through unchanged.
  - **Validated**: `npm run check` green; 122/122 tests pass; FinOps page render confirmed with full agent-first chrome (title row, mode toggle, generative hero, sidecar, metric grid, AgentCommentary, AgentWidgetCard sections); `/api/interventions` calls firing as expected; no runtime errors in server log.

- **Agent-First Dashboard Foundation + Command Center Redesign (Apr 30 2026, task #87)**:
  - **Problem**: Dashboards treated agents as a side-panel — agents commented on a static page rather than shaping it. The Vercel AI SDK was used only as a fancier `fetch` (`streamText` over a custom transport); `tool()`, multi-step loops, `streamObject`, and `useObject` were all unused.
  - **Solution — primitives**: New `client/src/components/agent-first/` package: `<DashboardShell>` (slot-based canvas with hero/main/sidecar), `<AgentCommentary>` (inline reasoning + sources + confidence chip + streaming indicator), `<AgentWidgetCard>` (canonical widget anatomy w/ optional generative badge), `<GenerativeWidget>` (`useObject` against `/api/agent/widget`), `<ToolCallIntervention>` (renders an agent tool call with approve/dismiss wired to `/api/interventions/*`).
  - **Solution — server**: `server/agentTools.ts` defines 5 tenant-scoped, currency-aware tools (`fetchPortfolioSnapshot`, `fetchProjectDeepDive` with `configId` cross-tenant guard, `listOpenInterventions`, `proposeIntervention`, `recommendInterventionDecision` — replaced the original `executeIntervention` mutator after security review to keep tool calls side-effect-free). `/api/ai/chat` passes `tools: agentTools` + `stopWhen: stepCountIs(5)` and pipes the full UIMessage stream protocol back. New endpoints `/api/agent/widget`, `/api/agent/insight`, and `/api/agent/ui` use `streamObject` against shared Zod schemas (`widgetSpecSchema`, `insightSpecSchema`, `componentSpecSchema`).
  - **Solution — streamUI-style surface**: Rather than RSC `streamUI` (Vite/Express has no RSC runtime), the app uses a typed component-registry pattern: `componentSpecSchema` (server) + `componentSpec.ts` (client mirror) define a discriminated union of allow-listed blocks (`KpiTile`, `BarChart`, `LineChart`, `AlertList`, `CommentaryBlock`, `RecommendationList`); `<AgentSurface>` validates streamed deltas with `useObject` and renders blocks from the client registry — same UX as `streamUI` (incremental block arrival) with a deterministic security model.
  - **Solution — chat**: `AICoPilot` chat dialog migrated to `useChat` + `DefaultChatTransport` against `/api/ai/chat` (full UIMessage protocol). New `<MessageParts>` renderer covers every part type the SDK can emit — text (markdown), `reasoning` (collapsible), `tool-*` (collapsible input/result with state badge), `source-url` / `source-document` (citation chip), `data-*` (structured block), `step-start` (separator), `file` (download chip) — so the user now sees not just the answer but the agent's reasoning trace, the tools it called, and the results it got back.
  - **Solution — Command Center**: `AgentCommandCenterRedesigned` is now the only Command Center surface mounted from the dashboard (the legacy `<AgentCommandCenter>` import was removed). It proves all six patterns in VRO and PMO modes — `useObject` streaming hero, restyled chart with inline commentary, KPI tiles, single-chart `<GenerativeWidget>`, multi-block `<AgentSurface>`, and live tool-call interventions in the sidecar.
  - **Tokens**: `client/src/lib/designTokens.ts` extended (not replaced) with `agentColors`, `commentaryColors`, `widgetTokens`, `interventionTokens`, `motionTokens`, plus an `agentFirstTokens` aggregate. Cubic-bezier eases typed as fixed-length tuples so framer-motion accepts them.
  - **Docs**: `docs/agent-first-design-brief.md` captures SDK audit, token map, primitive anatomy, state-coverage rules, motion guidance, and Lightdash/Linear/Vercel/Stripe references.
  - **Security**: `/api/agent/widget`, `/api/agent/insight`, and `/api/agent/ui` are all `isAuthenticated`-gated; their portfolio data is tenant-scoped via `buildPortfolioContextString` → `storage.getProjects()` → `getActiveConfigId()`. `storage.updateInterventionStatus` now refuses cross-tenant rows (the WHERE clause includes `configId`), so the human approve/dismiss path used by the redesigned sidecar can no longer be tricked across tenants. The model is never given a tool that mutates intervention status — only `recommendInterventionDecision` (read-only advisory).
  - **Validated**: `npm run check` green; 122/122 tests pass; `/dashboard` Command Center tab renders the redesigned cockpit with a real `Contract Renewal Risk` intervention, streaming hero, multi-block AgentSurface, and brand/currency preserved.

- **Document Grounding System (Apr 20 2026)**:
  - **Problem**: White-label wizard's `applyWhiteLabel` only populated KPIs/risks/capabilities from Perplexity research; left policies, podcasts, capabilities, challenges, climate_metrics, enterprise_risks, and external-influence dependencies empty. Perplexity also returned wrong CEO for RIMAC (Mario Potestá → actually Fernando Ríos Sarmiento).
  - **Solution**: Added `server/documentGrounding.ts` that extracts authoritative structured facts from uploaded annual report PDFs via Claude (executives, financial KPIs, climate metrics, policies, capabilities, challenges, external influences, enterprise risks, executive quotes).
  - **Storage**: New `grounded_facts` JSON column on `white_label_configs` keeps PDF-extracted truth separate from Perplexity guesses.
  - **Override Logic**: `overrideConfigWithGroundedFacts()` runs at apply Phase 0 — PDF data wins over Perplexity for CEO/CFO/CRO/employees/revenue/ticker/headquarters etc., patching both `white_label_configs` and `aiResearchData` blob downstream.
  - **Insertion**: `applyGroundedFactsToDashboard()` runs at apply Phase Final — populates the 7 previously-empty tables with idempotent inserts (marked with `documentId='grounded-N'`, `externalSystem='grounded'`, `source='grounded'`, etc. for clean re-runs).
  - **Endpoints**: `GET/POST /api/white-label/(extract-)grounded(-facts)/:id`. Auto-runs on PDF upload via `/api/white-label/upload-documents`.
  - **Validated for RIMAC**: 6 policies, 6 capabilities, 2 climate metrics, 3 podcasts, 7 external influences inserted; CEO corrected to Fernando Ríos Sarmiento.

## Recent Changes (Mar 2026)

- **Company-Agnostic Simulation Engine (Mar 19 2026)**:
  - **Dynamic Project Names**: `agentSimulation.ts` replaced hardcoded 8-project array with `getProjectNames()` that queries active config's actual projects (60s TTL cache keyed by configId).
  - **Generic Templates**: `SELF_APPROVED_ACTIONS` and `PENDING_ALERTS` arrays rewritten to use company-agnostic insurance terminology (no "Motor", "Non-Motor", "Solvency II", "Po Valley", "Unibox").
  - **Config-Scoped agent_patterns**: Added `config_id` column to `agent_patterns` table; `getAgentPatterns()` and `createOrUpdateAgentPattern()` now filter/insert by active configId.
  - **Schema Cleanup**: Removed all company-specific references from `shared/schema.ts` — default `companyName` changed to "Company"; comments made generic.
  - **DB Data Purge**: Cleaned 1,294 agent_memory entries, 283 interventions, 4 agent_patterns, and 4 alerts containing hardcoded company-specific content.
  - **15/15 API endpoints verified clean** — zero contamination terms across all tested endpoints.

- **Research Prompt Quality Overhaul (Mar 16 2026)**:
  - **Direct Prompts**: All Perplexity questions simplified — one topic, one sentence, no over-qualification. Risk question (Q7) reduced from 6 paragraphs to 1 focused sentence.
  - **Division/Segment Hierarchy**: Schema has `level` ("division"/"segment") and `parentId` columns. Dashboard renders hierarchy when segments exist, flat grid otherwise. Default config: 5 divisions + 5 segments. Pacífico: 3 business segments.
  - **Deterministic VRO Metrics**: Removed all `Math.random()` from VRO/PMO metric generation. Portfolio ROI computed from project status mix (completed×22 + active×12 + delayed×5). Cost Avoidance = budget × 10% × benefitRealization%. All metrics reproducible.
  - **Governance/OKR Prompt (Q10)**: Three focused questions — (1) governance data for dashboard widgets, (2) 4-6 company-level OKRs connected to projects, (3) business metrics with industry norms.
  - **Multi-Model Extraction**: `grok-3-mini` for JSON formatting, `claude-sonnet-4-5` for rich alerts, `claude-haiku-4-5` as Grok fallback (90s timeout).
  - **Multi-Tenant Safety**: Single `purgeConfigData(tx, configId)` function handles ALL data cleanup — used by both `applyWhiteLabel` (re-apply) and `deleteWhiteLabelConfig` (permanent delete). Covers all 33 config-scoped tables plus global tables: VRO metrics (via `dash-${configId}-*` key pattern), notifications (via `sourceId`), agent task queue (via project/portfolio ID subqueries, run BEFORE project deletion), agent activity log + agent memory (via JSON metadata matching). No duplicate delete lists. Read isolation: `getNotifications` filters by active config's `sourceId`, `getAgentActivityLog` filters by config in JSON details, `seedFromSnapshot` scoped to "default" config only. Demo reset endpoints (`/api/demo/reset`, `/api/demo/reset-divisions`) scoped to active config.
  - **Cross-Contamination Fix**: All config-aware list queries now include `configId` filter — `getInterventions`, `getRisks`, `getAllProjectMetrics`, `getAllDependencies`, `getProjectsByBusinessUnit`, `upsertProjectMetric` lookup. All intervention/metric write paths (`agentSimulation.ts`, `reactiveMetricWatcher.ts`, `routes.ts`) now explicitly set `configId` on inserts. Orphaned "default" config records purged (63 risks, 395 interventions, 8 research jobs).
  - **Restructured KPI/OKR Extraction Pipeline**: Instead of one over-qualified Q3 call for all divisions, the system now uses a layered approach:
    - **Per-segment extraction**: One focused call per segment/division, running in parallel — "What are the KPIs for [segment]? What is the OKR? What is the risk?" Each call gets the full Perplexity research context for that specific segment.
    - **Org-level OKRs**: Separated from governance into standalone Q10b call — "What are this company's top 4-6 strategic objectives?" with C-suite owners and measurable key results.
    - **Governance**: Standalone Q10a call — board structure, committees, compliance frameworks.
    - **Business metrics**: Standalone Q10c call — industry-standard metrics with current/target values.
    - Q10a/Q10b/Q10c all run in parallel. Fallback KPIs (3 per division, "needs-review") and fallback OKRs still generated if extraction fails. Audit checks: zero KPI/OKR counts (critical), fallback-sourced KPIs (warning), TBD key results (warning), correct field mapping (`value2024`/`target2025` not `currentValue`/`targetValue`).
  - **70/30 Rule**: Project generation enforces 70% business / 30% technology split.
  - **Dev Endpoints**: `POST /api/internal/rerun-research` and `POST /api/internal/reapply` — both require `NODE_ENV=development`.
  - **4-Layer Duplicate Prevention**: (1) Frontend disables "Start Research" until registry selection; (2) API `POST /research-jobs` returns 409 with amber banner if config exists; (3) `enqueueResearchJob` checks for existing configs + in-flight jobs; (4) Job processor re-checks before spending API credits. All layers return user-facing messages, never silent failures.
  - **Quota-Aware Research Retry**: When Perplexity API returns 401/insufficient_quota, `callPerplexity()` throws `QuotaExhaustedError` (re-thrown through catch block). Job processor catches it, transitions job to `quota-wait` status with `quotaRetryAt` timestamp. A quota monitor polls `checkQuotaAvailability()` every 60s. When quota resets, all waiting jobs auto-resume (status→pending, attempt reset to 0, stale configs deleted). Frontend shows amber countdown panel with live timer, check count (N/60), and auto-resume messaging. Max 60 checks before permanent failure. Schema columns: `quotaRetryAt` (timestamp), `quotaCheckCount` (integer). Endpoint: `GET /api/white-label/research-queue` lists all jobs.
  - **Data Quality Audit**: `runDataQualityAudit(configId)` runs automatically after `applyWhiteLabel`. Scans all divisions, projects, financials, KPIs, leadership, and strategic plan for TBD/N/A/0/$0/placeholder values. Generates a score (0-100%) and creates a notification with issue count. Review panel appears in Step 5 with inline "Fix" buttons. Resolve endpoint (`POST /audit/:id/resolve`) updates the correct DB column with config-scoping (`WHERE id = entityId AND config_id = configId`) to prevent cross-config edits. Garbage detection covers: "tbd", "n/a", "unknown", "not found", "placeholder", "not disclosed", zero-value amounts, and regex patterns like "not (found|available|disclosed)".
  - **Self-Healing Data Quality Agent** (`server/dataQualityAgent.ts`): Autonomous agent that runs automatically after every `applyWhiteLabel`. Uses configurable healing rules to detect and fix data gaps across all tables:
    - **Compute rules**: Fixes locally derivable fields (division profits from company revenue, task assignees from role, team skills, portfolio fiscal year, feature completed points, story assigned team, etc.) — no API calls needed.
    - **Research rules**: For fields needing external data (founding year, division head names, ESG ratings), calls Perplexity with targeted prompts and parses responses.
    - **Retry logic**: Up to N attempts per run (default 3). Stops early if no progress. Handles `QuotaExhaustedError` gracefully — skips research rules and retries on next pass.
    - **Logging**: Every action logged to `agent_activity_log` and `agent_task_queue` with full audit trail. Creates success/warning notifications.
    - **API endpoints**: `POST /api/white-label/audit/:id/auto-heal` (trigger manual run), `GET /api/white-label/audit/:id/agent-history` (view past runs).
    - **Adding new rules**: Add a `HealingRule` to `HEALING_RULES` array with `table`, `field`, `canCompute` (true=local, false=Perplexity), and either `computeFn` or `researchPrompt`+`parseResearch`.

- **White-Label Client Onboarding Wizard**: 6-step wizard at `/white-label` for re-skinning the entire dashboard for a new corporate client:
  - **Step 0 (NEW)**: Company search/selector — search existing skinned dashboards by name/industry/ticker; click to activate and jump straight to the dashboard; or click "New Client" to create one from scratch
  - Step 1: Enter company name + upload corporate-approved logo
  - Step 2: Upload additional documents (annual reports, 10-K, sustainability reports)
  - Step 3: AI researches the company using Claude (divisions, strategic plan, financials, ESG, brand colors) and generates 21+ projects with dependencies
  - Step 4: Review all findings, answer AI clarifying questions, approve changes
  - Step 5: Atomic transaction replaces all data (divisions, projects, features, stories, dependencies, risks, climate metrics)
  - **SEC EDGAR Integration**: Before AI research, the system queries SEC EDGAR APIs for real financial data:
    - Full-text search API to find 10-K/20-F filings by company name
    - XBRL Company Facts API for structured financial data (revenue, net income, assets, equity, debt, EPS, employees)
    - Filing document retrieval for extracting leadership quotes and risk factors from actual 10-K text
    - UI shows "SEC EDGAR Verified" badge, links to SEC.gov filings, and tags EDGAR-sourced KPIs
    - Key File: `server/edgarClient.ts`
  - **Global IR Data Sources**: IR lookup runs for ALL companies (not just European). Key File: `server/europeanDataClient.ts`
    - Scrapes investor relations pages using country-prioritized URL inference with 40+ country TLD map
    - Company name cleaning: strips legal suffixes (S.p.A., S.A., AG, SE, N.V., GmbH), business-type words (Assicurazioni, Insurance, Seguros, Versicherung), articles (El, La, The, Le, Der), and complex descriptors ("Compañía de Seguros y Reaseguros"). Unicode accents normalized via NFD decomposition
    - FMP website URL passed as `knownWebsiteUrl` — tried first before slug inference
    - Locates and downloads annual report PDFs from IR pages, extracts text via `pdf-parse` for AI analysis
    - For insurance companies (detected via "insurance", "assicura", "seguros"), also searches for Solvency II SFCR report PDFs
    - Extracts financial highlights and leadership information from IR page HTML
    - Supports multilingual patterns (Italian, French, German, Spanish, Portuguese financial terms)
    - Research chain is: EDGAR → FMP → IR Sources (all companies) → Website Scrape → Perplexity (4 parallel calls) → AI extraction
  - **Annual Report PDF Financial Fallback**: After AI extracts division data, if any divisions have zero/missing/TBD revenue, the system automatically tries to find and download the company's annual report PDF to extract segment-level financials:
    - First checks if the European IR step already downloaded the PDF text
    - Then uses Perplexity to search for the direct PDF download URL
    - Then scrapes IR pages directly for PDF links
    - Downloads the PDF, parses it with `pdf-parse`, and feeds the text to Claude to extract per-segment revenue, prior-year revenue, and YoY change
    - Patches only divisions that are missing data; leaves existing data intact
    - All PDF URLs are validated against SSRF (blocks localhost, private IPs, internal hostnames)
    - Score-based segment matching (`scoreDivisionMatch()`) handles naming differences: exact=100, stripped parentheses=95, prefix=80, token overlap=0-70; divisions needing revenue get +15 bonus. Unusable revenue values ("N/A", "not disclosed", "0", etc.) filtered before patching
    - `researchMethod.europeanDataAvailable` field tracks whether European sources contributed data
  - **FMP Integration (Optional)**: Financial Modeling Prep provides ESG risk scores, company profile, and executive intelligence. Runs in parallel with EDGAR — needs `FMP_API_KEY` env var (free tier: 250 req/day). Key File: `server/fmpClient.ts`
    - ESG Risk Rating: composite score + Environmental, Social, Governance sub-scores
    - Company Profile: verified CEO, sector, industry, market cap, headquarters
    - Key Executives: up to 15 C-suite members with titles and compensation
    - UI shows dedicated "FMP — Market Intelligence" section in Data Sources tab with ESG score dashboard and executive list
  - **D&B (Dun & Bradstreet) Integration (Optional)**: D&B Direct+ API provides company profile, financial data, and risk assessment. Needs `DNB_API_KEY` + `DNB_API_SECRET` env vars. Key File: `server/dnbClient.ts`
    - Company Profile: verified name, DUNS number, headquarters, employees, revenue, industry, SIC/NAICS codes
    - Financial Data: revenue, net income, total assets, net worth, sales growth
    - Risk Assessment: PAYDEX score, failure score, delinquency score, viability rating, overall risk
  - **Website Scraping (Always)**: Company website is always scraped regardless of EDGAR/D&B availability. Research chain: EDGAR → D&B → FMP → European IR → Website → Perplexity → AI inference.
  - **Dual Perplexity Research**: Two parallel Perplexity calls — (1) general company overview and (2) detailed annual report financial data (segment P&L, capex, IT spend, transformation initiatives, workforce data, forward targets). Non-US companies benefit most since EDGAR is unavailable.
  - **Annual Report Project Extraction (Q9)**: A dedicated Grok call extracts real transformation projects from collected annual report data — project names, budgets, divisions, features are sourced from actual company initiatives rather than generic templates. Falls back to industry-specific templates if no report data found.
  - **Industry Template Fuzzy Matching**: Industry templates (Insurance, Banking, etc.) now match flexibly — "Insurance - Diversified" correctly maps to Insurance templates instead of falling back to default.
  - **Dynamic Data Generation**: AI prompt generates full dashboard data including SAFe hierarchy (portfolios, value streams, ARTs, teams), project financials (capex, opex, NPV, IRR, payback), resources, milestones, and interventions across 7 agent types
  - **4 Parallel Perplexity Calls**: (1) general overview, (2) financial/annual report, (3) transformation projects, (4) governance/OCM/compliance data (18-month freshness constraint). All run in parallel.
  - **Multi-Model Extraction Pipeline (Grok → Haiku → Sonnet)**: Q1-Q14 extraction uses Grok (xAI grok-3-mini) as primary JSON formatter with Haiku fallback. After extraction:
    - Phase 3 (Targeted Perplexity Enrichment): Makes focused Perplexity calls for specific gaps (division revenues, heads, CFO) using the actual division names discovered in Phase 2
    - Phase 4 (Sonnet Validation): If significant gaps remain, Claude Sonnet re-reads all research data to extract anything Grok missed
    - Data Quality Score: Measures completeness (fields populated / total fields) before applying
  - **Data Quality Cleanup**: `isRealName()` filter removes "Unknown Executive", "Not Specified", "Not Available" placeholders. Division heads fall back to CEO name with "(Group)" suffix. Division colors assigned from a 10-color palette. All values cleaned via `cleanValue()`.
  - **Industry-Specific KPIs**: Prompt includes KPI rules per industry (Insurance, Banking, Telecom, Retail, SaaS, Healthcare, Manufacturing, Energy, Pharma, Automotive)
  - **Full applyWhiteLabel Data Population**: On apply, the system writes: company overview, divisions with KPIs/OKRs/risks, projects with features/stories, SAFe hierarchy (portfolios/value streams/ARTs/teams), project financials/resources/milestones, interventions, strategic themes (from plan pillars), leadership insights (as alerts), carbon targets, industry benchmarks, project metrics (SPI/CPI/adoption baselines), company-level OKRs + key results, governance alerts + snapshot, OCM adoption metrics + snapshot, and agent memory entries for governance/OCM/OKR/finops agents.
  - **Auto-Reapply on Data Updates**: When a config that was already applied receives updated research data (via document upload or config patch), the system automatically re-applies the config so division/project tables stay in sync. This prevents stale data after research runs on an already-active config. Endpoints with auto-reapply: `POST /api/white-label/upload-documents` and `PATCH /api/white-label/config/:id`.
  - **Full Data Segmentation (Multi-Tenant)**: Each white-label config gets its own isolated dataset — no cross-contamination across client demos:
    - `configId` column added to 30 data tables (divisions, projects, features, stories, tasks, alerts, OKRs, KPIs, epics, teams, ARTs, portfolios, value streams, sprints, capabilities, program increments, risks, milestones, resources, dependencies, project financials, project metrics, climate metrics, enterprise risks, enterprise risk categories, benchmarks, company overview, division KPIs/OKRs/risks, strategic themes, key results)
    - `getActiveConfigId()` helper in `server/storage.ts` with 5s cache — looks up most recently applied config's ID (falls back to `'default'`)
    - All SELECT queries filter by active configId — storage.ts, portfolioData.ts, agentSimulation.ts all scoped
    - `applyWhiteLabel()` uses configId-scoped DELETEs then INSERTs (not delete-all) — seed data under `configId='default'` is preserved
    - All entity IDs are prefixed with configId to prevent cross-tenant PK collisions (e.g., `${configId}-div-1`)
    - Switch endpoint (`/api/white-label/switch/:id`): instant for already-applied configs (just updates `appliedAt`); `switch/default` clears `appliedAt` to revert to default seed data
    - Cache invalidation on config switch via `invalidateConfigCache()`
    - Key Files: `server/storage.ts` (getActiveConfigId, all scoped queries), `server/whiteLabelWizard.ts` (scoped applyWhiteLabel), `server/portfolioData.ts` (scoped portfolio aggregation)
  - **Dynamic Logo**: `CompanyLogo` component uses `useCompanyConfig()` context for company logo, falls back to default SVG
  - **Dynamic Currency**: All monetary formatting is now dynamic — reads from active white-label config's `currency` and `locale` fields
  - **Full White-Label Skinning**: `CompanyConfigProvider` context (`client/src/lib/company-config-context.tsx`) wraps the entire app, providing `useCompanyConfig()` hook. All dashboard pages, segment pages, risk center, sustainability, value proposition, industry benchmarks, scenario charts, KPI panels, and agent components dynamically read company name, brand colors, strategic plan period, and data from context — zero hardcoded company-specific references in visible UI when a white-label config is active.
    - New schema fields: `heroImageUrl`, `faviconUrl`, `tagline`, `competitors`, `regulatoryBody` on `white_label_configs` table
    - Dynamic page title and favicon injection via `CompanyConfigProvider` effects
    - Widget storage keys scoped per company slug (`window.__companySlug`)
    - Dynamic footer copyright with company name and current year
    - `/api/white-label/favicon` endpoint redirects to active config's favicon URL
  - **Database**: `white_label_configs` table stores research data, brand colors, logo URLs, currency, locale, hero image, favicon, tagline, competitors, regulatory body, and application status
  - **Routes**: `/api/white-label/research`, `/api/white-label/upload-documents`, `/api/white-label/apply/:id`, `/api/white-label/switch/:id`, `/api/white-label/config/:id`, `/api/white-label/active`, `/api/white-label/favicon`, `/api/white-label/configs`

## Recent Changes (Apr 2026)

- **Ask the PM — full-screen Vercel AI Chatbot redesign**: The floating popover was replaced with a full-screen accessible dialog (`client/src/components/FullScreenChat.tsx`). Left sidebar lists past conversations (mobile drawer + desktop collapsible), centered max-w-3xl message column with autosizing composer (Enter sends / Shift+Enter newline / Stop button while streaming), hero greeting with 4 suggestion cards in the empty state. Switching threads, starting a new chat, and deleting a conversation all call `stop()` first to avoid stale-stream persistence. `useAIChat.reset()` now takes `{rememberCleared}` so sidebar navigation no longer poisons the "implicit history load" used by other AIChat consumers (AgentCommandCenter). New endpoints: `GET /api/ai/chat/conversations`, `PATCH /api/ai/chat/conversations/:id`, `DELETE /api/ai/chat/conversations/:id` — all ownership-checked; `storage.deleteConversation` cascades child messages first because there is no FK ON DELETE CASCADE.
- **Ask the PM — entire-dataset context**: `buildAIChatSystemPrompt()` now also includes OKRs (with key results), KPIs and active interventions on top of projects/themes/streams/epics/ARTs/divisions, so the model can answer dataset-wide questions ("OKR progress this quarter", "which KPIs are off-target", "active interventions").

## Recent Changes (Feb 2026)

- **AI Output Database Persistence**: All AI-generated outputs now saved to PostgreSQL:
  - **Chat Messages**: PM Chat conversations persisted to `chat_messages` table with session tracking. Frontend loads previous chat history on open. Endpoint: `/api/chat/messages`, `/api/chat/sessions`
  - **Executive Insights**: AI-generated executive reports saved to `executive_insights` table. On load, checks DB for recent insight before calling AI. History available at `/api/insights/executive/history`
  - **Impact Analyses**: What-if analysis results saved to `impact_analyses` table automatically. Retrievable via `/api/impact-analyses`
- **Static Data Elimination Complete**: All 6 legacy static data files (buPrograms.ts, safe6Data.ts, unifiedMetrics.ts, data.ts, lgData.ts, safeProjectData.ts) removed from component imports. Zero non-type imports remain. All dashboard data now sourced exclusively from PostgreSQL via API hooks.
- **Data Hub Refactoring**: `dataHub.ts` converted from static-import to data-store pattern (`setDataHubStore()`). Agent data hooks populate the store from `/api/portfolio-data` API endpoint.
- **Portfolio Data API**: Single `/api/portfolio-data` endpoint aggregates 21 PMO projects, 21 VRO programs, 8 risk issues, 5 BU portfolios, and full SAFe entity hierarchy from database.
- **VROMetricCard API Migration**: OKR traceability chains now built from `/api/okrs` endpoint data instead of static `OKRS` constant.
- **9M25 Financial Data**: Integrated real figures from default company 9M25 Results: €1,086m Group net result, €12,645m total premiums, Motor CoR 94.2%, Non-Motor CoR 92.9%, Health CoR 87.7%, 220% Group Solvency II, 265% Insurance Group Solvency II, €74,728m investments, €9,402m equity
- **Strategic Plan Integration**: 4 pillars (Stronger Industrial Profitability, Faster Integrated Offering, Stronger Distribution, Better Tech & People) with targets: €3.8bn cumulative profit, €10.6bn Non-Life premiums by 2027, 92% combined ratio, €2.2bn cumulative dividends
- **OpenProject MCP Integration**: New `server/openProjectClient.ts` API client with full CRUD, SAFe entity mapping, and bidirectional sync. Routes at `/api/integrations/openproject/*`

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight client-side routing)
- **State Management**: TanStack React Query for server state
- **Styling**: Tailwind CSS v4 with CSS variables for theming
- **UI Components**: shadcn/ui component library (New York style) built on Radix UI primitives
- **Animations**: Framer Motion for smooth transitions
- **Charts**: Recharts for data visualization
- **Build Tool**: Vite with custom plugins for Replit integration

The frontend follows a component-based architecture with pages in `client/src/pages/` and reusable components in `client/src/components/`. The UI components from shadcn are in `client/src/components/ui/`.

### Backend Architecture
- **Runtime**: Node.js with Express
- **Language**: TypeScript (ESM modules)
- **Development**: tsx for TypeScript execution
- **Build**: esbuild for production bundling

The server uses a simple Express setup with:
- Route registration in `server/routes.ts`
- Static file serving for production in `server/static.ts`
- Vite dev server integration in `server/vite.ts`
- Storage abstraction layer in `server/storage.ts`

### Data Storage
- **ORM**: Drizzle ORM configured for PostgreSQL
- **Schema**: Defined in `shared/schema.ts` using Drizzle's schema definition
- **Validation**: Zod schemas generated from Drizzle schemas via drizzle-zod
- **Current Implementation**: In-memory storage (`MemStorage` class) as default, with PostgreSQL support ready when `DATABASE_URL` is configured

The storage layer uses an interface pattern (`IStorage`) allowing easy swapping between memory and database implementations.

### Project Structure
```
├── client/           # Frontend React application
│   ├── src/
│   │   ├── components/   # React components
│   │   ├── hooks/        # Custom React hooks
│   │   ├── lib/          # Utilities and data
│   │   └── pages/        # Route pages
├── server/           # Express backend
├── shared/           # Shared types and schemas
└── migrations/       # Drizzle database migrations
```

### Key Design Patterns
1. **Monorepo Structure**: Client, server, and shared code in one repository with path aliases (`@/`, `@shared/`)
2. **Storage Interface Pattern**: Abstract storage operations behind an interface for flexibility
3. **Component Composition**: shadcn/ui components using Radix primitives with Tailwind styling
4. **Database-First AI Insights**: All AI-powered analysis (executiveInsights, askPM, impactAnalysis) reads from PostgreSQL database via storage interface - NO static file imports
5. **Registry-Based Drill-Down Navigation**: All clickable entities resolve through `drilldownRegistry.ts` for consistent content

### AI Insights Architecture (Updated Jan 2026)
AI-powered features now read exclusively from the database:
- **server/executiveInsights.ts**: Fetches strategicThemes, valueStreams, epics, arts, divisions, projects from DB and sends to Claude for executive-level analysis
- **server/askPM.ts**: Builds SAFe context from DB for the AI PM assistant chatbot
- **server/impactAnalysis.ts**: Performs what-if analysis using project/epic/feature data from DB
- **IMPORTANT**: Do NOT import from client/src/lib/safe6Data.ts or lgData.ts in server files - these are legacy static files

### Drill-Down Navigation System
The dashboard implements comprehensive 1-3 level drill-down navigation:

- **Registry Pattern**: `client/src/lib/drilldownRegistry.ts` maps 25+ entity types to structured dossiers
- **Content Resolution**: `getDrilldownContent()` returns registry data or null (no fabricated content)
- **Rendering Strategy**: 
  - `isFullDossier: true` → RegistryContentRenderer (action playbooks, metrics, teams, dependencies)
  - SAFe entities (theme, value-stream, feature, story, task) → Legacy renderer with contextual data
  - Unknown entities → Explicit "Content Not Available" guardrail state
- **Supported Entity Types**: action, metric, team, dependency, agent, data-source, agent-log, resource, scope, approval, contingency, risk, alert, report, system, benefit, bottleneck, stage, timeline, impact, trend, capability, and more

## External Dependencies

### Database
- **PostgreSQL**: Primary database (requires `DATABASE_URL` environment variable)
- **Drizzle Kit**: Database migrations and schema management (`npm run db:push`)

### UI Framework Dependencies
- **Radix UI**: Full suite of accessible primitives (dialogs, dropdowns, tooltips, etc.)
- **Lucide React**: Icon library
- **Recharts**: Charting library for data visualizations
- **Embla Carousel**: Carousel component
- **cmdk**: Command menu component
- **Vaul**: Drawer component

### Build & Development
- **Vite**: Frontend build tool with HMR
- **esbuild**: Server-side bundling for production
- **Replit Plugins**: Custom Vite plugins for Replit integration (cartographer, dev-banner, runtime-error-modal)

### Form & Validation
- **React Hook Form**: Form handling
- **Zod**: Schema validation
- **@hookform/resolvers**: Zod integration with React Hook Form

### Session Management
- **connect-pg-simple**: PostgreSQL session store (ready for auth implementation)
- **express-session**: Session middleware

## MCP Integration System

### AI-Powered Ingestion Wizard
The application features a comprehensive MCP (Model Context Protocol) integration with AI-powered data ingestion:

- **5-Step Workflow**: Connect → Analyze → Questions → Review → Approve
- **AI Analysis**: Anthropic Claude-powered data summarization and POV generation
- **SAFe Mapping**: Automatic mapping recommendations to SAFe ontology entities
- **Clarifying Questions**: AI generates context-aware questions to resolve ambiguities
- **QA Gate**: Quality assurance reviews before data ingestion (data_quality, mapping_accuracy, schema_validation, completeness)

### MCP Tools (10 tools available at /mcp-config)
1. **AI Ingestion Wizard**: Full workflow for data import with AI analysis
2. **Connect & Analyze**: Connect to external PPM tools
3. **Field Mapping**: Configure source-to-SAFe field mappings
4. **Data QA Gate**: AI-powered quality assurance
5. **Sync Status**: Monitor sync jobs and history
6. **AI Data Analysis**: Standalone data analysis tool
7. **Schema Explorer**: Browse SAFe ontology hierarchy
8. **Conflict Resolver**: Manage data conflicts during sync
9. **Health Monitor**: MCP adapter health status
10. **Batch Import**: CSV/Excel/JSON file import

### External PPM Tool API Clients
The application includes production-ready API clients for 9 major PPM tools:

**Jira** (`server/jiraClient.ts`)
- Authentication: Basic Auth with API Token
- Required config: `domain`, `email`, `apiToken`, `projectKey`
- Syncs: Projects, Epics → Features, Stories, Tasks/Sub-tasks

**ServiceNow** (`server/serviceNowClient.ts`)
- Authentication: Basic Auth (username/password)
- Required config: `instanceUrl`, `username`, `password`
- Syncs: Projects, Demands/Epics → Features, Stories, Tasks

**Azure DevOps** (`server/azureDevOpsClient.ts`)
- Authentication: Personal Access Token (PAT)
- Required config: `organization`, `project`, `personalAccessToken`
- Syncs: Projects, Epics/Features, User Stories/PBIs, Tasks

**Planview** (`server/planviewClient.ts`)
- Authentication: API Key or OAuth
- Required config: `instanceUrl`, `apiKey`
- Syncs: Portfolios, Programs, Projects, Work Items

**Microsoft Project Online** (`server/msProjectClient.ts`)
- Authentication: Azure AD OAuth (client credentials)
- Required config: `tenantId`, `clientId`, `clientSecret`
- Syncs: Projects, Buckets → Features, Tasks

**Smartsheet** (`server/smartsheetClient.ts`)
- Authentication: Access Token
- Required config: `accessToken`
- Syncs: Sheets → Projects, Rows → Features/Stories/Tasks (hierarchy-aware)

**Rally/Broadcom** (`server/rallyClient.ts`)
- Authentication: API Key (ZSESSIONID)
- Required config: `apiKey`
- Syncs: Portfolio Items (Epics/Features), User Stories, Tasks

**Monday.com** (`server/mondayClient.ts`)
- Authentication: API Key
- Required config: `apiKey`
- Syncs: Boards → Projects, Groups → Features, Items → Stories, Subitems → Tasks

**Asana** (`server/asanaClient.ts`)
- Authentication: Personal Access Token or OAuth
- Required config: `accessToken`, optional `workspaceGid`
- Syncs: Projects, Sections → Features, Tasks → Stories, Subtasks → Tasks

### Sync Job Scheduling
- **Cron-based scheduling**: Configure sync jobs with cron expressions
- **Webhook handlers**: Receive real-time updates from external systems
- **Conflict resolution**: Strategies for handling data conflicts (source_wins, target_wins, last_write_wins, manual)
- **Background sync**: 60-second interval checks for due sync jobs

### Database Tables for MCP
- `sync_jobs`: Scheduled sync jobs with cron expressions
- `sync_job_runs`: Execution history for sync jobs
- `webhook_endpoints`: Incoming webhook handlers
- `webhook_events`: Log of received webhook events
- `ingestion_sessions`: AI-powered ingestion workflow state
- `qa_reviews`: QA gate reviews with scores and recommendations
- `clarifying_questions`: AI-generated questions and user answers
## 2026-04-28 — Project Progress Tick-and-Tie

Fixed Progress Summary cards across all 64 AXA projects so Features/Stories/Tasks/Burndown all reflect a consistent progress story.

- `client/src/pages/ProjectDetailPage.tsx`: replaced hardcoded `qualityScore: 80, burndownHealth: 75` with safe parses of `predictability` / `flowEfficiency` (handles "0%", clamps 0–100, uses `Number.isFinite` so a real 0 isn't treated as missing).
- `server/routes.ts` (`/api/projects/enriched` and `/api/projects/by-division/:id`): added `featureDoneCount`, `storyDoneCount`, `taskDoneCount` to enriched project payload.
- `client/src/hooks/useProjects.ts`: removed synthetic `featureCount + 2` total; `deliverables` now uses real `featureDoneCount / featureCount`.
- DB: aligned features/stories/tasks `status` for every AXA project so done counts ≈ round(total × `epic_progress`/100); 52 features, 169 stories, 382 tasks updated.

## 2026-04-29 — White-label super-prompt + TMO data hardening

**White-label onboarding prompt.** Authored `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` — a 10-section super-prompt that lets any agent stand up a new tenant by following the wizard pipeline (Phase 1–7), tenant-scoped schema map, AI provider matrix, and acceptance checks. Aligned with `server/whiteLabelWizard.ts` Path A (async/auto-apply) vs Path B (manual configure → apply); calls out PATCH endpoint limitations (only logoUrl/userAnswers/aiResearchData) and SQL fallback for color/currency overrides.

**TMO dashboard data hardening.** Several end-to-end fixes:
- `parseKeyResults` (server/routes.ts) now returns `(string | object)[]` instead of coercing object KRs to `"[object Object]"`. New `formatKeyResult` helper extracts display text from either shape.
- `/api/segments` and `/api/segments/:id` flatten via `formatKeyResult` (preserves clean string[] contract).
- `/api/agent-dashboard-data` OKR shaper branches on `typeof kr` so plain-text KRs keep their text and object KRs keep id/progress/target/unit metadata.
- `client/src/pages/dashboard-tmo.tsx`:
  - "Active Initiatives" KPI uses `initiatives.length` directly (so headline always reconciles with the complete/on-track/at-risk breakdown).
  - `valueAtStakeM` and `initiativesByCriticality` use absolute values for cost/revenue (cost overruns count as exposure); criticality score floors raw value at €1M and caps user-pressure multiplier at 3× to avoid mega-segments dominating ranking.
  - Adoption sparklines now have `role="img"`, descriptive `aria-label`, `<title>`, and a non-color textual "On track" / "Behind" badge so status isn't conveyed by color alone.

## 2026-04-29 — Deployment payload exclusions (`.gitignore` / `.dockerignore`)

The first publish attempt to the Reserved-VM deployment **failed at the
"Pushing Repl layer" step with HTTP 413 "Request Entity Too Large"** from
the registry. The build itself (vite + esbuild → `dist/index.cjs`) succeeded
in 16 s; the workspace was simply too large to upload as a single image
layer (~13 GB, dominated by `.local/state/` agent state and ~250 MB of
duplicate annual-report PDFs at the top of `attached_assets/`).

Fix: `.gitignore` and `.dockerignore` now exclude paths that are never
needed at runtime so they are not shipped to the registry:

- `.local/`, `.cache/`, `.config/` — agent / system state
- `*.sql` — DB dumps (kept locally for the prod-seed re-sync, never deployed)
- `attached_assets/*.pdf|mp3|xlsx|docx|zip` — bulk source documents that
  were uploaded once and parsed into the database. **Subdirectories** of
  `attached_assets/` (notably `project_templates/` used by
  `server/storage.ts` and `generated_images/` imported by
  `client/src/pages/home.tsx`) are still shipped because the patterns
  only match files at the top of the directory.

Result: deployment payload dropped from ~13 GB to ~381 MB. If you ever
add new runtime assets under `attached_assets/`, put them in a
**subdirectory** (not loose at the top) so the wildcard exclusions don't
accidentally drop them.

## 2026-04-29 — DEV vs PROD DATABASE (Option 2)

The user evaluated two strategies for keeping curated AXA data in the published app and chose **Option 2: separate databases, one-time seed of prod from dev**. Option 1 (sharing the dev DB with prod) was considered and rejected as too risky.

**The architecture:**
- Dev uses the Repl's Replit-managed Postgres (`heliumdb`).
- The published deployment gets its own Replit-managed production Postgres (auto-provisioned on first publish).
- Before the first real users hit the site, we restore a `pg_dump` of dev into the prod database so the live site starts pre-loaded with all 46 divisions / 131 projects / 192 KPIs / 22 business cases / 5 white-label configs (AXA active).
- After that, dev and prod are independent — agent experiments in dev do not affect live users.

**Pre-publish backup ready:** `.local/backups/heliumdb_20260429T174955Z.sql` (~64 MB, 78 tables). Created with `--clean --if-exists` so the restore drops and recreates every table — wiping any auto-seed Replit's prod DB ran on first boot.

**Re-syncing dev → prod later (operational runbook):**
1. Take a fresh dev dump: `pg_dump --no-owner --no-privileges --clean --if-exists "$DATABASE_URL" > .local/backups/heliumdb_$(date -u +%Y%m%dT%H%M%SZ).sql`
2. Get the prod connection string from the Publishing pane → Database tab and add it to this Repl as `PROD_DATABASE_URL` (regular secret).
3. `psql "$PROD_DATABASE_URL" < .local/backups/heliumdb_<latest>.sql`
4. Restart the deployment so the app reconnects.

**Important caveats:**
- A re-sync **overwrites prod-only writes** (real user signups, live notifications, alerts the prod site generated). Acceptable for this app because it's an internal demo dashboard, not a transactional system. If that ever changes, switch to a smarter merge strategy.
- The white-label wizard is still destructive when run against an applied config (calls `purgeConfigData()` truncating 30+ tables). With separate DBs, that risk is now contained to whichever environment ran the wizard.
- On first publish before the seed restore runs, the prod app will briefly show the **default Unipol-style seed data** (because `seedAllData()` runs when no `applied` config exists). This is normal — the restore replaces it with the AXA dataset within ~1 minute.

**To switch off shared mode in the future:** unset the deployment-level `DATABASE_URL` secret in the Publishing pane → Secrets, redeploy. The published app will fall back to the auto-provisioned production Postgres and re-seed via the white-label wizard.

## Automated Regression Tests

Two independent gates run on every code change: the dashboard test suite in `tests/` and a TypeScript type check across `client/`, `server/`, and `shared/`.

### 1. Dashboard regression tests

- `tests/initiativeCounts.test.ts` — guards the dashboard initiative count endpoint
- `tests/keyResults.test.ts` — guards the OKR / key-result mapping shape

**How to run locally:**

```bash
node --import tsx --test tests/*.test.ts
```

(There is no `npm test` shortcut — `package.json` is platform-managed and not editable. Use the full command above, or run the `test` Replit workflow.)

### 2. TypeScript type check

- Runs `tsc --noEmit` (exposed as `npm run check`) against the file set declared in `tsconfig.json` (`client/src/**/*`, `shared/**/*`, `server/**/*`).
- Catches broken types anywhere in the codebase before they ship — a regression that previously only surfaced at runtime now blocks the change at the gate.

**How to run locally:**

```bash
npm run check
```

(Or run the `typecheck` Replit workflow.)

### Where they run automatically

1. **Replit validation gate** — both the `test` and `typecheck` workflows are marked `isValidation = true` in `.replit`. Every agent task that calls `mark_task_complete` triggers them; a failing test **or** a TypeScript error blocks the change from being merged into the main app.
2. **GitHub Actions (`.github/workflows/test.yml`)** — defines two jobs, `test` (`Run regression tests`) and `typecheck` (`TypeScript type check`), that run in parallel on every push (any branch) and every pull request. Either job failing blocks the PR from being merged. To make the gates hard-required, add the `Tests / Run regression tests` and `Tests / TypeScript type check` checks to the branch-protection rules for `main` in GitHub → Settings → Branches.

**To skip locally** (e.g. when iterating on something unrelated), just don't run the commands — they are not bound to git hooks. The validation gates above will still catch regressions before anything ships.

**To add a new regression test:** drop a `*.test.ts` file in `tests/` using `node:test` + `node:assert/strict`. It is automatically picked up by the glob `tests/*.test.ts` in both runners — no further wiring needed.

**Type errors:** any new `tsc` error introduced under `client/`, `server/`, or `shared/` will fail the gate. Fix the type at its source rather than weakening `tsconfig.json` strictness.

### Test-suite import hygiene

`server/storage.ts` exports a `bootstrapStorage()` function that runs all seed side-effects (demo data, divisions, company data, VRO metrics, app config, dashboard widgets, project templates). Module-load is now side-effect-free — only `server/index.ts` calls `bootstrapStorage()` at boot. Previously, importing any module that transitively imported `server/storage.ts` (e.g. `server/whiteLabelWizard.ts`, `server/agentSimulation.ts`) triggered ~10–12 s of seed queries against the dev DB, which cascaded into every test file and inflated the suite from <1 s of real work to ~14 s. Tests now finish in ~2.4 s of test runner time. **If you add new seed logic, place it inside `bootstrapStorage()` — not at module top-level.** The same guidance applies to heavy SDK clients: `whiteLabelWizard.ts` lazy-instantiates `Anthropic` and the OpenAI/xAI client via `getAnthropic()` / `getXai()` getters so importing the module doesn't pull in the SDK or hit the network.
