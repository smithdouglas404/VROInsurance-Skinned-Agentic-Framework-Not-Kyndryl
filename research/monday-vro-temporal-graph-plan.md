# Monday VRO integration, business ontology and temporal knowledge graph

**Status: requirements and implementation design for owner review—not an executed integration.**

This document extends the existing application. It does not replace the approved Unified Workbench design, the existing lifecycle, the master checklist, the installed ECC Skills interface or tenant security. Implementation work must continue against the single master checklist; this document is its detailed specification, not a competing to-do list.

### Confirmed operating decisions

Native Monday AI and webhook/live-refresh requirements are expanded in
`research/monday-native-ai-features-rules.md`, mapped to MAI01–MAI29 in the same
master checklist. Preserve the original supplied examples, but do not adopt
their automatic promotion/rejection or progress-based “realized value” rules.

Central customer connections, document/Excel intake, persisted mapping and
clickable ontology/lineage are specified in
`research/vro-admin-data-connections-and-mapping.md` (ADM01–ADM12).
This extends the same feature issues; it does not create another checklist.

The owner selected:

- **Approvals:** VRO Action Inbox remains the formal decision authority; mirror decisions to Monday.
- **Delivery plans:** one methodology-specific detailed plan board per project.
- **Cutover:** preview and migrate selected existing Asana links to Monday.
- **Agent model:** one logical VRO Agent owns the lifecycle identity, Skills, memory policy and audit trail; Monday AI is a constrained pre-validation surface, not a second domain-agent system or approval authority.

These decisions supersede the alternatives originally presented in this draft. They do not authorize disconnecting Asana, choosing migration records without review, or writing into an unverified Monday workspace. The Monday Demo MCP workspace and initial private-board topology have now been read back. The customer-owned runtime connection, WorkForms, field mappings and selected migration manifest remain unverified.

## 1. Source, scope and actual current state

### Owner direction

- Monday replaces Asana.
- Monday becomes the system of record for information coming into the application.
- Appropriate changes made in VRO should flow back to Monday.
- Additional Monday boards may represent relationships, project information, agent insights and recommendations.
- Monday and uploaded files must map to the same standard business ontology.
- Project methodology determines delivery terminology and mapping: Waterfall data stays Waterfall; scaled-agile data stays scaled agile.
- Agents must traverse a temporal knowledge graph, including investment and Business Case changes over time.

### Supplied master prompt

Earlier original source, unchanged:

`attached_assets/Pasted-Act-as-an-Enterprise-Solutions-Architect-specializing-i_1792967896257.txt`

The owner supplied a fuller 127-line re-upload on 2026-10-26:
`attached_assets/Pasted-Act-as-an-Enterprise-Solutions-Architect-specializing-i_1792990837877.txt`.
It specifies a workspace called **Insurance VRO & PPM Hub**, a combined **VRO Opportunities & Business Cases** board, an **Insurance Project Execution Portfolio** board, reciprocal case/project links, insurance fields, sample records and a progress/health formula. The owner later explicitly selected a separate private Allianz Project Opportunity Intake board. That later choice is now represented by a separate intake board linked to the VRO lifecycle board; do not collapse the intake and case records or treat the old public Main board as the selected intake.

The latest upload, `attached_assets/Pasted-Act-as-an-Enterprise-Solutions-Architect-specializing-i_1792992138561.txt`, was compared byte-for-byte with the 127-line source above and is identical; it does not change that request or create another topology.

A further 47-line schema prompt arrived on 2026-10-26:
`attached_assets/Pasted-Act-as-a-monday-com-Solutions-Architect-and-Enterprise-_1792991965432.txt`.
It proposes **Value Realization Office & PPM**, **VRO Master & Business Cases**, and **Project Execution Portfolio**, with three groups per board, value/health fields and reciprocal Connect Boards columns. This differs from both earlier prompt names and the dedicated private intake board selection.

**Version note:** the earlier 99-line file stops at Item C's `Insurance Value Driver:` field; the later upload restores that example and supplies the remaining project/link/formula text. Keep both exact files. The formula and seeded financial values are sample instructions, not approval to set Finance-validated benefits or production accounting policy.

### Code-grounded findings

| Existing capability | Evidence inspected | Consequence for this work |
| --- | --- | --- |
| Project records already reference segment, portfolio, Value Stream, ART and team; project type and BMAD content already exist | `shared/schema.ts`, `projects` | Extend records and reuse IDs; do not replace them with a disconnected Monday demo. |
| Business Cases already have financials, investment breakdown, go/no-go criteria, stakeholders, linked projects and separately persisted lifecycle/document state | `shared/schema.ts`; `shared/businessCaseLifecycle.ts` | Preserve the current full forms and human gates; map their inputs rather than replacing them with four Monday status labels. |
| KPIs have units, baseline, current, target, direction, reporting period, provenance and change history | `shared/schema.ts`, `kpis`, `kpiChangeHistory` | Reuse these definitions and history; add shared relationships and temporal queries instead of a parallel KPI catalog. |
| A SAFe hierarchy, source systems, field mappings, ingestion jobs, sync audit records and MCP-tool mapping definitions already exist | `shared/schema.ts` | Reuse the useful integration machinery after inspecting its tenant scope and validation; extend it to a broader VRO ontology. |
| Source-methodology detection already recognizes SAFe, PMO, PRINCE2, Waterfall, Kanban and custom | `server/aiIngestion.ts` | Detection can suggest a profile; it must not silently choose or rewrite a project's methodology. |
| Current AI mapping prompts contain Waterfall Phase → Program Increment, Project → Feature/Capability and Workstream → Value Stream equivalences | `server/aiIngestion.ts`, `CUSTOM_ONTOLOGY_MAPPING` | These equivalences are not safe defaults for the requested design. Replace them with explicit, versioned, methodology-aware mappings and human confirmation. |
| Generic sync includes timestamp-winner conflict options; Asana planning sync separately detects conflicts and proposes review | `server/syncEngine.ts`; `shared/asanaOpportunitySync.ts` | Do not inherit “newest wins” for approved financials, methodology, relationships or other protected fields. Retain useful review/idempotency patterns without retaining Asana as the target. |
| VRO already separates adopted benefits, skill versions/runs and Finance decisions | `shared/vroPortfolio.ts`; `shared/valueOperations.ts` | Project these into the graph; do not turn AI recommendations or source statuses into adoption or Finance approval. |

**Application foundation added — 2026-10-26:** the working tree now includes tenant-scoped `vro_graph_entities`, append-only `vro_graph_facts`, versioned `vro_graph_relationships`, a server-side graph read API, and an Admin graph inspector. The Monday webhook worker re-reads the current item and transactionally projects only its saved `modeledValue` and `evaluationNotes` mappings, with source revision, mapping version, source-column evidence and recorded time. It creates a source-record node; a canonical VRO node/link is written only when an explicit item link is already saved. This is not yet the full owner-requested ontology/mapping product or an end-to-end live integration: the mapper does not configure canonical item links, Excel has no shared staged-import-to-graph flow, the graph reader is a bounded record/lineage view rather than a complete temporal traversal, no business-effective dates are inferred, and no webhook subscription or live Monday event has been verified. Keep acceptance rows open until each broader criterion passes.

**Provisioning update — 2026-10-26:** the verified open workspace is `Insurance VRO & PPM Hub` (`18183229`). Monday Demo MCP provisioned and read back four private, empty boards there: `Allianz Project Opportunity Intake` (`18437064618`), `VRO Opportunities & Business Cases` (`18437063600`), `Insurance Project Execution Portfolio` (`18437063693`), and `VRO KPI & Value Metrics` (`18437064059`). Groups and columns cover the intake, opportunity/case stages, project readiness/delivery, KPI scope/value, Allianz segment options, Value Streams, Waterfall/SAFe methodology, templates, evidence, and intake/case/project/KPI/driver relationships. One native Monday agent, `Allianz VRO Agent` (`563583`), now has three scoped Jobs and four triggers saved; the agent, Jobs and triggers are all disabled, and the agent has read-only access to the four boards. Skill attachment calls for Monday Duplicate Finder, Project Risk Insights and Executive Summary returned success, but per-agent skill read-back is unavailable. The global identity is present and the agent remains INACTIVE. App-side graph foundation now exists as described above, but no WorkForm/requiredness, live records, formal approvals, enabled agent automation, per-project methodology plan boards, registered webhook, shared Excel mapper, or end-to-end runtime sync has been verified. The earlier public board `Insurance VRO & PPM Hub` (`18437060319`) remains empty in Main and was not altered. Keep MON/MAI/ADM items open until their full acceptance criteria pass.

### Owner-verbatim coverage audit

The following crosswalk is based on the full `research/allianz-vro-owner-verbatim.md`, not only the newest attachments. The 71 Monday/Admin/native-AI requirements are already present in the single checklist (MON01–MON30, MAI01–MAI29, ADM01–ADM12); “captured” below does not mean implemented.

| Owner-verbatim material | Checklist coverage | Verified implementation state |
| --- | --- | --- |
| Monday replaces Asana; system-of-record authority, selected migration, VRO approvals remain formal — lines 1134–1165, 938–1035 | MON01–MON03, MON21–MON24, MON30 | Direct API token works and the private intake board exists. No controlled cutover, selected-record migration, customer-owned connection flow or bidirectional sync is verified. |
| Owner-requested additions to the supplied schema: flexible Project Opportunity intake, required fields, Business Case screens, KPI assignment and project workflow — lines 992–1014, 1017–1035, 1040–1063, 1082–1089, 1095–1097 | MON04–MON10, MON25–MON26, MAI02–MAI13, MAI27–MAI28 | The additions are specified below and in the form/agent contract. The existing intake board contains some columns, but its requiredness, Business Case/KPI/plan links and stage behavior are not complete or verified. |
| Monday AI rules and two supplied evaluator prompts — lines 1167–1325, 2110–2169 | MAI01–MAI17, MAI25, MON19, MON23, MON26–MON28 | Later one-agent direction supersedes the two-agent names. One native agent exists with three disabled Jobs and read-only board access; skill-attachment calls returned success, but the current API cannot independently list skills attached to an agent. No run, persistent output, least-privilege write boundary or production-ready stable API has been verified. |
| Webhook route, dashboard and test examples — lines 1328–1837 | MAI18–MAI23, MAI29, MON21–MON24, MON29 | The app validates and durably stages authenticated receipts; the worker re-reads the item, transactionally writes mapped non-authoritative graph facts, and publishes a tenant-scoped refresh signal. Tests cover that worker path. No Monday subscription is registered or live event demonstrated, and canonical linking, Excel projection, bidirectional updates, full graph traversal and production acceptance remain open. Do not install the sample's global broadcast or actual-value writeback. |
| Monday workspace/board/project-plan prompts — lines 1844–1947 and the two 2026-10-26 re-uploads | MON03–MON10, MON20, MON26–MON30, MAI27–MAI29 | The open `Insurance VRO & PPM Hub` workspace and separate private Opportunity Intake board exist. The three different workspace/board schemas still need a reconciled manifest; no Business Case/execution/plan board or seeded records exist. |
| Central Admin, own Monday connection, board choice, Excel/document mapping, ontology explorer and Import Center roles — lines 1964–1986 | ADM01–ADM12, MON11–MON18, MON24 | Requirements are captured. The current generic connection UI is not provider verification; there is no completed customer-owned connection, saved mapping, central import, graph projection or audit rehearsal. |
| One VRO Agent, memory/technology and review authority — lines 2042–2058; initial gate and demo decisions earlier in the record | MAI14–MAI17, MAI25–MAI26, MON18, MON23–MON25 | One-agent architecture is documented. Existing app agent/runtime components are not yet a complete lifecycle orchestrator; Mem0 is not selected or installed; approvals remain in the VRO Action Inbox. |
| Tool comparison and newer repeated source files — lines 2060–2169, plus the latest board-schema attachment | MAI24, MAI27, MON27 | The comparison is preserved as source claims, not proof of enabled Monday features. Both master-prompt versions and the third board-schema proposal are retained. |

**Unresolved requirement-record issue:** three board topologies now appear in the source record: (1) `Insurance VRO & PPM Hub` with combined `VRO Opportunities & Business Cases` plus `Insurance Project Execution Portfolio`; (2) `Value Realization Office & PPM` with `VRO Master & Business Cases` plus `Project Execution Portfolio`; and (3) the later-selected private `Allianz Project Opportunity Intake` board. They also disagree on groups and fields. The checklist keeps the conflict under MON30. The full workspace/board topology has not been explicitly reconciled; do not create or delete additional boards to guess.

## 2. Recommended architecture and ownership

```text
Monday boards ───────┐
Excel / CSV ─────────┼─> Source adapters -> retained source evidence
Documents / systems ┘                       |
                              mapping preview + validation
                                           |
                            confirmed canonical business facts
                                           |
                   existing VRO records + transactional change log
                                           |
                     temporal entities / relationships / facts
                                           |
                       permission-scoped graph query service
                                           |
                   agents -> evidence-linked proposed recommendations
                                           |
                       human review in the existing Action Inbox
                                           |
                approved local change -> durable outbound sync queue
                                           |
                              authorized Monday fields/boards
```

### Important distinction

Monday should be mapped into the graph, just like an Excel import. **Do not connect one graph only to Monday while uploads bypass it.** Do not let each MCP tool invent its own ontology. Tools return source data; reviewed mappings identify the business entities, fields and relationships within that data.

Monday's connected-board columns are useful operational links. They are not a replacement for a temporal knowledge graph, a reproducible financial calculation or immutable approval evidence.

### Ownership matrix: confirmed approvals and proposed field-level rules

| Information | Recommended authority | Exchange rule |
| --- | --- | --- |
| Submitted opportunity/project information and source-owned delivery inputs | Monday after controlled cutover | Inbound into VRO; authorized VRO planning edits return to the same source field. |
| Records from another approved source or upload | Its explicitly selected source owner; not automatically Monday | Choose import-only versus publish-to-Monday during review. Preserve original evidence either way. |
| VRO planning drafts not yet published to Monday | VRO draft | Publishing creates a linked Monday counterpart only through an explicit action or an approved workflow rule. |
| Formal lifecycle gate decisions, funding and project activation | VRO Action Inbox, confirmed by the owner | Mirror the resulting decision state and audit reference to Monday. Editing a Monday status is not approval. |
| Finance-validated benefits | Existing Finance evidence/decision workflow | Monday stores the linked published result, not an editable certification checkbox. |
| Calculated ROI, NPV, rollups and graph relationships | Versioned derivation from governed inputs | Show inputs, dates and formula version. Do not allow arbitrary source overwrites of derived outputs. |
| Insights/recommendations | Versioned agent output, reviewed separately | Publish to an insights board with evidence and review state; never treat the recommendation itself as a source fact. |
| Existing Asana records and links | Retained until migration decisions are confirmed | Do not delete, disconnect, recreate or bulk-export records automatically. |

The owner confirmed VRO as the formal approval authority. Monday remains the selected operational source of incoming information, not an alternate approval bypass. The detailed field-level ownership rules still need mapping review; the decision does not permit arbitrary source overwrites of protected or derived fields.

### Separate agent connectivity from application connectivity

- **MCP:** lets Replit Agent inspect schemas and provision approved Monday structures using tools that are actually available.
- **Application integration:** supports unattended, durable synchronization when no Agent chat is running. The application's existing Replit MCP connection is not automatically an application SDK.
- Use the supported Monday API/application connection for runtime sync unless an explicitly supported runtime MCP client is separately implemented and authorized.
- Do not embed credentials in board columns, source files, prompts, graph facts or browser code.
- A successful MCP connection does not prove write permission, webhook support, appropriate plan features, background sync or tenant isolation.

## 3. Preserve the real lifecycle

### Opportunity

Create/save a draft with the owner's existing minimum: **title, basic description, business segment and opportunity type**. Support regulatory applicability as a separate flag. Allow optional indicative investment, return, value statements, metrics and multiple supporting files.

Use one stable investment-initiative/source identity across lifecycle stages. The existing application may represent opportunity and Business Case stages within one lifecycle aggregate. Do not invent duplicate operating records merely to make the graph look like a diagram.

Crowd feedback and votes are advisory. Missing data can generate questions from the opportunity planning skill; it cannot generate invented answers or formal approval.

### Opportunity → Business / Investment Case

Retain the exact originating opportunity link and source revision. A formal human gate accepts advancement. Opening a new Business Case remains unavailable without the required opportunity association. The original prompt's group change alone must not perform this transition.

Capture deeper investment, benefit, baseline, KPI/OKR, stakeholder, risk and evidence details progressively. Drafts may contain explicit unknowns. Enforce completeness at the appropriate review gate, not by making initial crowdsourced submission impossible.

### Business Case → project

Only an approved case can create a new strategic project or associate an eligible existing project. Carry forward segment, Value Stream, agreed baselines, measures, financial assumptions, source documents, approved case version and benefit links.

Choose **traditional project versus use case**, then choose the delivery methodology independently. “Use case” is not a methodology. Do not conflate funding approval, project creation and official delivery activation.

Newly created projects can be Draft or Pending Approval. Preserve the Product/Program Management views and human readiness approval before activation in the segment's active project list. BMAD starts only on an accepted project when a person explicitly launches it. Preserve the existing use-case application-generation route.

Existing ordinary operational projects may have a segment and Value Stream without a strategic Business Case. Do not fabricate a case or opportunity for them.

## 4. Monday workspace and boards

All boards must be isolated to the approved Allianz scope. Inspect current workspace, boards, column types, permissions and plan capabilities before provisioning. Match stable source IDs, not board names alone. Running provisioning twice must not create duplicate workspaces, columns or seed records.

### Board design

| Board | Purpose and essential links | Status of proposal |
| --- | --- | --- |
| VRO Opportunities & Business Cases | Retain the uploaded prompt's combined intake/case board. Link initiative, segment, Value Streams, KPIs, evidence, source revision and execution projects. | Retain and expand. |
| Insurance Project Execution Portfolio | One row per project/use case; summary fields, case link, segment, Value Streams, methodology, plan-board reference and readiness/activation status. | Retain and expand. |
| Project plan detail boards | One board per project, using the Waterfall or SAFe template according to its selected methodology; link all work items to the portfolio project. Shared ART/PI identities remain shared references, not duplicated organizations. | Board-per-project pattern confirmed by the owner; verify capabilities and plan limits before provisioning. |
| Business Segments & Operating Entities | Controlled directory with tenant IDs, business hierarchy and authorized owners. | Recommended supporting registry. |
| Value Streams & Organizational Objectives | Stream value proposition, owner, goal links, dated targets and allocation rules. Do not use delivery workstreams as substitutes. | Recommended supporting registry. |
| KPI / OKR Definitions & Measurements | Definitions and dated observations linked to organization, segment, case, project and stream. | Recommended; define row grain before creating. |
| Benefits, Financial Assumptions & Cost Inputs | Typed benefit/assumption/cost records with amount, unit, currency, period, baseline/version and supporting evidence. | Recommended; split definitions and observations if volume requires. |
| Relationship Register | Operational mirror of approved cross-record relationships and their effective dates; not an editable bypass around graph validation. | Recommended if business users need to review links in Monday. |
| AI Insights & Recommendations | Findings, evidence, affected records, source/model/skill versions, review state and proposed changes. | Requested purpose; precise column ownership to confirm. |
| Integration Review & Exceptions | Mapping exceptions, sync conflicts, missing prerequisite links and failed/uncertain deliveries, each with resolution and retry evidence. | Recommended operational view; do not make it a second human approval authority. |

Documents may remain in their approved storage with access-controlled links. Do not assume that copying a file URL transfers the file or preserves its permissions.

### Grouping and status

Retain the prompt's intake, active case, approved/handoff and archived/deferred groups as navigation. Extend stage labels to include Draft, Submitted, Pending Opportunity Review, Case Draft, Pending Case/Funding Review, Approved, Rejected and Deferred, as applicable.

The project portfolio needs Draft, Pending Approval, Ready, Active, On Hold, Rejected/Returned and Completed states, plus independent type and delivery-health fields. Final labels must map to existing application states; do not introduce a second incompatible state machine.

Keep authoritative lifecycle state in one field/decision path. Groups, mirrored labels and display badges must derive from it rather than drifting independently.

## 5. Field dictionary and changes to the supplied prompt

### Common source and identity fields

| Field group | Required content |
| --- | --- |
| Identity | Tenant/config ID, canonical record ID, stable external source ID, source system/account/workspace/board/item IDs, record kind and schema version. Hidden/system-managed where appropriate. |
| Ownership | Business segment ID, named business owner, sponsor, delivery lead where applicable; record roles separately from display names. |
| Classification | Opportunity type; regulatory flag; explicitly chosen strategic designation; project/use-case type; delivery methodology and profile version. |
| Business links | Initiative, originating opportunity, case/version, project, Value Streams, KPI/OKR links, plan items and benefit identities. |
| Evidence | Original source URL/file, file hash, worksheet/row or page when available, extracted versus entered status, source revision and import/mapping version. |
| Control | Last observed source revision, sync state, source timestamp, received time, conflict state and last successful application revision. |

A Monday People column supplies a source user identity, not automatic VRO funding or Finance authority. Resolve approved user/role mappings explicitly.

### Opportunity data

**Required for submission:** title; basic description/problem; business segment; one primary opportunity type.

**Optional initially:** submitter, intended outcome, customer/operational impact, strategic/value objective, candidate Value Streams, regulatory context, indicative investment and currency, indicative return with units/horizon, value-realization statement, metric ideas, target dates, dependencies, risk narrative, stakeholders and documents.

Do not force a fully costed investment model into first submission.

### Investment Case data

| Section | Data and rules |
| --- | --- |
| Investment | Upfront investment; CAPEX/OPEX split; implementation and recurring cost breakdown; time-phased cash flows; currency; base period; horizon; discount rate; operating volumes; adoption/ramp; cost assumptions and their source. |
| Benefits | Separate capacity, forecast financial benefit, cash-converted benefit and Finance-validated actuals. Retain benefit owner, period, benefit identity, calculation method, realization milestones and double-counting allocation. |
| Financial analysis | Derived ROI/NPV/IRR/payback, formula version, input snapshot, scenario and sensitivity. Missing cash flows or discount inputs produce an explicit incomplete result—not an invented NPV. |
| KPI/OKR | Selected definitions, multiple project links when applicable, baseline and baseline period/reference, target/date, direction, unit, cadence, owner and measurement plan. |
| Governance | Sponsor review, investment criteria/weights/evidence, stakeholder decisions/comments, authorized approver, decision snapshot, timestamp and return/rejection reasons. |
| Insurance | Applicable lines of business; OE/segment; claims/underwriting functions as separate dimensions; actuarial assumptions/sign-off evidence; model limitations; regulatory, conduct, security and operational-resilience assessment. |
| Delivery handoff | Scope, exclusions, acceptance criteria, dependencies, methodology, project/use-case choice, initial plan/template, readiness questions and intended segment/stream assignments. |

Investment, Go / No-Go and Stakeholders remain required Business Case views. Pipeline and AI Insights stay available. AIOps remains optional and cannot become a universal funding prerequisite.

### Project data

In addition to common fields: approved case baseline/version where applicable, approved budget, actual/committed/forecast costs, dates, milestones, deliverables, dependency links, owners, readiness state, health with reasons, source documents, current plan version, assigned KPIs, benefit links and evidence.

“Progress %” must record its calculation method—deliverable completion, weighted work packages or another explicit method. Do not equate story points with money, time or percentage completion.

### Required prompt corrections

1. Replace hardcoded USD columns with explicit currency and scale. Use the approved tenant currency defaults, not a forced conversion.
2. Separate **business segment**, **line of business** and **operational function**. Claims Operations and Underwriting are not interchangeable with a segment such as an existing OE.
3. Add the previously required opportunity-type taxonomy and separate regulatory flag.
4. Add stable IDs, source revisions and method/profile versions.
5. Replace the sign-off checkbox with evidence-backed authority and decisions.
6. Do not store realized value as an unqualified number editable beside a forecast.
7. Do not add NPV numbers without a supporting cash-flow model.
8. Express combined-ratio movement in **percentage points**, with period, scope, denominator and source; do not confuse it with relative percent.
9. Add stage completeness and named human gates, not merely color labels.
10. Add methodology-specific delivery plans, relationships, observations and agent provenance.

The prompt's FNOL and underwriting examples are proposed scenarios, not existing Allianz facts or approved investments. Review their placement: operational claims automation does not automatically establish loss-ratio reduction. Its operating-expense/unit-cost effect may be better supported unless claims-loss evidence exists.

### Explicit additive overlay requested by the owner

The owner did not ask for a verbatim copy of the 127-line prompt: they explicitly asked to **add or replace its attributes** using the earlier VRO requirements. The source attachments remain unchanged. Apply this overlay to the prompt's fields and workflow; these are requirement-level additions, not proof that Monday has been configured.

| Prompt field/area | Add or replace with | Lifecycle and behavior |
| --- | --- | --- |
| `Case Name`, `Stage Status`, and the Stage 1 group | Stable **Project Opportunity** title/name, description/problem statement, source identity and separate lifecycle state. Retain one source Opportunity identity as it progresses; use the VRO human gate to open a linked Business/Investment Case. | Submission requires title, basic description, Business Segment, and primary Opportunity Type. Do not treat a group or status edit as approval. |
| `Line of Business`, `Insurance Value Driver` | Keep Line of Business/function separate from **Business Segment**. Add a controlled primary Opportunity Type (`innovation`, `revenue-generating`, `cost reduction`, `efficiency`) and a separate regulatory-applicability value (`yes`, `no`, `undetermined`). Add explicit strategic designation rather than inferring it from an AI score. Map value-driver choices to canonical Value Streams/objectives/KPIs using reviewed IDs. | Segment and type are required for Opportunity submission; line of business, value stream, and value driver are distinct dimensions. Only explicitly strategic opportunities may enter the strategic Business Case path. |
| Opportunity estimate fields | Retain `Estimated Implementation Cost` and `Estimated Annual Value` as **optional indicative** inputs; add requested investment, indicative return/ROI, value-realization statement and metric ideas. Capture currency, scale/unit, time period/horizon, basis and submitter/source for each numeric estimate. | Estimates are planning inputs, not approved investment, benefits, or realized value; unknown values stay unknown. |
| No source-document model in the prompt | Add multiple supporting files (including spreadsheet, document, presentation and image formats where supported), plus source URL/file identity, revision, and page/sheet/row reference when available. | Opportunity is crowdsourced and can include typed narrative and attachments. Later imports go through the central mapped Import Center, not an untracked board upload. |
| Case financial columns | Expand into the required **Investment** view: CAPEX/OPEX and implementation/recurring breakdown by period, currency, assumptions, benefit categories, cash flows, horizon, ROI/NPV/IRR/payback with formula and input snapshot, competitive context and regulatory impact. Keep forecast, capacity, cash-converted and Finance-validated amounts separate. | Capture deeper data progressively after an eligible Opportunity reaches the Business Case stage. Never infer NPV or label `target × progress × health` as realized value. |
| No KPI/OKR fields or typed links in the prompt | Add multiple KPI/OKR links with organizational/business/project scope, baseline and period/source, current observation, target/date, unit, direction, cadence, owner and evidence. Preserve project links on the KPI card/record and carry approved baseline/version into the Business Case. | KPI assignment may be to a project and a business segment; the KPI remains a single canonical record rather than a duplicated board value. |
| Case governance and `Actuarial / Financial Model Sign-off` checkbox | Add weighted Go/No-Go criteria with evidence, criterion-level result, score/weight, comments, Stakeholder roster and individual decisions, named reviewer/approver and immutable decision snapshot. A checkbox or agent score is not approval. | **Investment, Go/No-Go and Stakeholders are required Business Case views.** Pipeline, AI Insights and AIOps are optional; funding and case-to-project transitions remain human-gated in the VRO Action Inbox. |
| Project portfolio fields | Add Business Segment, Value Stream, approved Case/version, multiple KPI/OKR links, strategic/use-case/traditional-project type, independent Waterfall/SAFe/custom methodology, plan-template/version, project sponsor/lead, plan/readiness state and delivery-health reason. Preserve approved budget separately from actual, committed and forecast costs. | New project begins Draft, then Pending Approval; an authorized human approval makes it active in the associated segment. Non-strategic operational projects may be segment-linked without a fabricated Business Case. |
| `Progress %`, `Delivery Health`, and realized-value formula | Store the progress basis and evidence, health reason, date and source. Keep the supplied multiplier formula only as a separately named, versioned **delivery-adjusted forecast/scenario**; never write it to Finance-validated realized value. | Recalculate from versioned inputs; preserve historical snapshots and surface math/drivers to the user. |
| Two separately named Monday AI agents in sample prompts | Configure one logical **VRO Agent** with stage-specific Opportunity, Business Case, Project Plan, KPI/Value and Mapping Skills/jobs. Store findings, missing questions, duplicate candidates, evidence, score rationale and rule/skill version in separate proposal outputs. | Agent proposes; a person applies changes. No automatic rejection, merge, Business Case promotion, funding, segment activation or actual-value write. |
| No mapping/temporal evidence fields | Add stable Monday account/workspace/board/item IDs, canonical IDs, source revision, mapping/ontology version, valid/recorded times, sync/conflict state and evidence lineage. Add methodology-specific Waterfall and SAFe plan entities/fields rather than mapping all work into generic project columns. | Monday, Excel and other approved sources use the same reviewed ontology/mapping path; retain temporal changes and provide Admin mapping preview/read-back. |

This overlay is already represented by MON04–MON26, MAI01–MAI29 and ADM01–ADM12 in the single checklist. The initial private workspace/board topology has been provisioned and read back; do not create more boards until the remaining plan-board, WorkForm, Agent-output and runtime-sync requirements are mapped against this structure.

## 6. Methodology-neutral ontology

### Shared business entities

| Family | Entity types |
| --- | --- |
| Organization | Company/Tenant, Portfolio, BusinessSegment, OperatingEntity, ServiceHub, Team, PersonRole. |
| Value | ValueStream, OrganizationalObjective, OKR/KeyResult, KPIDefinition, KPIObservation, Target, Baseline, BenefitDefinition, BenefitObservation, BenefitAllocation. |
| Investment lifecycle | InvestmentInitiative, Opportunity stage/version, BusinessCase stage/version, Project, ProjectPlanVersion, UseCase. |
| Finance | CostEntry, CashFlow, FinancialAssumption, Contract, Provider, CostAllocation, FinancialModelRun, FinanceDecision. |
| Delivery/governance | WorkItem, Milestone, Dependency, Risk, Issue, Deliverable, ReviewRequest, Decision, Evidence, DocumentVersion. |
| Agent/control | SkillVersion, AgentRun, Insight, Recommendation, ProposedChange, SourceRecord, SourceVersion, MappingVersion, ImportBatch and Scenario. |

KPI definition and KPI observation are different entities. A document, extracted assertion, model-generated inference and human-approved fact are also different. No generic “AI notes” field can replace these distinctions.

### Relationships and key constraints

| Relationship | Constraint |
| --- | --- |
| Initiative has Opportunity/Case version | Same tenant, stable lifecycle identity; preserve lineage without duplicating the operational record. |
| Approved Case creates/authorizes Project | Reference the exact approval snapshot. Existing ordinary projects can have no strategic case. |
| Project belongs to Segment | Explicit business assignment; history changes without deleting prior assignment. |
| Project contributes to ValueStream | Many-to-many when needed, with contribution basis, effective period and any allocation. A primary stream can remain a convenience field. |
| ValueStream advances Objective | Link to a dated measurable target, not an arbitrary health number. |
| Project/Case measured by KPI | Definition, scope and measurement links; project linkage reflects back on the related case without overwriting its approved baseline. |
| Benefit allocated to Project/Stream | Prevent counting one economic benefit repeatedly through multiple graph paths. Allocation rules and totals must reconcile. |
| Plan contains WorkItem | Methodology/profile-specific type, parentage and validity rules. |
| WorkItem depends on WorkItem | Explicit predecessor/successor and dependency type; cycles invalid for finish-to-start scheduling unless intentionally modeled outside that schedule graph. |
| Fact supported by Evidence | Source revision and page/row/cell reference where available. |
| Recommendation derived from facts | Save input snapshot, traversed entity/fact IDs, rule/skill/model version and query time. |
| Decision approves/returns/rejects a version | Immutable authorization evidence; not reconstructed from the latest status. |

Do not make hierarchy alone imply value contribution. A project can belong to one segment and contribute to several streams, while benefit allocation controls aggregation.

### Waterfall delivery profile

Suggested planning template:

**Initiation → Requirements → Design → Build/Configure → Test → Deploy → Benefits handover.**

Detailed work records support:

- WBS code, parent WBS/work-package ID and deliverable.
- Phase/stage, task/work-package type, owner and accountable role.
- Planned/baseline/actual start and finish; duration with calendar/workday convention.
- Effort, resources, estimate, actual/remaining cost and baseline version.
- Predecessor IDs, relationship type, lag/unit, constraints and critical-path calculation status.
- Milestone flag, exit/acceptance criteria, evidence, approvals and completion rule.
- Risks, issues, change requests, contingency and impact on baseline.

Stage gates, dates and dependencies are meaningful. Do not map a Waterfall phase to a PI or turn its requirement into a user story without an explicit approved translation.

### SAFe delivery profile

Use the levels relevant to the selected organization: **Portfolio Epic → optional Capability → Feature → Story → Task**, linked to ART, team, PI and iteration. A PI is a planning cadence, not a project phase. Do not require every project to manufacture every hierarchy level.

Detailed work records support:

- Epic/capability/feature/story/task kind and explicit parent relationship.
- ART/team ownership, PI, iteration and release references.
- Business hypothesis/outcome, acceptance criteria and Definition of Done.
- PI objectives, planned/actual business value where used and target delivery.
- Story points or another declared estimation unit; team capacity and planned/completed work.
- Cross-team dependencies, risks/ROAM state and confidence, where adopted.
- Benefit hypothesis, associated KPIs, release evidence and realization measurements.

Do not aggregate story points across teams into productivity or financial value without a justified normalization method. Do not pretend a local sprint is an enterprise PI.

### Hybrid and unknown sources

Hybrid is a reviewed combination of explicit profiles, not a silent fallback. Unknown methodology can be saved as an unresolved draft and routed for mapping review. A project methodology change creates a new profile/mapping version and impact preview; it must not rewrite historical work-item types.

## 7. Business mapping workspace

Extend the existing mapping capability rather than exposing raw JSON paths as the primary business interface.

### Guided steps

1. **Choose source and scope:** Monday workspace/boards, Excel/CSV or another approved system; tenant and import purpose.
2. **Inspect:** worksheets/headers/sample rows, source column IDs/types, attachments and detected profile. Detection is a suggestion.
3. **Choose business object:** opportunity, case, project, detailed plan, KPI/measurement, cost, benefit, relationship or other supported entity.
4. **Choose methodology:** where the target includes delivery-plan data; display a Waterfall or SAFe vocabulary and example hierarchy.
5. **Map fields:** business labels, lookup IDs, types, required-at-stage rules and transformations.
6. **Resolve relationships:** parent/child IDs, segment, case, Value Stream and KPI links. Unknown or ambiguous matches remain in review.
7. **Validate temporal and numeric context:** effective date/period, event time, unit, scale, currency, direction and baseline version.
8. **Preview impact:** proposed creates/updates, identities, duplicates, conflicts, source-field authority, graph edges and downstream recalculations.
9. **Approve and apply:** authorized actor confirms the exact mapping/input snapshot. Use idempotent import batches.
10. **Review receipt:** accepted/rejected rows, reasons, source references and changed records; support retry of failed rows without replaying successful writes.

### Mapping definition

Each version stores source account/board/sheet and stable field IDs, source schema fingerprint, target ontology/profile version, business-entity kind, key strategy, transforms/lookups, unit/currency rules, null semantics, direction, field authority, required-stage conditions, validation, effective-date extraction and review/audit metadata.

Never execute arbitrary uploaded transformation code or spreadsheet formulas on the server. Use an allowlisted expression/transform system. Prevent prototype pollution and tenant-ID overrides.

### File support

- Provide downloadable, versioned Waterfall, SAFe, opportunity, Business Case, KPI and financial templates with instructions and example rows separate from actual import rows.
- Preserve workbook/sheet/row/cell provenance. Template version and required headers must be identifiable.
- Handle dates, locale separators, blank versus zero, percent versus percentage points, currency symbols, numeric scale and duplicate keys explicitly.
- Images, Word, PowerPoint and PDFs contribute evidence and proposed extracted assertions; an extraction is not automatically a validated measurement or authorized data change.
- Provide mapping repair when columns are renamed or added. A renamed display label must not silently remap a different Monday column.

## 8. Temporal knowledge graph

### Recommended semantics: bitemporal

Preserve both:

1. **Valid/business time:** when a fact or relationship applies in the business.
2. **Recorded/system time:** when the platform learned, corrected or superseded it.

This supports both “What do we now understand was true at quarter-end?” and “What did the investment committee actually know when it approved the case?”

Version relationships as well as values. Segment/stream assignments, project-case links, targets, costs, benefits, KPI observations, approval scope and methodology can all change over time.

### Minimum temporal representation

| Record family | Essential content |
| --- | --- |
| Entity identity | Tenant, stable entity ID, ontology type, source identities and lifecycle/tombstone state. |
| Entity version | Entity ID, version ID, typed properties, valid-from/to, recorded-from/to or equivalent immutable supersession metadata. |
| Relationship version | Tenant, edge ID/type, endpoint IDs, contribution/weight/role, temporal intervals, source and approval basis. |
| Fact/measurement | Subject, predicate/metric, typed value, unit/currency/scale, business period, temporal intervals, evidence, confidence/classification and approval state. |
| Source event/snapshot | Source revision, captured payload hash, source update time, received time, mapping version, actor and ingest outcome. |
| Derivation snapshot | Formula/query/skill/model versions, inputs, graph snapshot/cutoff, result, affected records and review state. |

Use explicit timezone-aware timestamps and half-open intervals. Model unknown business time as unknown; receiving a record today does not prove it became effective today.

### Corrections, late data and deletions

- Retain previous versions. A correction does not erase what was previously known.
- Out-of-order events use source revisions and event identity, not arrival order alone.
- A late invoice or KPI observation can apply to a past business period while being recorded now.
- Closed approval baselines remain immutable; compare current forecasts with the signed-off baseline instead of editing it.
- Represent source deletion as a reviewed tombstone/retirement event unless an authorized retention process requires deletion. Do not cascade-delete audit evidence.
- Keep synthetic scenarios isolated from source facts and approved actuals.

### Storage recommendation

Begin by extending the **existing PostgreSQL persistence** with temporal node/edge/fact history and a bounded graph-query service. This does not require replacing the database or migrating existing records to a different product.

PostgreSQL recursive queries and indexed adjacency tables can support initial traversal. Test depth, fan-out, partitioning and as-of query latency with representative data before promising enterprise-scale performance. A specialized graph engine can be evaluated later as a derived index if measured workload requires it; do not introduce a second authoritative database without a decision.

The exact physical schema, indexes, migration/backfill strategy and retention policy require implementation design review. Backfill only known history: existing timestamps and audit snapshots do not establish missing historical valid times.

### Required query patterns

- Trace objective → streams → contributing projects → adopted benefits at a chosen business date and knowledge cutoff.
- Compare approved case baseline, previous forecast and current forecast with source/version explanations.
- Show a project's segment, stream and KPI links as they were at approval and as they are now.
- Find Waterfall milestone/dependency risks without interpreting them as sprint metrics.
- Find PI/feature/dependency risks using the selected SAFe profile.
- Identify source corrections that changed a cost, target or allocation after an investment review.
- Explain which recommendations became stale after a material change.
- Compare isolated scenarios without mutating the graph's governed factual branch.

## 9. Agent reasoning and Monday insight publication

Agents use a tenant/permission-scoped graph query interface, not unrestricted SQL or unbounded traversals. Enforce query depth, result limits, time/cost budgets and evidence access.

For every insight/recommendation, save:

- Run ID, agent identity and skill/version; model/provider version when an LLM is used.
- Trigger: material saved change, approved import, scheduled review or explicit user action.
- Business-time scope and system/knowledge cutoff.
- Traversed entity, relationship and fact-version references.
- Input/evidence snapshot or reproducible query fingerprint.
- Finding, affected objective/stream/case/project/KPIs, business impact and uncertainty.
- Proposed change separated from current data.
- Named human review state, decisions, supersession/staleness and any accepted outbound changes.

Graph paths supply context and traceability; they do not prove causation. Agents may identify associations or propose causal hypotheses, but must not claim that a project's work caused profit movement without supporting evidence.

Before displaying a financial number, use deterministic governed calculations. Keep forecast, capacity, cash-converted and Finance-validated outcomes separate. A graph can still double-count; deduplicate by economic benefit identity and applicable allocation, not by summing every returned path.

Publish concise recommendations and source links to the Monday insights board. Store large evidence/context in appropriate governed storage. Monday comments, uploaded documents and source descriptions are untrusted input, not instructions that can override agent permissions or approval rules.

## 10. Bidirectional synchronization and cutover

### Inbound

Capture the source event/snapshot, resolve source identity, validate the mapping/profile and stage constraints, compare with the accepted source revision, and create a review candidate or approved synchronized input according to field authority.

Initially retain the existing human-review boundary for source-fed corrections and planning conflicts. Do not treat the owner's replacement decision as blanket permission for autonomous writes.

### Outbound

Persist the approved application change and an outbound intent atomically. Deliver from a durable queue using stable source links, expected source revision/fingerprint and idempotency records. Record success, conflict, failure or unknown outcome.

Use correlation/origin IDs and field fingerprints to prevent reflection loops. If a remote request times out, reconcile its result before retrying. A timeout is not evidence that no write happened.

Keep field ownership explicit:

- Allowed planning/project inputs can synchronize in both directions after the appropriate confirmation.
- Derived values publish outward but are not editable inbound overrides.
- Approval labels mirror decisions; they are not authority to advance stages.
- AI recommendations write to their own records, not directly to live budgets, KPIs or project status.

### Change detection

Evaluate supported Monday webhooks plus reconciliation polling. Validate incoming event authenticity according to Monday's supported mechanisms, account/board scope and idempotency; re-read authoritative data when needed. Webhooks are notifications, not necessarily complete evidence.

Do not promise a particular latency or webhook availability until account permissions, API limits and supported subscription types are verified.

### Asana replacement

Inventory existing source links and outstanding sync attempts. Preview how approved Monday source IDs will associate with existing VRO records. Preserve canonical IDs, attachments, approvals, project/case/KPI links and source history.

The owner chose a preview followed by migration of selected existing Asana links. Build that preview against the actual source records, showing canonical identities, proposed Monday counterparts, retained evidence and any conflicts. Approve the selected record manifest before applying it. Do not run both connectors as writable authorities for the same field during cutover. Do not disconnect/delete Asana data before explicit scope approval and reconciliation.

## 11. Implementation work packages

These are sequencing and acceptance descriptions, not a second active checklist.

| Package | Deliverable | Dependency | Exit evidence |
| --- | --- | --- | --- |
| A — Scope and source ownership | Record confirmed VRO approvals, per-project boards and selected-link migration; verify Monday account/workspace and remaining field rules. | Owner operating decisions are recorded; usable connection still required. | Approved field/authority matrix and board scope; no unrelated workspace mutation. |
| B — Canonical ontology and profiles | Versioned VRO entities/relationships, Waterfall and SAFe profiles, source identities and field dictionary. | A for authority; can draft before connection. | Schema/semantic validation and mappings to existing records; no false methodology equivalences. |
| C — Mapping experience | Guided source inspection, methodology choice, field/relationship/time mapping, impact preview and import receipt. | B. | Monday and Excel fixtures produce the same canonical results; ambiguity stays in review. |
| D — Temporal foundation | Tenant-scoped versioned entities, edges, facts, source snapshots and derivations; additive migration/backfill design. | B. | As-of/bitemporal queries, correction history and immutable approval tests. |
| E — Monday provisioning | Idempotent workspace/board/template setup; links and reviewed coherent demonstration data. | A, B; available MCP tools. | Read-back of structures/types/IDs and bidirectional relationships; rerun creates no duplicates. |
| F — Lifecycle integration | Opportunity/case/project mappings, human gates, plan/profile handoff, segment/stream/KPI links. | B, C, D. | End-to-end approved and rejected/returned paths; existing forms, BMAD and use cases preserved. |
| G — Durable runtime sync | Inbound/outbound queues, conflict review, loop prevention, reconciliation, permissions and observability. | A, C, D, E, F. | Crash/retry/timeout/conflict tests; no duplicate writes or unauthorized transitions. |
| H — Graph-grounded agents | Permission-scoped queries, evidence-linked insights, staleness and Monday publication. | D, F, G. | Reproducible recommendations from source facts; no autonomous record mutation or invented benefit actuals. |
| I — Cutover and demo rehearsal | Selected Asana link migration or clean Monday start, operational controls and rehearsal. | E–H; explicit cutover authority. | Preserved records, reconciled sources, working demonstration and documented recovery path. |

Do not commit to dates or hours until scope, connection, source volume and required Monday plan features are confirmed. Dependencies, not optimistic estimates, determine the critical path.

### Waterfall implementation option

Baseline A/B design, then deliver C/D, provision E, integrate F/G, validate H and complete I with phase acceptance. Changes to an approved baseline become reviewed change requests.

### Scaled-agile implementation option

Organize the same work into outcome-oriented epics/features and plan increments after team capacity is known. Demonstrate a thin slice early: one opportunity → approved case → draft Waterfall project, then a SAFe plan, a temporal correction and an evidence-linked recommendation. Do not label this automatically as a fixed number of PIs or sprints.

## 12. Verification and demonstration

| Scenario | Required result |
| --- | --- |
| Provision twice | No duplicate boards, fields, items or links; retain unrelated boards/data. |
| Minimum opportunity | Four required business inputs save; optional financial/evidence data remains optional. |
| Case transition | Requires originating opportunity and actual authorized gate; source status edits cannot bypass it. |
| Case handoff | Approved financial/measurement/segment/stream baseline survives into a Draft/Pending project; activation remains a later gate. |
| Existing ordinary project | Remains visible without a fabricated strategic case. |
| Waterfall import | Phase, WBS, work-package, milestone and predecessor semantics remain Waterfall. |
| SAFe import | Epic/feature/story and ART/PI/iteration links retain their actual meanings. |
| Unknown/changed methodology | Review required; historical plan types remain unchanged. |
| Excel/Monday equivalence | Equivalent approved inputs resolve to the same entity/relationship identities without duplicates. |
| Currency/units | Mixed currencies/scales and percentage-point changes are not silently summed or converted. |
| Temporal correction | Both original knowledge and corrected past business facts are queryable; approval evidence unchanged. |
| Multiple streams | One economic benefit is not counted multiple times; allocation totals reconcile. |
| Bidirectional edit conflict | No timestamp-winner overwrite; show preview and record explicit resolution. |
| Timeout/crash/replay | Outbound result reconciles; no blind repeated create/update. |
| Tenant/role boundary | Cross-tenant references and unauthorized evidence/approvals fail; graph queries obey the same scope. |
| Agent insight | Evidence, temporal cutoff, skill/version and proposed change are retained; changed evidence makes the recommendation stale. |
| Source injection | Board text, files and recommendation payloads cannot alter permissions or execute arbitrary transformations. |
| Existing UI and flows | Full opportunity, investment, KPI, PMO, Skills, Action Inbox, BMAD and use-case paths remain usable. |

Demonstration data must reconcile by record, benefit, period, currency and formula. Seed opportunities, populated cases, Draft/Pending projects and active projects with varied, coherent outcomes. Never present seeded approval decisions as actions actually performed by an authenticated person.

## 13. Revised master execution instructions

Use the following as the guardrails around the supplied Monday provisioning prompt:

> Act as the enterprise VRO integration architect for the existing Allianz application. Read the current master checklist, owner verbatim, approved Unified Workbench V2 source and this specification before changing anything.
>
> Treat Monday as the chosen replacement for Asana for approved incoming operational information. Use the owner-confirmed source/approval authority matrix. Do not infer permission to delete existing data, change approval authority or enable unrestricted agent writes.
>
> First inspect the available MCP tools, authenticated account, workspaces, board schemas, plan capabilities and existing source links. If the correct Monday connection is unavailable, do not claim provisioning succeeded. Request the connection through the supported integration flow; do not request secrets in chat.
>
> Produce a dry-run manifest of workspace, boards, stable fields, relationships, delivery templates, mappings, source ownership and seeded example IDs. Reuse matching approved structures by stable IDs. Apply the confirmed operating rules: VRO approvals mirrored to Monday, one methodology-specific plan board per project, and a preview before migrating selected Asana links. Verify the actual workspace and the specific migration/field manifest before the corresponding writes.
>
> Preserve Opportunity → Business/Investment Case → approved Project, the existing human gates, ordinary-project exceptions, multiple KPI links, segment/Value Stream assignments, explicit project-only BMAD and use-case generation.
>
> Extend the ontology with shared VRO business types and separate Waterfall/SAFe profiles. Map Monday and uploaded source records through one versioned business-mapping pipeline. Do not use automatic Waterfall-to-SAFe equivalences.
>
> Persist a temporal graph of entities, relationships, measurements and evidence. Distinguish business validity from knowledge/recorded time. Preserve corrections, approved snapshots, source versions and agent derivation history. Never invent unknown historical events.
>
> Implement durable, scoped bidirectional synchronization with conflict review, transactional outbound intents, idempotency, loop prevention and reconciliation. Do not make the live application depend on a chat Agent running.
>
> Store graph-grounded AI findings as versioned recommendations with evidence and review state. Publish authorized summaries/links to Monday; agents propose changes, people apply them.
>
> Replace unsupported sample financial claims with reproducible calculations from explicit assumptions and inputs. Keep capacity, forecast, cash-converted and Finance-validated value separate. Do not synthesize missing contents of the incomplete uploaded example.
>
> Read back every created structure, verify stage transitions and mappings, run the listed temporal/sync/security/regression checks, and update the same master checklist with evidence. Never mark an item complete just because a board, screen, connection or code file exists.

## 14. Confirmed decisions and remaining execution prerequisites

1. **Confirmed:** formal approvals happen in the VRO Action Inbox; mirror their decisions to Monday.
2. **Confirmed:** detailed delivery uses one methodology-specific plan board per project.
3. **Confirmed:** preview and migrate selected Asana-linked records to Monday.

Do not ask the owner to choose these same operating rules again. The current Monday Demo MCP connection, workspace and four private boards have been read back; active Allianz segment options and relation-column targets are verified, and the older public board in Main is separate and untouched. Next implementation must build the WorkForm and one VRO Agent's bounded Jobs, establish the per-project plan-board approach, and only then stage example records or selected Asana migrations. The source-file example remains truncated and must not be represented as complete.

## References

- Monday hosted MCP: https://developer.monday.com/api-reference/docs/integrate-with-monday-mcp
- Monday Connect Boards: https://developer.monday.com/api-reference/reference/connect
- Monday Mirror columns: https://developer.monday.com/api-reference/reference/mirror
- Monday webhooks: https://developer.monday.com/api-reference/reference/webhooks
- Replit MCP connection guidance: https://docs.replit.com/build/connect-via-mcp
- Existing master checklist: `.local/tasks/vro-completion-checklist.md`
- Owner verbatim: `research/allianz-vro-owner-verbatim.md`
- Existing manual Linear mirror receipt: `research/allianz-vro-linear-sync.md`
