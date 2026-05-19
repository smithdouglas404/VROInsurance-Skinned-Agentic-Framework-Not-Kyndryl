# Enterprise Transformation Dashboard — Full Ontology Reference

This document is a single reference for the platform's data model, the
SAFe PPM-ART hierarchy, and the entity → UI mapping. Use it to answer
"what does this entity mean, where does it come from, and where do I see
it in the app?"

Three sections:

1. **SAFe Portfolio Hierarchy** — the strategy-to-execution spine.
2. **Full data ontology** — every table in `shared/schema.ts`, grouped
   by domain, with field definitions and relationships.
3. **Entity → page map** — which dashboard / drill-down surfaces every
   entity is rendered on.

All tables are tenant-scoped via `config_id` unless explicitly noted.
Tenant resolution rules and the `storage.scoped(configId)` write
guardrail are documented in `replit.md`.

---

## 1. SAFe Portfolio Hierarchy (strategy → execution)

The platform models the full SAFe 6.0 portfolio-to-team flow.

```
Strategic Themes        (3–5 year direction; tied to enterprise OKRs)
   └── Portfolios       (funding boundary; one per business unit / LOB)
        └── Value Streams       (operational or development; customer-facing)
             └── ARTs           (Agile Release Trains; long-lived team-of-teams)
                  ├── Teams                 (feature / platform / enabler)
                  │    └── Sprints          (2-week iterations inside a PI)
                  └── Program Increments    (10-week planning cadence)
        └── Epics                (portfolio-level investment, lean business case)
             └── Capabilities    (large-solution behaviour, ART or solution-train level)
                  └── Features   (PI-deliverable, owned by an ART)
                       └── Stories       (sprint-deliverable, owned by a team)
                            └── Tasks    (engineer-deliverable, hours-level)
```

| Level | Table | Cadence | Sized in | Owner role |
|---|---|---|---|---|
| Strategic theme | `strategic_themes` | 3-year | % of portfolio budget | LPM / VRO |
| Portfolio | `portfolios` | annual | $M | Portfolio Manager |
| Value stream | `value_streams` | continuous | lead time / throughput | VSM |
| ART | `arts` | 10-week PI | velocity / predictability | RTE |
| Team | `teams` | 2-week sprint | velocity (pts/sprint) | Scrum Master |
| Program Increment | `program_increments` | 10 weeks | committed vs delivered | RTE |
| Epic | `epics` | multi-PI | T-shirt / WSJF | Epic Owner |
| Capability | `capabilities` | 1–2 PI | story points / WSJF | Solution Mgr |
| Feature | `features` | 1 PI | story points / WSJF | Product Mgr |
| Story | `stories` | 1 sprint | story points | Team |
| Task | `tasks` | hours | effort hours | Engineer |
| Sprint | `sprints` | 2 weeks | planned vs completed pts | Scrum Master |

### Field definitions for the hierarchy

#### `strategic_themes`
- `name`, `description`
- `time_horizon` — `1-year` | `3-year` | `5-year`
- `budget_allocation` — % of portfolio budget
- `status` — `active` | `retired` | `planned`
- `linked_okr_ids` — JSON array referencing `okrs.id`
- `portfolio_id` — owning portfolio

#### `portfolios`
- `name`, `description`, `vision`, `owner`
- `strategic_themes` — JSON array (denormalised for fast read)
- `budget_allocation`, `budget_unit` (default `$M`), `fiscal_year`
- `status` — `active` | `planning` | `closed`
- External sync: `external_system`, `external_id`, `external_url`, `last_sync_at`, `sync_status`

#### `value_streams`
- `portfolio_id`
- `type` — `operational` (customer-facing) | `development` (internal capability)
- `customer_segment`, `value_proposition`
- `lead_time` (days), `throughput` (items/PI)
- `owner`, `status`

#### `arts`
- `value_stream_id`, `portfolio_id`
- `release_train_engineer`, `product_manager`, `system_architect`
- `pi_cadence` (default `10 weeks`)
- `team_count`, `velocity` (avg pts/PI), `predictability` (% committed delivered)

#### `teams`
- `art_id`
- `type` — `feature` | `platform` | `enabler` | `shared-services`
- `scrum_master`, `product_owner`, `tech_lead`
- `member_count`, `capacity` (pts/sprint), `velocity` (avg delivered)
- `sprint_length` (default `2 weeks`), `skills` (JSON array)

#### `program_increments`
- `art_id`
- Standard PI fields: name, dates, objectives, planned vs delivered velocity.

#### `epics`
- `portfolio_id`, `value_stream_id`
- `type` — `business` | `enabler`
- `status` — `funnel` | `analyzing` | `backlog` | `implementing` | `done`
- `hypothesis`, `expected_outcome`, `mvp` (Lean Business Case)
- `wsjf_score`, `estimated_size`
- `estimated_cost`, `estimated_benefit`, `budget_unit`
- `target_pi`, `actual_pi`, `progress`

#### `capabilities`
- `epic_id`, `value_stream_id`
- `type`, `status`, `wsjf_score`, `story_points`, `completed_points`, `target_pi`

#### `features`
- `project_id` (anchor to deliverable)
- `status` — `backlog` | `planning` | `in-progress` | `done`
- `story_points`, `completed_points`, `priority`, `target_pi`, `acceptance_criteria`, `wsjf_score`

#### `stories`
- `feature_id`, `project_id`
- `story_points`, `sprint`, `assigned_team`, `acceptance_criteria`

#### `tasks`
- `story_id`, `feature_id`, `project_id`
- `effort_hours`, `assignee`, `skills`, `priority`

#### `sprints`
- `program_increment_id`, `team_id`
- `goal`, `planned_points`, `completed_points`, `velocity`

> **Project ↔ SAFe coupling.** `projects` carry `divisionId`,
> `portfolioId`, `valueStreamId`, `artId`, `teamId`, `epicId` so any
> initiative can be located in the hierarchy. The `safe_stage` field
> tracks `funnel | analyzing | backlog | implementing | done` flow at
> the project level too.

---

## 2. Full data ontology (every table in `shared/schema.ts`)

85 tables, grouped below by domain. Every tenant-scoped table has a
`config_id` column (default `"default"`). Insert types use Drizzle-zod
via `createInsertSchema(...).omit({ id, createdAt, ... })`.

### 2.1 Tenancy & governance

| Table | Purpose | Key fields |
|---|---|---|
| `white_label_configs` | Per-tenant brand + research configuration | `company_name`, `company_slug`, `logo_url`, `primary_color`, `currency`, `locale`, `tagline`, `hero_image_url`, `grounded_facts` (JSON), `autonomy_mode` |
| `app_config` | Global key/value flags (active tenant id, feature flags) | `key`, `value` |
| `uploaded_document_files` | PDF / doc uploads used for grounded research | `config_id`, `filename`, `storage_key`, `mime_type` |
| `research_jobs` | White-label wizard research run history | `config_id`, `status`, `phase`, `result_json`, `quota_state` |
| `audit_trail` | Immutable record of every sensitive write | `config_id`, `actor`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `confirmation_code` |
| `user_roles` | Role assignments per tenant | `user_id`, `role`, `config_id` |

### 2.2 Strategy & company

| Table | Purpose | Key fields |
|---|---|---|
| `company_overview` | Headline company facts | `name`, `revenue`, `employees`, `headquarters`, `industry`, `ceo`, `cfo`, `cro`, `fiscal_year` |
| `business_units` | LOB / reporting segment | `name`, `parent_id`, `head`, `revenue_share` |
| `divisions` | Operating divisions inside a BU | `business_unit_id`, `name`, `head`, `kpis` (JSON), `okrs` (JSON), `risks` (JSON) |
| `division_kpis` | KPIs scoped to a division | `division_id`, `name`, `current_value`, `target_value`, `unit`, `category` |
| `division_okrs` | OKRs scoped to a division | `division_id`, `objective`, `key_results` (JSON), `progress` |
| `division_risks` | Division-level risks | `division_id`, `name`, `probability`, `impact`, `status`, `owner`, `mitigation` |
| `strategic_themes` | Multi-year investment themes | see §1 |
| `okrs` | Enterprise / segment OKRs | `objective`, `owner`, `segment`, `progress` |
| `key_results` | KRs under an OKR | `okr_id`, `description`, `target`, `current`, `progress`, `unit` |
| `kpis` | Tenant-wide KPI catalog (15 canonical categories) | `name`, `category`, `current_value`, `target_value`, `unit`, `source` |
| `vro_metrics` | Value Realization Office metrics | `name`, `current_value`, `target_value`, `unit`, `source` |
| `benchmarks` | Industry benchmarks for KPI comparison | `metric`, `industry`, `percentile_25 / 50 / 75`, `source` |

### 2.3 SAFe portfolio hierarchy (see §1 for fields)

`portfolios`, `value_streams`, `arts`, `teams`, `program_increments`,
`epics`, `capabilities`, `features`, `stories`, `tasks`, `sprints`.

### 2.4 Projects & delivery

| Table | Purpose |
|---|---|
| `projects` | Core initiative record; carries the SAFe FKs + OKR alignment + AI insight fields |
| `project_templates` | Reusable templates for the ingestion wizard |
| `resources` | Headcount / contractor allocation per project |
| `milestones` | Date-bounded delivery markers |
| `dependencies` | Cross-project / cross-team blockers |
| `project_financials` | Budget vs actuals per project |
| `project_metrics` | Time-series metrics (velocity, predictability, scope, value) |
| `risks` | Project-level risks (separate from enterprise risks) |
| `interventions` | Recommended actions surfaced by agents; `status` flows pending → approved/rejected → applied |
| `business_cases` | Lean business case attached to projects/epics; AIOps backfill via `/api/business-cases/aiops/*` |

### 2.5 Risk, governance & policy

| Table | Purpose |
|---|---|
| `enterprise_risk_categories` | Top-level risk taxonomy (Strategic, Operational, Financial, Compliance, …) |
| `enterprise_risks` | Enterprise-level risk register |
| `policies` | Governance policies (regulatory, internal control) |
| `policy_business_unit_links` | M:N link policies → BUs |
| `policy_project_links` | M:N link policies → projects |
| `climate_metrics` | TCFD / ISSB climate disclosure metrics |

### 2.6 Agents, automation & AI

| Table | Purpose |
|---|---|
| `agent_memory` | Long-term agent observations per tenant |
| `agent_task_queue` | Pending / in-flight agent work items |
| `agent_patterns` | Recurring patterns the agents have learned |
| `agent_discussions` | Multi-agent dialogue threads |
| `discussion_messages` | Individual messages inside a discussion |
| `agent_activity_log` | Append-only log of every agent action |
| `agent_messages` | Channel-scoped messages (incident, service, war-room) |
| `executive_insights` | LLM-generated insights persisted for audit |
| `impact_analyses` | "What if" analyses produced by agents |
| `chat_messages` | Ask-the-PM / Ask-anything chat history |
| `conversations` | Conversation containers for chat sessions |
| `messages` | Messages inside a conversation |

#### Agent registry (`AgentType` in `client/src/lib/dataHub.ts`)

`integrated-management` (IMA), `tmo`, `finops`, `okr`, `governance`,
`planning`, `ocm`. Each agent owns a dashboard page and a set of
recommended actions surfaced in the Agent Command Center.

### 2.7 Alerts, notifications, reports

| Table | Purpose |
|---|---|
| `alerts` | Active alerts surfaced to executives |
| `notifications` | Per-user notification feed |
| `scheduled_reports` | Cron-driven report dispatch |
| `export_jobs` | Async export job tracker |
| `podcasts` | Generated audio briefings |

### 2.8 Operational health & AIOps

| Table | Purpose |
|---|---|
| `services` | Service catalog: `slug`, `name`, `tier` (tier-0..3), `domain`, `owner`, `region`, `status` (`healthy`/`degraded`/`down`), `slo`, `project_id` link |
| `service_dependencies` | Directed edges between services with `criticality` and `call_type` |
| `incidents` | Incident records with severity (sev1/2/3), status (open/mitigating/resolved), blast radius, timeline |
| `deploy_gates` | Pre-deploy gate runs with weighted signals |
| `sops` | Standard operating procedures linked to incident types |

### 2.9 MCP integration & sync

| Table | Purpose |
|---|---|
| `source_systems` | Registered external systems (Jira, ServiceNow, Azure DevOps, …) |
| `mcp_adapters` | Adapter configurations per source system |
| `mcp_tool_mappings` | Tool name → MCP server mapping |
| `field_mappings` | Per-entity field maps between source system ↔ ontology |
| `ingestion_jobs` | Bulk import job runs |
| `ingestion_sessions` | AI-guided ingestion wizard sessions |
| `staging_records` | Records waiting QA before promotion |
| `qa_reviews` | QA decisions on staged records |
| `clarifying_questions` | Questions the wizard asks the user |
| `sync_jobs` | Scheduled sync configurations (cron) |
| `sync_job_runs` | Per-run history of a sync job |
| `webhook_endpoints` | Registered webhook receivers |
| `webhook_events` | Inbound webhook event log |
| `sync_audit_log` | Field-level change audit for synced entities |

### 2.10 UI composition & user state

| Table | Purpose |
|---|---|
| `dashboard_layouts` | Agent-composed / user-pinned layouts (`LayoutSpec`) |
| `dashboard_widgets` | Per-user widget pin state |
| `tutorial_progress` | Onboarding tour progress |
| `challenges` | Gamified challenges / quests |

---

## 3. Entity → page map

Every URL below is registered in `client/src/App.tsx`. Drill-down
dossiers are routed through `client/src/lib/drilldownRegistry.ts` via
`getDrilldownContent(entityType, entityId)`.

### 3.1 Top-level routes

| Route | Page | Entities consumed |
|---|---|---|
| `/home` | Home / landing | `company_overview`, `vro_metrics`, headline KPIs |
| `/dashboard` | Executive dashboard | `divisions`, `okrs`, `key_results`, `alerts`, `vro_metrics`, `executive_insights` |
| `/dashboard/pmo` | PMO dashboard (delivery) | `projects`, `project_metrics`, `features`, `stories`, `sprints`, flow metrics |
| `/dashboard/tmo` | TMO dashboard (transformation) | `divisions`, `initiatives` from divisions, `okrs`, `key_results` |
| `/dashboard/finops` | FinOps dashboard | `project_financials`, `business_cases`, `vro_metrics`, AIOps `resource-allocation` |
| `/dashboard/okr` | OKR dashboard | `okrs`, `key_results`, `strategic_themes` |
| `/dashboard/governance` | Governance dashboard | `policies`, `policy_*_links`, `audit_trail`, `enterprise_risks` |
| `/dashboard/planning` | Planning dashboard | `program_increments`, `epics`, `capabilities`, `features`, AIOps `automation` |
| `/dashboard/ocm` | Organizational Change Mgmt | `divisions`, `interventions`, `agent_discussions` |
| `/dashboard/risk` | Risk dashboard | `enterprise_risks`, `risks`, `enterprise_risk_categories` |
| `/segment/:id`, `/division/:id` | Segment drill-down | `divisions`, `division_kpis`, `division_okrs`, `division_risks` |
| `/sustainability` | Climate / ESG | `climate_metrics`, ESG KPIs |
| `/vro-framework` | VRO framework | `vro_metrics`, `benchmarks` |
| `/project/:id` | Project detail | `projects`, `features`, `stories`, `tasks`, `milestones`, `dependencies`, `resources`, `project_financials`, `project_metrics`, `risks`, `interventions` |
| `/ingestion` | Project ingestion wizard | `ingestion_sessions`, `staging_records`, `qa_reviews`, `clarifying_questions` |
| `/command-center` | Agent Command Center | `agent_task_queue`, `agent_activity_log`, `interventions`, `alerts`, `agent_discussions` |
| `/operational-health` | Operational Health (project DORA) | `projects`, `incidents`, `agent_messages` (project channel) |
| `/aiops-observability` | AIOps & Observability | `services`, `service_dependencies`, `incidents`, `deploy_gates`, `sops`, `agent_messages` |
| `/mcp-config` | MCP / integration console | `source_systems`, `mcp_adapters`, `field_mappings`, `sync_jobs`, `sync_job_runs`, `webhook_endpoints`, `webhook_events` |
| `/settings` | Tenant settings | `white_label_configs`, `app_config`, `user_roles` |
| `/dashboard/composed/:layoutId` | Agent-composed layout viewer | `dashboard_layouts` |
| `/white-label`, `/white-label/new`, `/select` | White-label onboarding wizard | `white_label_configs`, `uploaded_document_files`, `research_jobs`, `grounded_facts` |
| `/admin/widget-gallery` | Widget gallery (dev) | `dashboardWidgets` registry |

### 3.2 Drill-down dossiers (`drilldownRegistry.ts`)

`DrillDownDrawer` is the universal sheet. Each entityType is registered
once; `getDrilldownContent()` returns structured Level 1/2/3 content or
`null` (no fabricated content). Registered families:

| Family | Entity types | Backing tables |
|---|---|---|
| Risks | `risk-*` | `risks`, `enterprise_risks`, `division_risks` |
| Opportunities | `opportunity-*` | `interventions`, `executive_insights` |
| KPI metrics | `metric-*`, `kpi-*` | `kpis`, `division_kpis`, `vro_metrics`, `benchmarks` |
| Teams & resources | `team-*`, `resource-*` | `teams`, `resources` |
| Agents | `agent-*` | `agent_memory`, `agent_activity_log` |
| Dependencies | `dependency-*` | `dependencies`, `service_dependencies` |
| Projects | `project-*` | handled by React via `useEnrichedProjects` (not registry) |
| Benefits | `benefits` | `business_cases`, `vro_metrics` |
| OKRs / Key Results | `okr-*`, `kr-*` | `okrs`, `key_results` |
| SAFe entities | `epic-*`, `capability-*`, `feature-*`, `story-*`, `task-*`, `pi-*`, `art-*`, `value-stream-*`, `portfolio-*`, `theme-*` | corresponding SAFe tables |
| Incidents / services | `incident-*`, `service-*`, `deploy-gate-*` | `incidents`, `services`, `deploy_gates` |
| Policies | `policy-*` | `policies`, `policy_*_links` |

### 3.3 Cross-cutting agent surfaces

The agent-composed dashboard surface (`/dashboard/composed/:layoutId`)
streams typed components via `streamObject` / `useObject` against the
component registry. Layout specs live in `dashboard_layouts` and are
scoped per-tenant. Five component kinds are currently supported: KPI
card, metric chart, project list, OKR progress, agent insight feed.

---

## Conventions for adding new entities

1. Add the `pgTable` in `shared/schema.ts` with `config_id` column.
2. Add `createInsertSchema(...).omit(...)` + `InsertX` / `X` types.
3. Add CRUD methods to `IStorage` in `server/storage.ts`; if it's a
   sensitive write, expose it via `storage.scoped(configId)` and add it
   to the scoped-storage guardrail allowlist in
   `tests/scopedStorageGuardrail.test.ts`.
4. Add REST routes in `server/routes.ts` (kept thin; all CRUD goes
   through storage).
5. Register a drill-down handler in `client/src/lib/drilldownRegistry.ts`
   if users will click through to it.
6. Update this document.
