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

## Recent Changes (compressed history — pre-May 2026)

For full detail on any entry below, check git log or the original task description. Recent (May 2026) changes are kept in detail above.

**Apr 30 2026**
- **task #114** — Default template for saved dashboards: `is_default_template` column + partial unique index, transactional demote-then-promote, agent layout endpoint falls back to default when no templateId.
- **task #108** — Agent-composed dashboards: `dashboard_layouts` table + 5 CRUD endpoints; LayoutSpec Zod (1..12 sections × 12 blocks); 5 new component-registry kinds (DataTable, Timeline, ComparisonGrid, FunnelChart, ProjectCard); Compose/Pin/Save UI in `LayoutSurface` + `ComposedDashboardPage`.
- **task #89** — Agent-first roll-out to FinOps / Planning / OCM: pages wrapped in `<DashboardShell>` with GenerativeWidget hero, AgentCommentary, AgentWidgetCard sections, and shared `<PendingInterventionsSidecar>`.
- **task #87** — Agent-first foundation + Command Center redesign: new `client/src/components/agent-first/` primitives; `agentTools.ts` with 5 tenant-scoped read-only tools; `streamObject`/`useObject` typed component-registry surface; `useChat` + `<MessageParts>` chat dialog; cross-tenant guard on `updateInterventionStatus`.

**Apr 20 2026**
- **Document grounding**: `server/documentGrounding.ts` extracts authoritative facts from uploaded PDFs via Claude; `grounded_facts` JSON column; PDF facts override Perplexity at apply-Phase 0; idempotent insertion of policies/capabilities/climate metrics/podcasts/external influences at Phase Final. Validated for RIMAC.

**Apr (early) 2026**
- **Ask the PM full-screen redesign**: `FullScreenChat.tsx` replaces popover; conversation list sidebar; autosizing composer; conversations CRUD endpoints with ownership checks; `useAIChat.reset({rememberCleared})`.
- **Ask the PM dataset context**: `buildAIChatSystemPrompt()` includes OKRs (with KRs), KPIs, and active interventions alongside SAFe entities.

**Mar 2026**
- **Mar 19 — Company-agnostic simulation engine**: `agentSimulation.ts` reads project names from active config (60s cache); `agent_patterns.config_id` added; schema scrubbed of company-specific defaults; 1,294 agent-memory entries / 283 interventions / 4 patterns / 4 alerts purged.
- **Mar 16 — Research prompt overhaul**: per-segment KPI/OKR extraction in parallel; standalone Q10a (governance) / Q10b (org OKRs) / Q10c (business metrics); deterministic VRO metrics (no `Math.random`); multi-model pipeline (Grok primary → Haiku fallback → Sonnet validation); single `purgeConfigData()` function for all cleanup; quota-aware retry (`QuotaExhaustedError` → `quota-wait` status, 60s polling, auto-resume); data-quality audit + self-healing data agent (`server/dataQualityAgent.ts`) with compute + research rules.

**White-label wizard architecture (built up Mar 2026, still current)**
- 6-step wizard at `/white-label`: company selector → name+logo → docs upload → AI research → review → atomic apply.
- Research chain: SEC EDGAR → D&B → FMP → European IR (40+ country TLD map, IR PDF scraping, multilingual) → website → 4 parallel Perplexity calls (overview / financials / projects / governance) → AI extraction.
- `applyWhiteLabel()` populates: company overview, divisions+KPIs+OKRs+risks, projects+features+stories, full SAFe hierarchy, financials/resources/milestones, interventions, themes, leadership insights, carbon/benchmarks, project metrics, company OKRs+KRs, governance + OCM snapshots, agent memory.
- Multi-tenant isolation: `configId` on 30+ tables; `getActiveConfigId()` 5s cache; configId-prefixed PKs; switch endpoint just updates `appliedAt`.
- Dynamic skinning: `CompanyConfigProvider` context drives logo / colors / currency / locale / favicon / hero image / tagline / footer; widget storage keys scoped per slug.
- 4-layer duplicate prevention; auto-reapply on doc upload or config patch; `runDataQualityAudit()` after every apply with score + Fix buttons.

**Feb 2026**
- **AI output persistence**: chat messages, executive insights, impact analyses all written to PostgreSQL (`chat_messages`, `executive_insights`, `impact_analyses`); UI loads recent rows before re-calling AI.
- **Static-data elimination**: 6 legacy static files removed from imports; `dataHub.ts` switched from static-import to data-store pattern populated by `/api/portfolio-data` (aggregates 21 PMO projects, 21 VRO programs, 8 risks, 5 BU portfolios + SAFe hierarchy).
- **VROMetricCard API migration**: OKR traceability built from `/api/okrs` instead of static `OKRS` constant.
- **OpenProject MCP integration**: `server/openProjectClient.ts` full CRUD + SAFe entity mapping + bidirectional sync at `/api/integrations/openproject/*`.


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
