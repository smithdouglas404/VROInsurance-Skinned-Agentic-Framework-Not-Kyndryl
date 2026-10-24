# Allianz VRO — integrated experience and implementation coverage

Original contract date: 2026-10-20. Updated: 2026-10-24.

**This is an implementation interpretation, not a verbatim transcript.** The source record is [allianz-vro-owner-verbatim.md](allianz-vro-owner-verbatim.md), with original images and uploaded documents. Later owner clarifications take precedence.

**Owner correction — V43:** Independent agents, generated data/project changes, changes to approved opportunities, consequential simulation and a visible actionable HITL inbox are mandatory scope. The empty activity-history view does not satisfy that requirement. Read [allianz-vro-agent-instructions.md](allianz-vro-agent-instructions.md) for work packages T01–T15 and decision register Q01–Q11. No unresolved business, automation or design choice may be silently assumed.

**Confirmed answers — V44:** Main screen: Value Streams with a compact value summary. Human review: one Action Inbox with approval and oversight tabs. Agent changes: no radio selection supplied; exact comment “agree fileds and proposed changes.” Specific writable fields, limits and proposal/approval boundaries remain unresolved.

**Further correction — V45:** Keep the Opportunities, Business Cases and Linked Projects summary above the streams. Name the section Value Streams, preserve click-to-expand stream accordions and retain actual linked-record logic during the production build. The prototype is a functional source, not only a screenshot reference.

**Visual/framework preservation — V46:** Keep original square Business Case widgets, colors, tabs and detail layout. The main-page direction is acceptable; do not impose another palette. Preserve the existing application's agentic framework and dynamic data behavior while changing flows. Update the same handoff with the exact later wording. This is work package T16, not permission to rebuild the app from scratch.

**Logical integration/readability — V47:** The owner requires passed data and retained dynamic functionality, not screens alone. The agent instructions now include a stage-by-stage logical data contract and a baseline/reuse/bind/connect/regression/acceptance sequence. Some prototype typography was genuinely smaller than the source; inspect rendered sizes and canvas scaling separately. T17 is explicit acceptance scope.

**Owner clarification — V75:** A Project Opportunity has one primary type (innovation, revenue-generating, cost reduction or efficiency) and a separate regulatory flag; requested investment, indicative return and value measures remain optional at first submission. Preserve the existing Business Case widget presentation. Investment, Go / No-Go and Stakeholders are required review tabs; AIOps is optional and must not gate funding approval. See the verbatim wording and six linked images in `allianz-vro-owner-verbatim.md`, the current acceptance rows Z01, Z02 and Z07 in `.local/tasks/vro-completion-checklist.md`, and the evidence below.

## Historical task-record state — 2026-10-20

The project-task lookup recorded #167, #170, #171, #172 and #173 as Merged, and #174 as In Progress. The verbatim V21 queue excerpt below records an earlier snapshot where #172 was waiting. Preserve these as historical source wording, not current queue state.

As of 2026-10-24, this build session is assigned #174 and has not completed its acceptance check. The single active checklist `.local/tasks/vro-completion-checklist.md` contains 287 unique rows: 276 checked and 11 open. No #174 completion validation has been run while those open rows remain.

## 1. The product being designed

Connect an investment proposal to measurable operating improvements, the business actions that convert them into value, and Finance's traceable validation.

This is one investment journey, not a collection of independent dashboards:

```text
Opportunity (optional starting point)
  → contextual assessment by agents using applicable Skills
  → intake HITL: GO / HOLD with information request / NO-GO
  → Business Case
  → executive participation and decision
  → distinct CFO / funding decision
  → one linked Project
  → existing Segment project view
  → PMO portfolio contribution
  → Value Stream and its overarching value proposition
  → operating measures / outcomes / value monitoring and Finance review
```

A Business Case may also be created directly. It does not skip the executive and CFO gates. Policy servicing is one investment example, not the enterprise's entire navigation or home screen.

## 2. Where implementation currently exists

| Layer | Current evidence / limitation |
|---|---|
| Design prototype | `artifacts/mockup-sandbox/src/components/mockups/allianz-value-journey/ConnectedJourney.tsx` and its local helper modules. React state and local interactions, not a rebuilt production application. |
| Connected journey | Pointer/browser check completed for a newly created opportunity through HOLD/resume, GO, Business Case, executive approval, CFO approval, project, segment, PMO and Value Stream. |
| Shared KPI register | Mounted with parent-owned state and current opportunity/case/project association choices. Prototype changes survive screen navigation in that session. Not production persistence. |
| Skills catalog | Mounted with the same Skill identifiers used by assessment matching and usage derived from the local investment records. Catalog revisions are advisory guidance and do not silently change enforced controls or existing assessment versions. |
| Existing production app | Not rebuilt or certified against this contract during this Design-mode work. Existing modules or task-status messages are not proof of integration. |
| Native Claude Skills | Not executed by this prototype. The previously reported gateway HTTP 405 remains a production runtime acceptance item, not something a catalog or prompt editor resolves. |
| Authentication / Finance authority | Local reviewer names and perspective selectors are not authenticated authority. Production must enforce permissions and approver eligibility server-side. |
| Persistence / notifications | Prototype state and notification history are device/session-local; there are no external notifications or emails from the prototype. |

## 3. Source-to-requirement checklist

### A. Enterprise home and navigation — V07, V09, V16–17, V28–34, V40–42

- [x] Prototype home uses company-wide Value Streams rather than one policy example.
- [x] Familiar source-card structure retained: stream header, summary, key drivers, expandable project list.
- [x] Stream cards compute counts, budget totals and drivers from their linked local project inputs.
- [x] Overarching value proposition appears on each card and stream detail.
- [x] Stream/project/case links navigate to actual local records.
- [x] PMO Agent is a separate left-menu destination.
- [x] Aggregate delivery, DevOps DORA and AIOps are in PMO rather than the Value home's former right-hand delivery panel.
- [x] A shared current-investment context links the opportunity, case, project, segment, PMO and Value Stream.
- [x] Main home checked at desktop width and for horizontal overflow at 390px.
- [ ] Complete owner visual acceptance of the entire connected experience.
- [ ] Apply the approved integrated design to the production application.
- [ ] Verify production navigation, routing, shared state and tenant isolation end to end.

### B. Opportunity intake and agent assessment — V12, V14, V33–34, V41–42

- [x] Prototype intake captures name, problem, sponsor, business owner, segment, investment category, accounting treatment, value stream, investment and cost breakdown, alignment, dependencies, regulatory context, technology and personal-data scope.
- [x] Context changes select relevant assessment packages and questions.
- [x] HOLD retains a reason/request and creates no project.
- [x] Resume assessment is available after HOLD.
- [x] GO creates a distinct linked Business Case and no project.
- [ ] Production intake persists all collected facts, evidence and their source lineage.
- [ ] Agent findings explain the specific unmet requirement, supporting input, Skill/rule version and recommended corrective action.
- [ ] Missing information can be requested, supplied, reviewed and reassessed through the same record.
- [ ] Assessment runs are saved with exact input snapshots, outputs and applicable versions.
- [ ] Agent/native runtime behavior is verified rather than represented by a questionnaire or canned text.
- [ ] NO-GO, HOLD and repeat-GO paths are covered by durable application tests, including idempotency.

### C. Business Case depth and familiar detail — V12–14, V28–29, V33–38

- [x] Business Case remains a distinct inventory and detail view.
- [x] Existing familiar tabs retained: Investment, Go / No-Go, Stakeholders, Pipeline, AI Insights, AIOps.
- [x] Deeper assessment and separate executive/funding review remain associated with the case.
- [x] Prototype preserves originating opportunity links where applicable and permits direct Business Cases.
- [x] Supplied rejected DORA and pending human-led AI examples are present as reference records, not invented authenticated decisions.
- [ ] Verify production preservation of the complete existing Business Case schema, not a reduced form.
- [ ] Ensure investment, ROI/NPV/IRR/payback, risk, alignment, sponsor, owners, evidence, dependencies, governance stage and benefit categories remain consistent across list and detail.
- [ ] Preserve criterion weights, scores, evidence and decision basis, not only a single GO badge.
- [ ] Preserve stakeholder contributions, comments, timestamps and executive participation independently of funding authorization.
- [ ] Rejected cases show relevant assessment findings and actual recorded reasons; do not fabricate historical Skill runs.
- [ ] Pipeline phases, milestones, dependencies, resource constraints and linked projects use one authoritative record set.
- [ ] Recommendations respond to current governance state; a rejected case must not be described as approved delivery.
- [ ] Case AIOps evidence is contextual to that investment; global PMO AIOps is a separate portfolio scope.

### D. Approval gates and project creation — V12, V33–34

- [x] Intake GO does not create a project.
- [x] Executive approval does not create a project; it advances to CFO review.
- [x] CFO approval creates a linked project with the entered funding amount and indicative pipeline date.
- [x] Created project appears in the assigned segment, PMO and Value Stream.
- [ ] Verify all executive approve / approve-with-comments / reject / reject-with-comments paths in the integrated production workflow.
- [ ] Verify CFO approve / return-with-comments / reject paths and required-field validation.
- [ ] Persist reviewer identities, roles, comments, timestamps, case versions and immutable decision snapshots.
- [ ] Enforce authenticated eligible approvers; perspective selectors must never grant permission.
- [ ] Make funding approval and project creation atomic and idempotent.
- [ ] Direct Business Cases use the same executive/CFO sequence.
- [ ] Material changes invalidate applicable prior approval and request re-review without erasing history.
- [ ] Completed intake reviews are not left as permanently waiting inbox items.

### E. Project, Segment, PMO and Value Stream integration — V13, V17, V33–34, V40–42

- [x] One newly funded prototype project was followed across all four views.
- [x] Existing segment presentation is retained rather than replaced by a new invented business hierarchy.
- [x] PMO exposes Execution, DevOps DORA and AIOps views.
- [x] Local delivery inputs and operational-service observations are associated with project records.
- [ ] Production project metrics drill into the contributing portfolio/project records and preserve filter/period context.
- [ ] Editing a permitted operating input recalculates its PMO and Value Stream aggregates consistently.
- [ ] Associate project outcomes, OKRs, key results, KPIs and project-level measures with the approved investment.
- [ ] Keep segment targets independently governed; a project edit does not silently redefine a segment KPI target.
- [ ] Separate classification (strategic / technology / capital etc.) from CapEx / OpEx accounting treatment.
- [ ] Maintain both ordinary and strategic projects; do not show disconnected cases merely to fill the screen.
- [ ] Approved project changes flow into value monitoring with an attributable change event.
- [ ] Distinguish DevOps DORA delivery metrics from the EU DORA regulatory Business Case.

### F. KPI registry — V12–14, V17, V39

- [x] Prototype KPI registry is mounted inside the shared navigation rather than a second standalone application shell.
- [x] Registry choices are derived from current local segments, projects, cases and opportunities.
- [x] Parent owns save/delete state and produces local notification-history entries.
- [x] Reporting ownership level is distinct from associations to Enterprise, Segment, Project, Business Case and Opportunity.
- [x] Pointer check: create a Segment-level KPI with Project, Business Case and Opportunity associations; retain it across navigation; produce a shared notification.
- [ ] Verify integrated edit/delete, association navigation and target-direction rejection paths.
- [ ] Persist reusable definitions and their associations in production.
- [ ] Define ownership, baseline, current value, target, direction, unit, measurement period and source for each measure.
- [ ] Reconcile project-local measures with shared KPI definitions to avoid disconnected duplicate metrics.
- [ ] Verify objective → key result → KPI lineage and period-aware rollups.

### G. Skills catalog and assessment trace — V10, V12, V14, V23, V33, V41–42

- [x] Requested SkillsMP catalog and technical-detail page reviewed as design references.
- [x] Business-facing catalog is mounted with actual local opportunity/case/project usage records.
- [x] Business and technical detail panes are separate.
- [x] Catalog includes narrative, value, agent roles, applicability, owner role, strengths, limitations, instructions, rules, inputs, outputs and revision history.
- [x] Publishing a local guidance revision updates parent-owned catalog state and adds a local notification.
- [x] Pointer check: publish a catalog revision, retain version/history across navigation and produce a shared notification in the integrated frame.
- [ ] Verify record-usage navigation and the complete instruction-edit/reassessment/adoption sequence.
- [ ] Persist immutable Skill versions and explicit adoption decisions in production.
- [ ] Define the boundary between editable natural-language guidance and enforced typed controls.
- [ ] Show which exact Skill/version and rule evaluated which input, the resulting finding and its evidence.
- [ ] Keep agent recommendations and human rejection/approval decisions distinct.
- [ ] Run native Claude Skills only through a capability-tested compatible runtime; do not relabel prompt-only execution as native.
- [ ] A published revision must not silently rewrite prior assessments or historical decisions.
- [ ] Test a requirement gap → request information / hold → resubmission → new assessment → review sequence.
- [ ] Provide accountable skill ownership/contact and where-used links without inventing personal contact details.

### H. Meaningful real time, simulation, questions and notifications — V12, V16

- [x] Prototype context and local record views reflect the same shared React state during navigation.
- [x] Notifications link back to local investment records; email is not sent.
- [ ] Define material-change events and recompute numerical metrics when inputs change.
- [ ] Trigger agent analysis for meaningful committed changes, not every keystroke.
- [ ] Store event, input snapshot, matched Skill versions, findings, recommendations and resulting review requests together.
- [ ] Deduplicate and recover interrupted analysis without silently replaying paid work.
- [ ] Ask project-specific questions using the current case, project, measures, evidence and approvals.
- [ ] Simulation supports genuinely generated changes with a retained scenario/event log, not a prewritten narrative.
- [ ] Simulated changes produce measurable recalculation and agent/review consequences in the scenario.
- [ ] Human adoption, rejection and notification outcomes are tracked; scenario assumptions do not silently overwrite approved inputs.
- [ ] Notification Center distinguishes sent, waiting and acted-on items with their originating records.
- [ ] HITL approvals/rejections and ensuing project/metric/notification changes are verified end to end.

### I. Data boundaries and completion evidence — V16, V22, V25, V28–34, V41–42

- [x] Work remains scoped to Allianz's isolated design prototype; no tenant/database rewrite was performed.
- [x] Available owner requirement wording is preserved separately from implementation interpretation.
- [x] Original screenshots and source documents are retained in the handoff bundle.
- [ ] Resolve any missing earlier conversation/canvas wording before describing the record as a complete platform export.
- [ ] Define which ingested values are source-owned and which local planning assumptions, proposed overrides, comments and decisions users can change.
- [ ] Production permission checks, tenant scoping, transactional writes, source lineage and historical snapshots are tested.
- [ ] Verify responsive behavior and coherent interaction patterns across all screens, not just the home page.
- [ ] Owner accepts the entire flow and visual hierarchy, not isolated module screenshots.
- [ ] Production end-to-end tests, runtime capability checks and release verification pass before any “100% complete” statement.

## 4. Implementation semantics to preserve

### Linked records, not duplicate inventories

- Opportunities, Business Cases and Projects are distinct entities with stable upstream/downstream links.
- A direct Business Case has no fabricated originating opportunity.
- Funding a case produces one project, not a second case-shaped project list.
- Segment, PMO, Portfolio and Value Stream views query that same project and the same investment lineage.
- A Value Stream has a business value proposition and contributing opportunities, cases and projects; it is not only a delivery-health scorecard.

### Evidence and decisions

An assessment finding should include the Skill/version, check or rule, input snapshot/field, evidence, status, explanation and recommended next action. A human decision should separately include the authorized reviewer, role, decision, comment, timestamp, reviewed version and any funding/date conditions.

Do not reconstruct missing historical approval evidence or claim that a current validation result was a historical native Skill run.

### Guidance versus enforcement

The catalog can describe and version the guidance available to agents. Production must explicitly decide which controls are enforced, how a revised version is adopted and when reassessment is required. Editing instructions alone must not bypass an approval gate, change an authorized budget or rewrite a prior decision.

### Financial meaning

Operating improvement, released capacity, planned benefit, converted cash and Finance-validated value are different states of a benefit model. They can be navigated naturally without intrusive per-card provenance labels, but should not be conflated in calculations.

The supplied policy example remains one worked investment: €1.80M containment + €1.53M assisted handling − €0.36M run cost = €2.97M released capacity; 60% conversion is €1.782M. The arithmetic correction belongs in the model/assumptions, not in a rewritten owner quotation.

### Source-owned fields — implementation recommendation

Keep ingested evidence and source values intact. Permit local assumptions, proposed overrides, assignments, questions and decisions in appropriate views with ownership and revision history. A confirmed override should not erase the original source. This is a recommended implementation policy, not a claim that the owner specified every field's permission.

## 5. Verification evidence

The pointer-driven prototype test recorded 13 passing checks:

1. Familiar home cards and value propositions.
2. HOLD/request retains information and creates no project.
3. Intake GO creates a Business Case, not a project.
4. Six familiar Business Case tabs remain available.
5. Executive approval advances to CFO review and creates no project.
6. CFO approval creates a project carrying funding and pipeline date.
7. The same project appears in its segment.
8. The same project appears in PMO Execution, DevOps DORA and AIOps.
9. Value Stream detail contains its case/project and overarching proposition.
10. Expanded home stream lists the newly funded project.
11. Mounted catalog shares assessment-package identifiers.
12. Home has no horizontal overflow at 390px.
13. No browser runtime exceptions during that journey.

These checks verify that local prototype path only. They do not certify production, all negative approval branches, persistence, authenticated roles, live agent execution, randomized simulation or every requested feature.

Additional integrated pointer checks passed for a multi-associated Segment KPI surviving navigation and creating a shared notification, and a catalog revision/history surviving navigation and creating a shared notification. A stylesheet collision that blocked the catalog's technical tab was found during composition testing and corrected before those checks passed.

## 6. Instructions for the implementation agent

Read the verbatim source and inspect the original images before changing the build. Use this checklist to trace UI, logic, data and tests separately. Close integration gaps against the whole journey, not by adding another standalone screen. Do not mark production requirements complete on the strength of design-only behavior.

## 7. Existing application behavior to retain — source inventory, not runtime certification

The following existing production sources were inspected during the preservation review and were not modified by this sandbox work:

| Existing source | Observed integration | Required regression evidence |
|---|---|---|
| `client/src/components/BusinessCaseAssessment.tsx` | Company-scoped queries to `/api/business-cases` and `/api/business-cases/aiops/summary`; original widget inventory and detail tabs. | Tenant-selected records and contextual AIOps still populate the source-style widgets and detail correctly. |
| `client/src/components/BusinessCaseLifecycle.tsx` | Existing lifecycle component uses tenant-aware requests. | New navigation retains the actual lifecycle actions, persistence and decision state rather than replacing them with sandbox callbacks. |
| `client/src/lib/agentOrchestrator.ts` | Existing task queue, delegation, memory/pattern requests, start/stop and metric-simulation entry points. | Existing permitted activity, state updates, subscriptions and error handling still function after integration; field permissions are confirmed first. |
| `client/src/lib/agentCascade.ts` | Existing cascade listeners, dispatch, intent parsing and scenario-building entry points. | Existing cascades remain connected to the correct records/events and do not become disconnected visual activity. |

This inspection establishes what must not be lost. It does not establish that every existing dynamic feature is correctly running, that template scenarios are genuinely random, or that native Claude Skills are already compatible. Those need runtime tests against the actual application.

## 8. Latest Design evidence and boundaries

- Direct pointer inspection confirmed the Value Streams heading, absence of the old “Business context → case → project” heading, and Climate & Resilience Risk Platform title clicks expanding seven contributing projects then collapsing again.
- The expanded journey check passed through intake HOLD, GO, distinct case creation, executive review, CFO funding, exactly one linked project, segment/PMO/stream navigation and the source-derived Business Case widget/detail. Its later inbox assertion initially used the wrong button label and then confused an Opportunity with an independently pending Business Case sharing its name; these were verification-selector issues, not evidence that the application lost the record.
- The corrected dedicated inbox pointer check passed: explicit human NO-GO removes the pending Opportunity item, preserves resulting Oversight state, records a separate notification and causes no browser exception.
- Existing original Business Case card/detail presentation is extracted into the sandbox rather than approximated by a replacement table. Readable source typography is restored with scoped minimum label sizes.
- The prototype value overview adds annual benefit-plan value, investment-weighted case ROI and normalized outcome-target progress over sandbox records. It also currently shows a linked project risk/predictability plot; the later owner direction is to place portfolio-level delivery/risk analysis in PMO Agent, leaving Value Home focused on value measures and stream-level drivers.
- A missing KPI-navigation callback in the new summary was caught by typecheck and connected to the existing KPI workspace. Sandbox typecheck subsequently passed.
- On the main dashboard's initial load, active-company resolution now precedes company-specific empty states. The public preview showed a loading message and stream spinner rather than false zero counts; the subsequent `vro-main-app-verification.mjs` run loaded Allianz data and passed the stream/case/project journey.
- The compact Value summary is backed by the tenant-scoped business-outcomes and VRO portfolio APIs, and its four headline measures are separate. The metric cards do not yet expose the available formula/input/period detail from the outcome-detail experience; checklist J10 remains open.
- PMO Agent currently has Delivery & DORA, Project planning and AIOps tabs. The main-app verification exercised the AIOps tab, not the complete aggregate DORA/project-statistics drill-down; checklist J11 remains open.
- These checks do not establish production persistence, native Claude Skill compatibility, independent agent execution, seeded replay/source-system-isolated production simulation or authorized shared approvals. Project task #172 is currently Merged, but these prototype checks are not evidence for the separate live-session acceptance rows.

## 9. V51 audit — prototype checks versus remaining build requirements

The latest owner request is preserved verbatim as V51 in the same source record. Its functional agent requirements are mandatory in the agent instructions, not optional future suggestions.

### Checked only at the interactive-prototype layer

- [x] Opportunity detail reuses the extracted Business Case panel treatment, metadata and typography without adding premature project/funding content.
- [x] Intake HOLD retains information; intake GO creates a distinct linked Business Case and no project.
- [x] Executive approval advances to independent CFO review; final funding approval creates exactly one project with the approved budget and indicative date.
- [x] That same project appears under its segment, PMO lenses and Value Stream.
- [x] Value Stream titles expand/collapse contributing projects; the section heading is Value Streams.
- [x] Original source-style Business Case widgets open the same record and retain the six familiar detail tabs.
- [x] Value overview exposes derived benefit-plan, return and outcome progress measures with working KPI/project navigation.
- [x] A posted project measure recalculates; typing into the reading draft does not commit an observation or create agent work.
- [x] An explicit bounded random measurement event traverses the same local rule/review path.
- [x] Agent recommendations enter the existing Action Inbox Approval list and its combined pending counts, not a second appended inbox.
- [x] Human rationale is required; rejection records its outcome without the proposed project follow-up.
- [x] A newer reading supersedes older pending advice for that measure; only the current proposal remains reviewable.
- [x] Human approval creates an owned Delivery follow-up without overwriting the observation, approved baseline or target.
- [x] Resulting decisions appear in Oversight and separate Notification Center history.
- [x] A small committed progress change creates an observed event without a recommendation or pending human review.
- [x] The connected journey and agent-flow browser checks reported no JavaScript runtime exceptions; the home remained within a 390px viewport.
- [x] The selected existing canvas frame is Live; no replacement frame was created.

**Evidence:** `node .agents/outputs/vro-prototype-verification.mjs` passed all 18 connected-journey checks after the latest Opportunity/Inbox corrections. `node .agents/outputs/vro-agent-flow-verification.mjs` passed all six grouped event/review/consequence checks. The design agent reported a passing sandbox TypeScript check after its final source changes. These are prototype checks; the broader application test workflow is not certified green.

### Required application work — not delivered by those checks

- [ ] Owner acceptance of the full visual/interaction experience and answers to unresolved business/agent-write questions.
- [ ] Genuine AI inference and an explicitly agreed native-Skill or other runtime strategy; sequential local rule messages do not satisfy this.
- [ ] Independent event consumers/scheduling and agent-to-agent handoffs with immutable run, event and policy provenance.
- [ ] Owner-approved executable/versioned policy behavior. Editing the catalog text does not yet change the hardcoded demonstration rule.
- [ ] Durable tenant-scoped events, outcomes, review items, decisions, project actions and notifications.
- [ ] Authenticated reviewer authority, cross-session persistence, duplicate/concurrency protection and tenant isolation in the application.
- [ ] Confirmed simulation isolation, reset/adoption/replay semantics and production acceptance tests.
- [ ] Production integration and regression against the existing agentic framework and business workflows.

The local materiality threshold, random-step bounds and rationale length are demonstration mechanics, not owner-approved operational policy. The prototype checks do not change the #172 task record and do not replace its separate live-session acceptance evidence.

## 10. V52 original-image inventory and screen correspondence

All 18 original image files remain in the same handoff bundle; duplicate screenshots are retained, not silently discarded. The table identifies each image's role. It is not a claim of pixel-identical rendering or production behavior.

| Original image | Reference content | Corresponding design / constraint |
|---|---|---|
| `image_1792471420702.png` | Project queue showing unfinished work | Completion evidence and queue accountability; not an application screen to copy into Value Home. |
| `image_1792478544652.png` | Business Case widget inventory | Extracted source-style square case widgets, investment/risk/criteria/reviewer summaries and actual case navigation. |
| `image_1792478578437.png` | Business Case Investment detail | Source-style detail frame, sponsor/segment metadata, familiar tabs and investment tiles. |
| `image_1792478601929.png` | Human-led AI controls Go / No-Go | Weighted criterion scores, weights, evidence, met/total count and conditional outcome; no invented independent AI score. |
| `image_1792478621945.png` | Human-led AI controls Stakeholders | Approve/defer/reject/pending summary plus reviewer rows. |
| `image_1792478640706.png` | Repeated Stakeholders reference | Same stakeholder view; original retained independently. |
| `image_1792478654157.png` | Additional Stakeholders reference | Same reviewer-card hierarchy and actual decision state. |
| `image_1792478702249.png` | DORA rejected/deferred Stakeholders | Decision states and comments must remain visible; do not manufacture historical human authority to imitate the image. |
| `image_1792478724565.png` | DORA Pipeline | Full-width expandable phase rows with dates, confidence and phase details, plus linked projects. |
| `image_1792478741854.png` | DORA AI Insights | Contextual recommendation cards; local/template content must not be represented as live AI execution. |
| `image_1792478803762.png` | AIOps selection | Stacked operational-risk assessment with its indicators, reasoning and evidence. |
| `image_1792478824878.png` | AIOps resource impact | Stacked capacity/affected-service details and evidence, not an unrelated second portfolio. |
| `image_1792478947052.png` | KPI tracking cards | Tracking / Project Mapping / Measurement Gaps, linked-record chips and an inline per-card expansion; retain create/edit/inspect routes. |
| `image_1792479046489.png` | Value Streams alongside delivery | Preserve stream cards; move aggregate delivery to PMO as the owner explicitly directed rather than copying the original two-column placement. |
| `image_1792479066192.png` | Expanded Climate Value Stream | Clicking the title exposes contributing projects and their statuses with actual navigation. |
| `image_1792479382226.png` | External Skills catalog | Search/filterable skill-card catalog and detail navigation; do not copy public catalog counts as application inventory. |
| `image_1792479412808.png` | External technical Skill detail | Business/technical detail, instructions/source, ownership/version/usage information; a catalog description is not an executable policy runtime. |
| `image_1792481914153.png` | Earlier incorrect heading/collapsed stream | Corrective reference: heading must be Value Streams and the title must operate the accordion. |

Keep the owner's existing-app palette and readable typography requirement alongside these reference structures. The external catalog's dark styling differs from the retained Allianz application theme; do not describe the current Skills Library as a literal pixel-for-pixel clone. An unresolved visual conflict requires an owner question, not a silent global redesign.

## 11. Reference-fidelity corrections verified in the current prototype

- [x] Annual benefit-plan, weighted ROI and outcome-progress summaries remain available; they were restored after the stream-first cleanup temporarily removed them.
- [x] Risk/predictability analysis starts collapsed and expands to the same linked project map rather than displacing the Value Stream cards.
- [x] DORA Pipeline renders four full-width phase/date/confidence disclosures; real title clicks open and close a phase.
- [x] The six familiar Business Case tabs remain direct; additional overview, Skills and approval controls remain accessible through More and review links.
- [x] KPI cards now expand inline to show definition, owner, direction and all associations; their existing inspect/edit/link actions are retained.
- [x] Skills Library Technical view remains reachable in the integrated catalog.
- [x] The focused reference-fidelity checks reported no JavaScript runtime exceptions; sandbox TypeScript check passed.

**Evidence:** `node .agents/outputs/vro-reference-fidelity-verification.mjs` passed all six grouped checks after the final KPI-card changes. The design agent reported that it reviewed all 18 original reference images. The image ledger above records their separate purposes, including the task-queue image and the duplicate stakeholder views.

Resolved visual decision, V53: the owner selected Allianz colors with the reference catalog layout. Retaining the Allianz theme is therefore intentional and approved for this module; it is not a requirement to reproduce the external site's dark palette. This resolves that choice, not every visual detail. Neither these visual checks nor the earlier connected-flow tests complete production agent, persistence, role or policy-runtime requirements.

## 12. Main-application integration evidence — 2026-10-20

This section distinguishes application integration from the earlier sandbox checks. It does not declare all workspace tasks complete.

### Main application

- [x] Allianz home uses the existing tenant-backed Value Streams, not the prototype's sample records.
- [x] Opportunity, Business Case and linked-project counts appear above the streams.
- [x] Compact value metrics appear above the streams; expanded portfolio analysis and the existing simulation remain available.
- [x] Clicking a stream heading opens its project accordion; a linked project opens the existing project detail route.
- [x] Existing business-segment routes and data are retained.
- [x] PMO navigation opens delivery metrics and planning, with an AIOps tab using existing operational components.
- [x] Skills Library uses saved skill versions, actual rules and recorded case associations; Technical and Version History are reachable.
- [x] Existing skill publishing, testing, activation and attachment controls remain in the governance console.
- [x] Direct Business Case intake is distinguished from opportunity intake without bypassing sponsor or investment authorization.
- [x] Other tenants retain their existing dashboard/navigation branch.

### Assigned review-inbox acceptance

- [x] Approval and oversight queues are separate tabs in the same Action Inbox.
- [x] Signed-in reviewer identity determines Mine; public readers default to All open and gain no decision authority.
- [x] Review packets display frozen rationale, investment, criteria, outcome measures and supporting documents.
- [x] Sponsor and independent investment roles remain distinct.
- [x] Approve, return, reject and defer controls require authorized identity; rationale is required.
- [x] Old versions and repeated/conflicting commands are rejected or handled idempotently by the existing handlers.
- [x] Notification links select the exact review and reopen its relevant queue/history, including completed or returned reviews.
- [x] Notification history retains sender, recipient, timestamps, waiting/completed state and actor-specific read receipts.
- [x] Large requested investments use the shared compact currency formatter.
- [x] No email action was added.

### Checks actually performed

- [x] `npm run check` passed.
- [x] `npm run build` passed. Existing bundle-size and CommonJS/import.meta warnings remain warnings.
- [x] 53 focused tests passed across lifecycle, sidebar navigation, operations, simulation and stream scope.
- [x] The enabled database integration test passed inside an intentionally rolled-back transaction; its fixture data was not retained.
- [x] `node .agents/outputs/vro-main-app-verification.mjs` passed five groups against the main application, not the sandbox.
- [x] The application workflow restarted successfully and browser navigation reported no runtime exceptions.
- [x] Main dashboard screenshot reviewed after integration.
- [x] `node .agents/outputs/vro-case-pages-verification.mjs` verified the original square Business Case widgets, all six detail tabs, linked-project pipeline and AIOps view in the main application.
- [x] Two older assertions were aligned with already-established behavior: the internal planning-context wording no longer says forecasts were not recorded, and the shared formatter retains normal formatting below €1M.
- [x] The 31 agent-context/widget compatibility tests passed after those stale expectations were updated.

### Limits and remaining scope

- [ ] Signed-in reviewer actions have not been manually exercised in a live browser session. Role and packet behavior was checked with isolated test records; public browser checks did not bypass authentication.
- [ ] No existing legacy case was automatically assigned invented historical approvals or converted into a lifecycle record.
- [ ] The tenant API currently returns zero lifecycle cases/reviews. The existing Business Case inventory and linked projects remain present; these are different collections.
- [ ] Native Claude Skills support was not enabled or re-probed in this integration pass. Saved instructions and application validators are not evidence of a native Skills execution.
- [ ] Outstanding company-wide work packages, including unresolved autonomous write permissions, remain subject to their own acceptance criteria.
- [ ] Task completion depends on the completion validation result, not these checkboxes alone.

## 13. Maintained skill profiles and case pins — 2026-10-20

### Library and profile

- [x] The tenant-scoped repository displays purpose, owner/contact, responsible agent, inputs, outputs, profile control guidance, enforced value rules and dependencies.
- [x] Authorized editors can create a skill or draft a structured revision with business value, applicability, instructions, controls, examples and a change reason.
- [x] The existing advanced rule editor remains available; rule-only revisions retain maintained profile metadata.
- [x] The linked schematic connects inputs, instructions, controls, human review and outputs. It describes configured design, not fabricated execution.
- [x] Technical instructions and saved revision history remain accessible.
- [x] Legacy versions retain their stored records. Their existing author is shown as a contact, and the application contract is presented without rewriting historical metadata.

### Governed version lifecycle

- [x] Drafting creates a new immutable numbered version and records the real command actor and rationale.
- [x] The exact revision's saved fixtures must pass before review.
- [x] Review is an explicit recorded action, separate from testing and activation.
- [x] Only tenant administrators can activate or retire versions.
- [x] Activation requires the tested, reviewed revision. Retesting a draft requires a fresh review.
- [x] Retirement blocks new adoption and prevents retesting/reactivation from reviving an archived revision.
- [x] An active dependency cannot be retired underneath active consumers.
- [x] Dependency cycles, missing dependencies, applicability violations and multiple versions of one skill in a bundle are rejected.
- [x] Editable owner and control descriptions cannot change reviewer authority, spend permissions or mandatory baseline amendment controls.

### Opportunity / Business Case integration

- [x] Intake receives actual saved library versions and active defaults from the tenant API.
- [x] New intake pins the selected active versions, including required dependencies.
- [x] New selections are validated within the workspace transaction; missing, foreign and inactive versions are rejected.
- [x] Publishing a version does not change existing case pins or historical runs.
- [x] Existing retired pins remain usable by their original cases without allowing new adoption.
- [x] Adopting different versions is explicit and audited; approved investment snapshots remain unchanged.
- [x] Application orchestration and measurement-contract steps no longer falsely attribute themselves to a hardcoded skill revision.
- [x] Guided-discovery completion is an application-level gate shared by the UI, retry guard and packet preparation. Removing or retiring optional discovery expertise does not strand a case; failed/stale discovery, missing questions and absent sponsor approval remain blocked.
- [x] Native Claude execution and BRD ingestion remain separate capabilities, not implied by these controls.

### Verification evidence

- [x] 65 focused tests passed, including 12 new library/profile tests and the existing review/lifecycle/navigation/simulation checks.
- [x] Both enabled database integration tests passed without skips. The profile test exercised JSONB persistence for metadata, exact tests, reviews, activation and retirement; all fixture writes rolled back.
- [x] The production build, including its TypeScript check, passed.
- [x] Live main-app navigation and catalog checks passed with no browser runtime exceptions.
- [x] The dedicated live catalog check verified business fields, viewer-safe controls, schematic navigation, technical instructions and saved history.
- [x] The application workflow was restarted after the source changes; the Skills Library screenshot was reviewed.

Signed-in publication/adoption browser sessions and simultaneous publication/intake database races are additional test coverage, not evidence claimed by these checks. No provider-native Skills request was made, no tenant was replaced, and no fixture authority or approval history was retained.
