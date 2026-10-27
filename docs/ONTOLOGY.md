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

### Methodology-aware temporal graph

The existing SAFe relational model above remains the storage baseline. The
versioned graph contract in `shared/vroOntology.ts` projects that model into
tenant-scoped, typed entities and relationships; it does not replace those
tables or migrate their records. `VRO_METHODOLOGY_PROFILES.safe.storageBindings`
documents the SAFe table crosswalk, including portfolios, value streams, ARTs,
teams, PIs, epics, capabilities, features, stories, tasks, and sprints.

The graph contract also preserves SAFe fields already in the relational model:
strategic-theme horizon/budget/OKR links; portfolio vision/budget/fiscal year;
value-stream type/customer/value proposition/lead time/throughput; ART roles,
cadence, velocity and predictability; team role/capacity/skills; PI dates,
objectives and committed/delivered measures; epic hypothesis, outcome, MVP,
WSJF and lean-business-case values; and capability/feature/story/task
acceptance, estimates, points, owners and parent links. Solution, Solution
Train, explicit enabler, NFR and PI-objective nodes are graph extensions; they
do not imply new relational tables.

The Waterfall profile adds typed project charters and plans, optional PMI or
PRINCE2 management products, requirements and product descriptions, scope /
schedule / cost baselines, lifecycle phases, WBS elements, work packages,
activities, milestones, dependencies, calendars, resources, costs, gates,
risks, issues and change requests. It retains project-specific phase names:
PMI process groups and PRINCE2 processes are not silently treated as phases,
nor are Waterfall phases mapped to SAFe Program Increments. Optional
management products are not fabricated when a project does not use them.

The accepted field names and mapping kinds (`text`, `number`, `date`,
`boolean`, `json`) are served from the ontology catalog. Existing records are
not backfilled into the temporal graph by a schema change; source mappings
must still be reviewed and applied through the governed import flow.

The complete, versioned field/type/relationship dictionary is defined in
`shared/vroOntology.ts`: `VRO_ONTOLOGY_ENTITY_TYPES` lists canonical types,
`VRO_ENTITIES` records identity, required fields, ownership and protected-field
rules, `VRO_RELATIONSHIPS` defines typed endpoints and directional cardinality,
and `VRO_METHODOLOGY_PROFILES` contains the Waterfall/SAFe crosswalks. Monday
and Excel keep source-specific column/header IDs, but validate destinations
and canonical references through the shared `server/vroMappingService.ts`.
`shared/schema.ts` and its documented relational bindings remain the approved
SAFe storage baseline; methodology-specific graph entities do not create a
parallel SAFe database.

Standards references:

- [Scaled Agile: Features and Capabilities](https://framework.scaledagile.com/features-and-capabilities)
- [Scaled Agile: Portfolio Backlog](https://framework.scaledagile.com/portfolio-backlog)
- [Scaled Agile: PI Objectives](https://framework.scaledagile.com/pi-objectives)
- [Scaled Agile: Glossary](https://framework.scaledagile.com/glossary/)
- [PMI: Project management processes, WBS, and project artifacts](https://www.pmi.org/learning/library/eight-project-management-processes-9362)
- [PMI: Developing and elaborating effective work breakdown structures](https://www.pmi.org/learning/library/developing-elaborating-work-breakdown-structures-7241)
- [PeopleCert: PRINCE2 7 — A Process of Evolution](https://www.peoplecert.org/news-and-announcements/2023/PRINCE2%207%20-%20A%20Process%20of%20Evolution)
- [PeopleCert: PRINCE2 7 quality practice and product descriptions](https://www.peoplecert.org/news-and-announcements/2023/prince2-7-the-quality-practice-ready-fire-aim)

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

## 4. Source-system → ontology mapping examples

This section shows how two common PPM tools translate into our ontology.
Mappings are configured per-tenant in the `field_mappings` table and
executed by adapter code under `server/*Client.ts`. The examples below
are grounded in the live adapters (`server/jiraClient.ts`,
`server/msProjectClient.ts`).

### 4.1 Jira → ontology

Jira is hierarchy-rich. The adapter (`server/jiraClient.ts`) walks the
`issuetype` taxonomy and uses parent/sub-task links to recover the SAFe
levels below the project.

```
Jira Project          →  projects (+ optional portfolio link)
Jira Epic             →  epics  (or features when project is small)
Jira Story            →  stories
Jira Task / Sub-task  →  tasks
Sprint (Agile board)  →  sprints
Jira Board            →  arts          (one board ≈ one ART)
Jira Align Portfolio  →  portfolios    (Jira Align tier only)
Jira Align Theme      →  strategic_themes
```

**Field-level map (entity = `feature` example):**

| Ontology field (`features.*`) | Jira source | Notes |
|---|---|---|
| `id` | — | generated; round-trip stored in `external_id` |
| `name` | `fields.summary` | required |
| `description` | `fields.description` (ADF or string) | flatten ADF nodes to plain text |
| `status` | `fields.status.statusCategory.key` | `new` → `backlog`, `indeterminate` → `in-progress`, `done` → `done` |
| `priority` | `fields.priority.name` | normalise to `low|medium|high|critical` |
| `story_points` | `fields.customfield_10016` | standard story-points custom field; configurable per tenant |
| `acceptance_criteria` | `fields.customfield_10100` (typical) | tenant-overridable in `field_mappings` |
| `target_pi` | `fields.fixVersions[0].name` | first fix version is treated as target PI |
| `wsjf_score` | `fields.customfield_10500` (typical) | optional; many tenants don't track |
| `external_system` | `"jira"` | constant |
| `external_id` | `id` | numeric Jira id |
| `external_url` | `https://<domain>.atlassian.net/browse/<key>` | derived from `JiraConfig.domain` + `key` |
| `last_sync_at` | adapter clock | written on every sync |

**Status enum normalisation (used by `epics`, `features`, `stories`, `tasks`):**

| Jira status category | Ontology status |
|---|---|
| `new` | `backlog` / `funnel` (for epics) |
| `indeterminate` | `in-progress` / `implementing` |
| `done` | `done` |

**Parent-child resolution:**

- `fields.parent.key` → parent Epic; adapter joins to `epics.external_id`
  to set `features.epic_id` (via the `capabilities` join when present).
- `fields.subtasks[]` → `tasks` with `story_id` set from the containing
  story's `id`.

**Project-level fields** (`projects` table):

| Ontology field | Jira source |
|---|---|
| `name` | Jira project `name` |
| `description` | Jira project `description` |
| `art_id` | resolved from Jira board → `arts.external_id` |
| `portfolio_id` | resolved from Jira Align portfolio (Align tenants only) |
| `current_pi` | active fix version on the linked board |
| `velocity`, `predictability` | computed from Jira sprint reports |
| `safe_stage` | derived from Epic status mix |

### 4.2 Microsoft Project (Planner / Project for the Web) → ontology

MS Project is flatter — Plans contain Tasks with an outline hierarchy
(`OutlineLevel`, `ParentId`, `IsSummary`). The adapter
(`server/msProjectClient.ts`) uses the Microsoft Graph `/planner/plans`
+ `/planner/tasks` endpoints and re-projects the outline tree onto SAFe.

```
MS Plan (Project)               →  projects
Summary task (OutlineLevel = 1) →  features
Summary task (OutlineLevel = 2) →  stories
Leaf task   (OutlineLevel ≥ 3)  →  tasks
Resource                        →  resources
Milestone (Duration = 0)        →  milestones
Task dependency (linked tasks)  →  dependencies
```

**Project-level map (`projects.*`):**

| Ontology field | MS Project source | Notes |
|---|---|---|
| `name` | `Name` | required |
| `description` | `Description` | optional |
| `start_date` | `StartDate` | ISO 8601 |
| `end_date` | `FinishDate` | ISO 8601 |
| `timeline_elapsed` | `PercentComplete` | 0–100 |
| `status` | `Status` (numeric) | `0`=not started → `active`; `1`=in-progress → `active`; `2`=complete → `complete` |
| `external_system` | `"ms-project"` | constant |
| `external_id` | `Id` | Plan GUID |
| `external_url` | `ProjectSiteUrl` | direct deep-link |

**Task-level map (`features` / `stories` / `tasks`):**

The mapping target depends on `OutlineLevel` + `IsSummary`:

| MS Task condition | Target table | Field map |
|---|---|---|
| `IsSummary === true && OutlineLevel === 1` | `features` | `name`←`Name`, `description`←`Notes`, `target_pi` derived from `Finish` quarter |
| `IsSummary === true && OutlineLevel === 2` | `stories` | `name`←`Name`, `sprint` derived from `Start` two-week bucket, `feature_id`←parent task |
| `IsSummary === false` (leaf) | `tasks` | `name`←`Name`, `effort_hours`←`Work`, `assignee`←`Assignments[0].ResourceName`, `priority`← `Priority` (1→`low`, 5→`medium`, 9→`high`), `story_id`←parent leaf-of-summary |
| `Duration === "P0D"` (zero duration) | `milestones` | `name`←`Name`, `date`←`Finish` |

**Resource map (`resources.*`):**

| Ontology field | MS Project source |
|---|---|
| `name` | `Assignments[].ResourceName` |
| `role` | from MS Project resource type (Work / Material / Cost) |
| `allocation_pct` | `Assignments[].PercentAllocation` (when available) |
| `project_id` | parent plan |

**Dependency map (`dependencies.*`):**

| Ontology field | MS Project source |
|---|---|
| `from_id` | `predecessor` task |
| `to_id` | `successor` task |
| `type` | `LinkType` → `FS` / `SS` / `FF` / `SF` |

### 4.3 Side-by-side comparison

| SAFe ontology level | Jira equivalent | MS Project equivalent |
|---|---|---|
| `portfolios` | Jira Align Portfolio | — (folder of Plans by convention) |
| `value_streams` | Jira Align Value Stream | — |
| `arts` | Jira Board (Scrum/Kanban) | — |
| `program_increments` | Jira Fix Version (PI-labelled) | Date bucket from task dates |
| `epics` | Jira Epic (`issuetype = Epic`) | Top-level summary task |
| `features` | Jira Story or sub-epic | Summary task, `OutlineLevel = 1` |
| `stories` | Jira Story | Summary task, `OutlineLevel = 2` |
| `tasks` | Jira Task / Sub-task | Leaf task |
| `sprints` | Jira Sprint | 2-week bucket of task dates |
| `resources` | Jira Assignee | MS `Assignment` |
| `dependencies` | Jira "blocks" / "is blocked by" link | Predecessor/Successor link |
| `milestones` | Jira issue with `Milestone` label | Zero-duration task |

> **Mismatch handling.** MS Project has no native concept of a
> Portfolio, Value Stream, ART, or PI — those levels are inferred from
> folder structure and date math. Tenants that need the full SAFe spine
> typically pair MS Project with another tool (Jira Align, Planview).
> Jira without Jira Align similarly stops at the Project / Board level
> and the Portfolio/Value-Stream rows stay empty until a higher-tier
> tool is connected.

### 4.4 Configuring a mapping for a new tenant

1. Insert a `source_systems` row (`type: "jira" | "ms-project"`, `config_id`).
2. Insert an `mcp_adapters` row pointing at the source system; this
   stores connection credentials in the secret store, not in the DB.
3. For every entity you want to sync, insert `field_mappings` rows:
   `source_system_id`, `entity_type`, `source_field`, `target_field`,
   `transform` (optional JSONata / JS expression).
4. Create a `sync_jobs` row with a cron schedule and `conflict_strategy`
   (`source_wins` / `target_wins` / `last_write_wins` / `manual`).
5. The adapter runs on the 60-second sync tick, writes results to
   `sync_job_runs`, and any field-level changes appear in
   `sync_audit_log`.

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
