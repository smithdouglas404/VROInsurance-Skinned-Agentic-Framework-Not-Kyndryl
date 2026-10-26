# Allianz VRO — Session handoff

**Purpose:** definitive starting point for the next working session. Read this file before making changes. Continue from the existing Allianz VRO application and the linked Linear project; do not start over, replace the design, or create a competing checklist.

**Current scope status — verified 2026-10-26:** the 371-row master checklist, owner-verbatim record, and Monday source files are in the dedicated Linear project; the checklist has 299 checked and 72 open rows, while the project has 20 implementation issues (the 371 rows are not 371 separate issues). The latest source builds successfully and the local Monday challenge returns the required JSON. The public deployment still returns HTML for that route, so no production webhook has been registered or demonstrated. Monday Demo has four private boards and three opportunity drafts; its single VRO Agent and three jobs are active/enabled, but the intake/case recommendation outputs remain blank and board access does not yet prove write behavior. Do not call the Monday flow complete.

## 0. What is already in the app, and what still differs

Do **not** report that V2 has not been brought into the app. A current screenshot
of the running `/dashboard` confirms that it already renders the Value
Realization cockpit: accordion navigation with Overview/Create Opportunity/
Create Business Case/Explore Portfolio, portfolio and lifecycle counts, and
linked value-stream cards. This existing interface and its mapped data flows
are part of the work. Do not discard or rebuild them.

- Route/component map confirmed: `/dashboard` renders `client/src/pages/dashboard.tsx`;
  `/value-office` separately renders `client/src/pages/ValueOfficeWorkspace.tsx`,
  titled “Unified Workbench” with a lifecycle rail. They are distinct routes
  and views.
- The approved `artifacts/mockup-sandbox/src/components/mockups/allianz-value-journey/ConnectedJourney.tsx`
  is a mockup-sandbox source, not itself the live React component. Do not equate
  “the app does not import the mockup component” with “none of its UI or business
  flows have been implemented”; inspect and compare the existing real screens
  and handlers before concluding what is absent.

There is still a design/route reconciliation to finish: compare actual `/dashboard`
and `/value-office` behavior with the approved canvas, identify specific
remaining differences, and integrate the agreed unified experience without
throwing away existing logic. In the visual check `/value-office` temporarily
showed zero stream and project counts with “Loading tenant records…”; server
requests for its data returned successfully. Recheck the settled page/data state
before changing the entry route. Do not use a blind redirect as a substitute
for integration and data verification.

## 1. Read these sources first

1. **The single active local checklist:** `.local/tasks/vro-completion-checklist.md` — **371 unique requirement rows, 299 historically checked, 72 open**. The 299 checked entries are historical checklist state, not a new audit proving every item works today. Keep all 371 rows in this same file; do not create a replacement list or mark items complete without evidence.
2. **The current project brief and issue links:** this `handoff.md`.
3. **Owner's verbatim wording and original references:** `research/allianz-vro-owner-verbatim.md`. It includes the six Monday feature/reference text files, the separate Monday master prompt with its original truncated ending, the user's confirmed form selections, and source-image references. This working conversation record is **not** a certified export of inaccessible chat or canvas history.
4. **Detailed Monday plan:** `research/monday-vro-temporal-graph-plan.md`.
5. **Native Monday AI rules/features:** `research/monday-native-ai-features-rules.md`.
6. **Admin/import/mapping requirements:** `research/vro-admin-data-connections-and-mapping.md`.
7. **Linear history and synchronization status:** `research/allianz-vro-linear-sync.md`.
8. **Approved V2 implementation source:** attached source pack/design document and the existing Allianz V2 mockup. Preserve the approved Allianz-light design and existing workflow.

Linear's native documents and issues are linked below; the markdown in this project is the source for precise text. Automatic Linear sync is disabled. Keep the local master and verbatim source synchronized with any future authorized Linear update.

## 2. Project and implementation state

The current dedicated Linear project is **Allianz VRO — Unified Workbench**:

- [Open the dedicated project](https://linear.app/smithfamilyusa/project/allianz-vro-unified-workbench-b1ec0e6d4522)
- All of the scoped Linear issues below were created or updated **inside that project only**. Preserve separate Linear projects; do not move Allianz work to Agentic PPM, Strategic, or Capability and Disruption Innovation.
- A current Linear read-back confirmed the dedicated project and the Monday feature issues are in this project. The latest checklist and owner-verbatim documents were saved and read back. The combined local master exceeded Linear's 250,000-character document limit, so a concise current WorkForms/code addendum was saved into the existing Linear master instead; do not claim the entire 475 KB local master was uploaded as one document.
- Later metadata-only destination checks found the dedicated parent/issues/docs in the intended project. The Admin specification's parent/feature links were saved with append-only issue links. Do not overwrite existing issue descriptions or status just to synchronize a link.

### Existing approved V2 Workbench issues — all Todo

- Parent [INN-389 — Implement approved V2 Unified Workbench and connected VRO screens](https://linear.app/smithfamilyusa/issue/INN-389/implement-approved-v2-unified-workbench-and-connected-vro-screens)
- [INN-390 — Lead the cockpit with portfolio value and target metrics](https://linear.app/smithfamilyusa/issue/INN-390/lead-the-cockpit-with-portfolio-value-and-target-metrics)
- [INN-391 — Trace value-stream targets to contributing projects](https://linear.app/smithfamilyusa/issue/INN-391/trace-value-stream-targets-to-contributing-projects)
- [INN-392 — Preserve V2 lifecycle and enforce opportunity-first case creation](https://linear.app/smithfamilyusa/issue/INN-392/preserve-v2-lifecycle-and-enforce-opportunity-first-case-creation)
- [INN-393 — Apply V2 design to all connected VRO screens](https://linear.app/smithfamilyusa/issue/INN-393/apply-v2-design-to-all-connected-vro-screens)
- [INN-394 — Explain portfolio numbers with source math and contributors](https://linear.app/smithfamilyusa/issue/INN-394/explain-portfolio-numbers-with-source-math-and-contributors)
- [INN-395 — Persist configurable widgets and the eligible top-three project list](https://linear.app/smithfamilyusa/issue/INN-395/persist-configurable-widgets-and-the-eligible-top-three-project-list)
- [INN-396 — Verify lifecycle, KPI, BMAD, use-case and approval workflows](https://linear.app/smithfamilyusa/issue/INN-396/verify-lifecycle-kpi-bmad-use-case-and-approval-workflows)
- [INN-397 — Verify integrated screens on desktop and mobile](https://linear.app/smithfamilyusa/issue/INN-397/verify-integrated-screens-on-desktop-and-mobile)

### Monday, native AI and Admin issues — all Todo

Parent [INN-398 — Replace Asana with Monday and govern native AI through VRO](https://linear.app/smithfamilyusa/issue/INN-398/replace-asana-with-monday-and-govern-native-ai-through-vro). It covers MON01–MON30, MAI01–MAI29 and ADM01–ADM12: **71 requirements**, mapped across these same ten feature issues:

| Feature | Linear issue | Checklist scope |
| --- | --- | --- |
| F01 — Preserve project meaning when mapping Monday and uploaded plans | [INN-399](https://linear.app/smithfamilyusa/issue/INN-399/preserve-project-meaning-when-mapping-monday-and-uploaded-plans) | MON03, MON07–MON10, MON14 |
| F02 — Let people preview how Monday and uploaded data map into VRO | [INN-400](https://linear.app/smithfamilyusa/issue/INN-400/let-people-preview-how-monday-and-uploaded-data-map-into-vro) | MON04–MON06, MON11–MON13, MON26–MON27, ADM05–ADM08 |
| F03 — Explain recommendations using historical data and rule versions | [INN-401](https://linear.app/smithfamilyusa/issue/INN-401/explain-recommendations-using-historical-data-and-rule-versions) | MON15–MON18, MAI16, ADM09 |
| F04 — Set up the correct Monday boards and project plan structure | [INN-402](https://linear.app/smithfamilyusa/issue/INN-402/set-up-the-correct-monday-boards-and-project-plan-structure) | MON02, MON20, MON30, MAI01, MAI27, MAI29, ADM01–ADM04 |
| F05 — Qualify opportunities in Monday without bypassing human review | [INN-403](https://linear.app/smithfamilyusa/issue/INN-403/qualify-opportunities-in-monday-without-bypassing-human-review) | MAI02–MAI06, MAI25, MAI27 |
| F06 — Review case assumptions and delivery risk without inventing realized savings | [INN-404](https://linear.app/smithfamilyusa/issue/INN-404/review-case-assumptions-and-delivery-risk-without-inventing-realized) | MON19, MAI07–MAI13, MAI25, MAI28 |
| F07 — Keep Monday agent rules controlled, reviewable and cost-aware | [INN-405](https://linear.app/smithfamilyusa/issue/INN-405/keep-monday-agent-rules-controlled-reviewable-and-cost-aware) | MON23, MAI14–MAI17, MAI25–MAI26, ADM11 |
| F08 — Exchange Monday changes securely without lost or repeated updates | [INN-406](https://linear.app/smithfamilyusa/issue/INN-406/exchange-monday-changes-securely-without-lost-or-repeated-updates) | MON21–MON22, MON24, MAI18–MAI21, MAI29, ADM10 |
| F09 — Refresh the existing Workbench with the right committed record changes | [INN-407](https://linear.app/smithfamilyusa/issue/INN-407/refresh-the-existing-workbench-with-the-right-committed-record-changes) | MON25, MAI21–MAI22 |
| F10 — Rehearse selected migration and prove the full Monday-to-VRO flow | [INN-408](https://linear.app/smithfamilyusa/issue/INN-408/rehearse-selected-migration-and-prove-the-full-monday-to-vro-flow) | MON01, MON28–MON29, MAI23–MAI24, MAI27–MAI29, ADM12 |

Linear documents in the dedicated project:

- [Current master checklist — 371 requirements](https://linear.app/smithfamilyusa/document/allianz-vro-master-implementation-checklist-371-requirements-8290723f653b)
- [Owner verbatim requirements and original images](https://linear.app/smithfamilyusa/document/allianz-vro-owner-verbatim-requirements-and-images-9a2260260bd2)
- [Latest V2 design source and handoff files](https://linear.app/smithfamilyusa/document/allianz-vro-latest-v2-design-source-and-handoff-files-adc7c90f21e8)
- [Monday integration, ontology and temporal-graph plan](https://linear.app/smithfamilyusa/document/allianz-vro-monday-replacement-ontology-and-temporal-graph-5e77c6e57a3d)
- [Master requirements and business rules, with Monday WorkForms/API addendum](https://linear.app/smithfamilyusa/document/allianz-vro-master-requirements-and-business-rules-812b0a1ab6e6)
- [Admin connections, imports and ontology mapping](https://linear.app/smithfamilyusa/document/allianz-vro-admin-connections-imports-and-ontology-mapping-a05b0af902b7)
- [Original design-image gallery](https://linear.app/smithfamilyusa/document/allianz-vro-original-design-images-fbbde8a82393)
- The local Markdown master is 475 KB and cannot be uploaded as one Linear document because Linear caps document content at 250,000 characters. Its latest Monday API details are in the existing Linear master addendum; the complete 371-row checklist and owner verbatim are separate read-back-verified docs in the same project. INN-393 remains the UI acceptance issue; `/dashboard` renders `AllianzValueHome`, and `/value-office` is separate.

### Monday current state and source reconciliation — 2026-10-26

- The latest Monday master prompt is the **127-line** `attached_assets/Pasted-Act-as-an-Enterprise-Solutions-Architect-specializing-i_1792990837877.txt`; it extends the earlier 99-line copy by completing Item C and adding two project examples, links and a sample progress/health calculation. The 47-line board-schema attachment and both later duplicate uploads remain preserved. Sample values/formula do not override VRO approval or Finance rules. The current consolidated execution prompt is `research/monday-vro-consolidated-execution-prompt.md`.
- The owner specified **one logical VRO Agent**. Opportunity triage, Business/Investment Case review, project readiness, KPI/value monitoring and mapping belong under that identity as separate Skills/Jobs—not as separate domain agents.
- The **open** `Insurance VRO & PPM Hub` workspace (`18183229`) is verified through Monday Demo MCP. Four **private** boards were provisioned and read back there: `Allianz Project Opportunity Intake` (`18437064618`), `VRO Opportunities & Business Cases` (`18437063600`), `Insurance Project Execution Portfolio` (`18437063693`), and `VRO KPI & Value Metrics` (`18437064059`). The boards have the requested lifecycle groups and intake, case, project, KPI/value, segment, Value Stream, methodology/template and evidence fields. Relation columns cover Intake ↔ VRO record, Case ↔ Project, Case/Project ↔ KPI, KPI ↔ Direct/Indicative projects, and parent KPI/driver links. Three authorized draft opportunities now exist on the intake board; the other three boards remain empty, and no approval or project was fabricated.
- A separate, earlier board `Insurance VRO & PPM Hub` (`18437060319`) is **public in Main**, empty, and not the private intake board. It remains untouched. Do not describe it as private or delete/archive it without the owner's explicit confirmation.
- **This is still partial setup, not completion of the checklist.** No WorkForm or required-field enforcement, Business Case/project/KPI records, per-project Waterfall/SAFe plan boards, registered production webhook, central staged Excel-to-graph import, or runtime two-way VRO sync has been acceptance-tested. The app has an append-only, tenant-scoped graph foundation and a Monday-worker projection for saved modeled-value/evaluation-note mappings. It creates source-record nodes and only links to canonical VRO entities when an explicit item link exists; the Admin mapper does not yet configure those links. The Import Center server routes are mounted, but there is no complete Import Center UI or end-to-end Excel mapping flow.
- **Native Monday AI status — 2026-10-26:** one agent, `Allianz VRO Agent` (`563583`), is read back as ACTIVE; its Opportunity, Business Case and project-health Jobs and four triggers are enabled. Three opportunity drafts were created on the private intake board: `Claims document intake and triage` (`13383652858`), `Underwriting submission completeness` (`13383658625`), and `Shared-service request routing` (`13383676183`). Their `Agent Findings / Evidence` and `Initial Strategic Score` fields were still blank on item read-back, so an agent run/write has not been demonstrated. Knowledge access reads back as READ for Intake, Business Case and KPI, and READ_WRITE for Project; do not infer that the enabled job can write its recommendation fields. The agent instructions prohibit changes to lifecycle approvals, status, source inputs and Finance-validated actuals.
- **Monday IDs for continuation:** Job IDs are `86759d62-e45a-4dbc-bc1d-cbab0f29fa17` (Opportunity), `57155d1d-0c44-4581-8f3e-98c9858aedd1` (Business Case), and `a28b66b8-f05b-4797-aa2c-574e1808eac6` (project health). Trigger IDs are `f4ef3422-b577-4874-b6db-a7e01e231490`, `83c5a873-8f5e-4cbb-a5a7-9acb0c92d50f`, `41633371-db07-4bfb-be9c-c7287195aeb9`, and `e79eac6d-2c6d-4fb4-a5ad-8c6c3926c0f0`. All currently read back as enabled; no completed agent run is evidenced.
- The documented `create_form` helper creates its own response board. Do not use it as if it attaches a form to the existing intake board; verify supported WorkForms/API behavior and the submission-to-board mapping before activation.
- `server/mondayClient.ts::syncBoard()` remains the generic board-to-project importer, not the governed opportunity/case lifecycle. The authenticated webhook worker re-reads the source item, applies saved board/column mappings, transactionally records mapped observations and graph facts, then publishes a tenant-scoped UI refresh. `/api/vro-portfolio/graph` and the Admin graph inspector expose persisted entities, facts and relationships. `npm run check` and `npm run build` pass; the app was restarted and `POST /api/monday-webhook` returned HTTP 200 with `application/json` and the exact challenge on the development URL. The same POST to the public deployment still returns the app's HTML, so the production build is stale and no webhook subscription is registered. The full test command timed out at five minutes; the focused Monday webhook/WorkForms suite passed all 13 tests. Excel still lacks a shared central mapper/staging-to-graph flow; the existing workbook tools remain separate.
- MON04, MAI02, MAI27–MAI29, MON01–MON30 and ADM01–ADM12 remain **open**; the single #174 checklist now records the board IDs and partial field/relationship evidence. Topology provisioning is no longer an open question; per-project plans, forms, agent jobs, mapping, migration, graph projection and runtime sync remain unbuilt or unverified.

## 3. Non-negotiable product and workflow decisions

### Unified Workbench and value realization

- Keep the Allianz-light, V2 Unified Workbench and use its approved visual language across connected screens. Do not replace it with the supplied dark, fixture-filled React example or another disconnected set of redesigns.
- Avoid unnecessary internal labels such as “demo operating target”; use accurate business labels. Never present invented scenarios as reported Allianz results or Finance-validated actuals.
- The first screen is a configurable **portfolio value-realization cockpit**: core value/financial/organizational metrics and target attainment, value-stream targets and their contributing projects, eligible Draft/Pending Approval project starts, lifecycle, and grounded AI insights.
- Show the source mathematics, period, units, evidence and project contributors when drilling into a metric. Do not use unexplained or fabricated summary percentages.
- Preserve the reference connected lifecycle visual. A Value Stream is a strategy/value proposition, **not** a Business Case → Project stack. Keep the explicit Opportunity → Business Case/Investment Case → Project path under its appropriate investment context.
- Value streams may represent efficiency, cost reduction, growth/revenue or innovation. Their achievement should be explained by their targets, aligned KPIs/metrics and linked contributing projects.

### Opportunity → Case → Project

- Preserve the real workflow and data: crowdsourced opportunity → Business/Investment Case → approved project.
- An initial opportunity requires **title, description, business segment and opportunity type**. Indicative investment/benefit/ROI and attachments can be progressive/optional, unless an explicitly defined later gate makes more detail required.
- A new Business Case must originate from an eligible opportunity. Required investment, Go/No-Go and stakeholder parts of the approved case design are not optional.
- Keep lifecycle labels (Draft, Pending Approval, Rejected, Approved, Active, use case) distinct from evaluator/readiness suggestions.
- Formal sponsor review and the appropriate funding authority operate through the existing VRO Action Inbox. Mirror a final decision to Monday. Preserve role/separation rules in the canonical app requirements.
- Preserve the owner’s later explicit **demo-only** decision: development-only demo personas, and a company Admin may approve funding on the same case. Do not silently carry forward the earlier “different Admin from sponsor” rule for this demo flow, or use this demo setting to weaken production controls.
- After a Case is accepted, project setup asks traditional project versus use case. Approved projects remain Draft/Pending and outside the active segment until the proper human approval/readiness gate. Do not expose an unapproved project as active.
- Preserve BMAD as an explicitly launched post-acceptance project process. For a use case, the requested generation action must stay within the reviewed V0/Replit flow and its source, URL, ownership and environment boundaries.
- Program Management is the project-manager view of Draft, Pending, Rejected, use-case and Active records; make all-project browsing/filtering distinct from the pending-only management view.
- Projects map to their business segment and may link multiple appropriate KPIs.

### KPI and value-driver requirements

- Preserve the current KPI menu and reference card design. Distinguish organization/business KPIs from project-level KPIs.
- Show contributing projects on KPI cards. Project references are links with useful hover detail; clicking should navigate appropriately, not replace the KPI card with a project list.
- Keep uploaded and manually entered KPI flows; preserve templates, units, baseline/current/target/direction/period/source and change history.
- A newly linked KPI may update its associated case view where required, but never invent historical baselines or realized outcomes.
- VRO value objectives: Financial Benefit Delivery; Business Case Governance; Operational Quality Oversight; AI & Digital Technology ROI; Group Strategy Alignment.
- Maintain Value Driver Tree and financial lineage when available. Keep forecast, capacity, cash-converted and Finance-validated realized value separate; no AI recommendation changes a signed or validated actual.

## 4. Monday, AI, connections and data governance

### Confirmed owner choices — do not ask again

- **Monday replaces Asana** as the intended operational system of record.
- **VRO Action Inbox** is the formal approval authority; mirror decisions to Monday.
- Use **one methodology-specific detailed plan board per project**.
- **Preview and migrate selected** Asana-linked records. No bulk/deleting cutover.
- Map Monday/MCP, documents and Excel to the **existing shared business ontology and temporal graph**. Preserve Waterfall versus SAFe semantics.
- Use native Monday AI for progressive pre-validation, triage, evidence-linked questions, suggestions and summaries; the VRO remains authoritative for validation, lifecycle, approval and financial facts.
- **Admins manage connections and approved mappings; admins and authorized editors submit files through the central Import Center using approved mappings and the existing review process.** This role choice has been saved to the master, verbatim record and Linear issue INN-405. It is not yet runtime-implemented.

### Admin experience requested — requirements, not a delivered screen

One coherent Admin experience should contain:

1. **MCP & Data Connections:** real verified state, transport, company/account/workspace/selected boards, granted scope, last verification, sync health, test/reconnect/disconnect.
2. **Central Import Center:** all new portfolio, opportunity, Business Case and project document/workbook intake, with existing upload entry points routing to the central flow.
3. **Saved Mappings:** inspect/preview, create/review/save/reload/version and re-use tenant/source/schema/methodology-specific field and relationship mappings.
4. **Ontology & Lineage:** clickable definitions and actual mapped records; inspect source columns/files/rows, mappings/transforms, destination entities/relationships, evidence, exceptions and time history.
5. **Runs & Audit:** actual validation, ingestion, sync, quarantined records, counts/errors and graph-projection results. Display only recorded facts, not seeded badges or mock data.

Save a mapping separately from applying its data. Preview create/update/unchanged/rejected changes, verify keys and relationships, apply with authorization, preserve source and canonical history and distinguish staged/validated/applied/graph-pending/graph-projected/failed. Re-import must not duplicate records. Disconnect stops the app's connection/jobs without deleting boards, business data, documents, mappings or graph history.

**Known implementation gap to tackle early:** current `server/routes.ts` generic source-system `/connect` endpoint accepts credential presence and sets `connected` without actually proving provider access. Never show that as verified Monday. Inspect existing tenant/role guards and implement genuine secure connection verification before customer-facing connection claims. Existing relevant code: `client/src/pages/MCPConfigPage.tsx`, `client/src/pages/ProjectIngestionPage.tsx`, `client/src/App.tsx`, and the integration/ingestion routes in `server/routes.ts`.

An AI/chat MCP connection, an app's user-authorized Monday account, specific customer boards, OAuth permissions and continuous runtime health are **separate**. Current inspected integration catalog showed Linear MCP ready and Monday API in `connect` state; a ready Monday MCP and verified application-owned customer Monday connection were not established. Do not claim boards or Monday jobs have been created.

### Native Monday AI guardrails

- Reuse the existing skill/rule authoring, versioning and review approach. Do not build a duplicate Skills Library or treat arbitrary prompts as a security boundary.
- Native opportunity agent: completeness, progressive follow-up, evidence-grounded suggested score and candidate duplicate list. Duplicate suggestions do not auto-reject, merge or delete; score/readiness does not promote to Case.
- Native Case agent: type/unit/period/cash-flow/baseline/KPI checks; grounded summaries; explainable risk and specialist review suggestions; no final Finance/Actuarial approval.
- Supplied 85% similarity, 10× ROI, 2 percentage-point threshold and health factors are **examples, not adopted actuarial/business policy**. Version and approve real thresholds before enabling them.
- `Target × Progress × Health` is, at best, an explicitly identified **forecast scenario**. It is not realized benefit or a Finance-validated amount.
- Budget-burn alerts require defined denominators, units and a gap-versus-ratio interpretation.
- Monday UI-created agents may activate during onboarding; the documented Agent GraphQL path leaves agents inactive but most mutations require unstable `API-Version: dev` as of 2026-10-25. Use the Agent Builder UI initially unless stable API support is verified. Limit access, inspect triggers/permissions, and never infer an agent is connected because the app has an AI skill.
- Preserve the six Monday feature/reference attachments and the separate Monday master prompt verbatim. Their sample webhook, dashboard and test source is **not production-ready evidence**; it has unverified input, global socket broadcast, hardcoded financial values, misleading “realized” calculations and success-on-any-HTTP-response tests. Correct these rather than installing blindly.

### Secure data flow

Authenticated notification → durable deduplicated event → authorized source re-read → typed validation and ontology/methodology mapping → review/apply → temporal graph/outbox → permission-scoped client invalidation/refetch after commit.

Webhook challenges prove endpoint control, not authenticity of future source events. Authenticate for the actual webhook type; do not trust sender-controlled board/user/item IDs as authorization; do not convert missing/null/invalid numbers to zero; do not broadcast payloads globally. Protect cross-company sources and never use workspace agents' user-specific credentials as customer app credentials.

## 5. Canonical data, memory and workspace boundaries

- Existing implementation was inspected in `shared/schema.ts`, `shared/businessCaseLifecycle.ts`, `server/aiIngestion.ts`, `server/syncEngine.ts`, `shared/vroPortfolio.ts`, `shared/valueOperations.ts` and existing KPI/Asana helpers. The current project already has useful cases, projects, KPIs, sources, field mappings, ingestion jobs, synchronization/audit structures and skills.
- Reuse existing business records, IDs, schema and approved authorization. Expand/migrate only through reviewed compatibility steps.
- Existing generic mappings such as Waterfall phase → PI or workstream → Value Stream are not safe defaults. Detect methodology, then preview explicit versioned mappings; ask when ambiguous.
- Current existing generic sync has timestamp/newest-wins behavior. Do not let it overwrite approved financials, protected fields, signed decisions or methodology without review.
- Review `.agents/memory/MEMORY.md` and the linked Monday/ontology and task-status memory before altering durable rules.
- Do not reset the working tree or delete user-authored assets. The last observed working tree included an existing modification to `.agents/agent_assets_metadata.toml` plus the active documentation changes. Recheck `git status --short` before editing.
- No application source-code change has been made as part of the recent Monday/Admin requirements and handoff documentation updates. For the latest available run, the app workflow is running, `npm run check`/TypeScript completed successfully, and tests report **1,488 total, 1,479 passed, 0 failed, 9 skipped**. Browser screenshots of `/dashboard` and `/value-office` loaded with no browser-console errors. This validates the existing running app, not completion of the V2 integration; note the specific route/data-loading discrepancy above.

## 6. Next-session work sequence

1. Start here, recheck the local canonical 371-row list, current Linear issue metadata, working tree and integration states. Preserve all prior decisions; do not spend time reconstructing the entire conversation again.
2. Continue with **INN-402 / ADM01–ADM04**: inspect current admin/integration routes, replace the false generic “connected” signal with provider-verified customer connection state, honor company and role authorization, connect/disconnect safely and list the customer's actual available boards. Do not configure Monday boards until the actual company authorization, account and selected board manifest are confirmed.
3. In parallel with code analysis, build the central Admin UI in the existing approved Allianz V2 design. Cover connection status, Import Center, mappings, ontology/lineage, jobs and exceptions without introducing a new visual system or fake success values. Preserve existing screens and functionality.
4. Finish **INN-400 / ADM05–ADM08**: persistent source-scoped mapping drafts/approved versions, shared file/Monday mapper, preview, validation, apply and graph state. Enforce the confirmed editor/admin roles and existing review gates.
5. Continue **INN-401 / INN-406 / ADM09–ADM10**: inspect clickable ontology, provenance, temporal and permission-scoped lineage, graph projection status and source reconciliation.
6. Integrate verified native Monday opportunities/cases/agents under **INN-403–INN-405**. Do not mutate protected stages or financial actuals. Confirm execution and access in the actual Monday account; an instruction document alone is not agent installation.
7. Complete **INN-389–INN-397** against the approved V2 screens: value cockpit, mathematics, targets, project top three, business cases, KPI/Program Management, opportunity→case→project gates, shared use-case and BMAD flows, widget persistence, responsive screens and end-to-end tests.
8. Rehearse **INN-408** with real authorized scope, two company/board contexts, repeated imports, reconnect/disconnect, permission denials, audit and temporal graph history. Attach evidence; only close issues/master rows after every relevant acceptance test passes.
9. Keep the dedicated Linear issue/documents synchronized manually; automatic sync remains disabled. Current read-back verified the checklist, owner verbatim, master addendum and affected feature issues in the correct project. Linear rejected the full 475 KB local master because document content is limited to 250,000 characters; keep its full requirements in the checklist and owner-verbatim docs, and the readable master addendum in Linear. If a future read triggers a security warning, explain it rather than trying to bypass it.

## 7. Current verified snapshot

- One master: **371 unique rows, 299 historically checked, 72 open**.
- New Monday/Admin scopes: MON01–MON30, MAI01–MAI29, ADM01–ADM12; all remain open. All 71 map to the ten existing feature issues.
- Native AI specifications contain 30 enumerated business rules; an additional Admin specification contains flow, role policy, source-verification gap and acceptance rehearsal.
- All six Monday feature/reference source transcriptions match their uploaded `.txt` files; the earlier Monday master prompt is preserved separately. The latest tool-comparison upload is prose, not code, and is recorded verbatim.
- Local Markdown fences and checklist counts passed validation. This does **not** establish Linear's remote document content or application-feature completion.
- The current 371-row Linear checklist, owner-verbatim record, master API addendum and affected issues were read back from the dedicated Linear project. No Monday customer source was written.
- No Monday customer source was authorized/verified; no customer board, agent, project or webhook is claimed provisioned.
- No new Admin UI, genuine provider OAuth flow or mapper is claimed shipped.

**Instruction to the next agent:** be precise about what is open, inspect before editing, continue in this existing project, double-check issue scope and data security, and make concrete code progress. Do not report only that you are “reviewing context.”
