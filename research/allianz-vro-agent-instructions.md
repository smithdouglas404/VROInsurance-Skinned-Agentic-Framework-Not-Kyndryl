# Allianz value experience — implementation-agent instructions

## Read this before changing anything

**Owner directive: ask questions; make zero unapproved assumptions.**

This document organizes work; it does not replace, paraphrase or overrule the owner's verbatim conversation. Read the complete source quotations and every original image before implementing. The owner has explicitly rejected isolated screen changes as a substitute for the integrated experience.

The companion `allianz-vro-owner-verbatim.md` contains the available VRO owner wording. `allianz-vro-build-contract.md` distinguishes verified local prototype behavior from unimplemented or unverified production requirements. The downloadable master document combines these three documents; the ZIP retains the original images, call document, presentation and prompts.

### Completeness and honesty

- Preserve spelling, punctuation, repetition and wording inside source quotations. Do not silently clean up the owner's words.
- Source IDs identify captured sections, not a certified one-message-per-section platform export.
- All 18 available VRO screenshots and four original call/deck/prompt documents must remain in the bundle unchanged.
- The original call DOCX and presentation PPTX remain authoritative; extracted text is a reading aid and cannot preserve every visual element.
- No unavailable chat, canvas-chat wording or spoken material may be reconstructed and labeled verbatim.
- Ask the owner for any missing source/export before claiming the historical conversation is 100% captured. Do not convert “available record” into “complete export.”
- A complete requirements handoff does not mean the application is complete.

## Mandatory question-and-answer protocol

1. Identify the exact quotation(s) and image(s) governing the proposed change.
2. Distinguish an explicit requirement from an implementation proposal.
3. If a decision is unspecified, conflicting or ambiguous, ask the owner before implementing the affected behavior. Present the relevant facts and consequences first.
4. Record the question, answer, date, affected source IDs and affected tasks. Unanswered questions stay OPEN.
5. Never fill an unanswered field with an invented business rule, target, financial assumption, reviewer, skill capability, permission, simulation range or claimed agent result.
6. Do not interpret “may,” “what do you think,” or a recommended choice as approval.
7. Continue only work whose requirements are explicit and independent of the unanswered decision. Do not silently implement a default on a blocked path.
8. When later instructions conflict with earlier ones, identify the conflict and ask unless the owner has explicitly superseded the earlier instruction.
9. Changes to scope, data, permissions or workflow require the owner's answer; do not hide them inside a styling revision.
10. For each completed task, show the actual screens, recorded events and test evidence. Do not mark a task complete from its document, mockup, merged code or typecheck alone.

## Confirmed owner answers — do not ask these again

V44 confirms **Value Streams with a compact value summary** for the main screen and **one Action Inbox with approval and oversight tabs**. Proceed with those design choices while retaining the connected investment flow.

V45 explicitly retains the **Opportunities, Business Cases and Linked Projects summary above the Value Streams**. Label the stream section **Value Streams**, not “Business context → case → project.” Preserve the existing stream accordion: clicking its title/header expands the contributing projects. Project/case links and an explicit stream-detail link remain distinct interactions.

V46 requires the existing Business Case widget look and feel, colors, square geometry and familiar detail presentation shown in the original screenshots. The owner likes the current main-page direction; this is not approval to recolor it again. This is a flow redesign of an existing functioning application, not a replacement of its agentic framework or dynamic behavior. Keep updating this same handoff and its available source record with later wording.

V47 reinforces that the deliverable is logical flow and passed data, not a collection of screens. Retain functionality and compare typography to the existing application. Small prototype labels are a real readability issue; do not attribute them solely to canvas zoom. The owner allows useful redesign but not loss of visual identity, contextual information or operating behavior.

The later agent-change answer is **“Propose changes; a person applies them”**; the exact additional comment is **“agree fileds and proposed changes”**. Do not grant agents silent write access. Source-fed values remain protected; the owner separately authorized edits to planning fields and source-correction proposals for review.

**Later confirmed operating rules (2026-10-24):** agents may analyze and propose changes; a person applies them. Run analysis after material saved changes, not every keystroke. Suggest skills from opportunity type, segment and regulation, then require a person to confirm the bundle. Protect source-fed values; allow planning-field edits and route source corrections for review. Keep forecast, released capacity, cash-converted and Finance-validated value distinct; roll up adopted benefits only. Simulation uses an isolated scenario copy and never mutates source records. For the demo, use development-only personas; the Admin can perform all demo functions and may approve the same demo case. This does not grant production roles or authority. When native Claude Skills execution is unavailable, keep app-owned controls and Replit-supported AI behavior and show native execution as blocked.

The answer to “where should required opportunity information be captured?” was that opportunity submissions may originate in Asana, Teams, Excel or other sources, with Asana the current candidate for a structured crowdsourced front door. VRO remains canonical. After the human review gate, contributors may enrich the Business Case. This does not authorize writing to the connected private Asana delivery project.

The 2026-10-24 Business Case screenshot clarification is explicit: keep the existing widget appearance and the Investment, Go / No-Go and Stakeholders review tabs; Pipeline and AI Insights remain available; AIOps is optional and must not block the funding gate. See V75 and its correctly labeled visual references in `allianz-vro-owner-verbatim.md`.

## Decision register — ask about unresolved items before implementation

| ID | Question | Why it blocks work | Status |
|---|---|---|---|
| Q01 | Main-screen composition | V44: Value Streams with a compact value summary. | ANSWERED |
| Q02 | Which fields may agents update automatically, within which limits, and which changes must be proposed for approval? | Agent changes are proposals only; a person applies them. Source-fed values remain protected; planning edits and source-correction proposals are distinct. | ANSWERED FOR CURRENT WORKFLOW |
| Q03 | Should agents also run on a schedule in addition to material saved changes? | Material saved changes trigger analysis; every keystroke does not. Schedule cadence was not specified. | PARTIALLY ANSWERED — schedule remains open |
| Q04 | Inbox composition | V44: one Action Inbox with approval and oversight tabs; notification history remains distinct from actionable review. | ANSWERED |
| Q05 | Which roles may approve/reject/defer each intake, executive, CFO and agent-proposed action? | Demo uses development-only personas; sponsor review and funding approval remain separate gates, but the demo Admin may perform both. Production identity and authority still need server-side verification. | ANSWERED FOR DEMO; PRODUCTION VERIFICATION OPEN |
| Q06 | What may simulation change, how is randomness bounded, and may a scenario update the current demo record directly? | Simulation must use an isolated scenario copy and never mutate source records. Exact ranges, duration, reset and adoption rules are still unspecified. | PARTIALLY ANSWERED — limits remain open |
| Q07 | Which agents, skills and enforced rules apply to each opportunity/project type and segment, and who owns their versions? | Suggest skills from type, segment and regulation; a person confirms the bundle. Detailed skill ownership and runtime proof remain acceptance work. | ANSWERED FOR ASSIGNMENT; RUNTIME/OWNERSHIP VERIFICATION OPEN |
| Q08 | Which source-owned values, planning inputs and targets may people edit, and from which screens? | Protect source-fed values; allow edits to planning fields and submit source corrections for review. | ANSWERED FOR CURRENT WORKFLOW |
| Q09 | How should project benefits roll into value streams, and what constitutes realized, converted or Finance-validated value? | Keep forecast, released capacity, cash-converted and Finance-validated value separate; roll up adopted benefits only. | ANSWERED FOR ROLLUP RULE |
| Q10 | Which earlier conversation/export or canvas wording is missing from the available record? | Needed before certifying historical verbatim completeness. | OPEN |
| Q11 | Which runtime will execute native Claude Skills, given the previously reported HTTP 405? | Keep app-owned rules and Replit-supported AI active; explicitly show native execution as blocked until a capability-tested compatible runtime is available. | ANSWERED FOR FALLBACK; NATIVE RUNTIME BLOCKED |
| Q12 | Skills Library visual treatment | V53: Allianz colors with the reference catalog layout. Retain the application's palette; use the supplied catalog/detail organization rather than the external site's dark theme. | ANSWERED |

## Task implementation breakdown

These are implementation work packages in the handoff, **not newly created project-queue records**. All remain unaccepted as production completion. The existing prototype evidence is listed separately in the coverage contract.

### T01 — Source preservation, traceability and decisions
Sources: V01–V53; all original attachments.

- [ ] Preserve every available source section unchanged; keep images alongside it.
- [ ] Record the historical/export gaps and ask Q10.
- [ ] Map every source section to at least one work package and acceptance test.
- [ ] Keep proposals distinct from approved answers.
- [ ] Maintain an answer register and demonstrate that the implementing agent pauses on unresolved decisions rather than guessing.

### T02 — Redesign the main screen around value
Sources: V01, V07, V09, V13, V16–V17, V25–V34, V40–V46.

- [x] Resolve Q01 with the owner: Value Streams with a compact value summary, confirmed in V44.
- [ ] Lead with the business's value streams and their overarching value propositions, not one policy/claims example.
- [ ] Preserve the Opportunities, Business Cases and Linked Projects summary above them, as explicitly confirmed in V45.
- [ ] Label the section Value Streams; do not describe the streams themselves as a case/project lifecycle.
- [ ] Clicking a stream title/header expands/collapses the established accordion; expanded links open the actual contributing records.
- [ ] Show the contributing business cases and projects using the same records used elsewhere.
- [ ] Retain the recognizable useful source-card interactions and comfortable text size; do not equate relevance with removing necessary information.
- [ ] Move aggregate delivery metrics to PMO, including Execution, DevOps DORA and AIOps.
- [ ] Expose HITL and agent activity clearly in the navigation; do not bury them at the bottom of unrelated content.
- [ ] Obtain owner acceptance of the whole journey at desktop and relevant smaller widths.

### T03 — Opportunity capture and guided assessment
Sources: V12–V16, V28–V29, V33–V34, V41–V43.

- [ ] Preserve the full existing business-case information set in intake where applicable: problem, proposed value, sponsor, owner, segment, investment category, accounting treatment, budget, dates, risks, dependencies, go/no-go criteria and evidence.
- [ ] Ask relevant follow-up questions through agents applying skills for technology, strategy, business segment, regulation and other confirmed contexts.
- [ ] Explain missing requirements and offer request-information/HOLD/NO-GO paths with recorded reasons.
- [ ] Intake GO creates one linked Business Case, not a project.
- [ ] Verify incomplete, rejected, held, resumed and repeatedly submitted opportunities.

### T04 — Business Case inventory and full detail
Sources: V12–V14, V28–V29, V33–V38.

- [ ] Retain a distinct Business Case inventory, direct Business Case creation and an originating opportunity link when one exists.
- [ ] Preserve Investment, Go / No-Go, Stakeholders, Pipeline, AI Insights and AIOps detail.
- [ ] Deepen the focal value, assumptions, evidence and decision basis rather than replace detail with generic summaries.
- [ ] Show project mappings and segment ownership without unrelated filler cases.
- [ ] Keep strategic/technology purpose separate from CapEx/OpEx treatment.

### T05 — Executive participation, CFO authorization and project creation
Sources: V12, V16, V33–V34, V43.

- [ ] Executive approve/approve-with-comments/reject/reject-with-comments persists the contribution and reviewed version.
- [ ] Route executive-approved cases into the distinct CFO/funding workflow.
- [ ] Record the final authorization, budget and indicative pipeline date.
- [ ] Create exactly one linked project after final required approval; no early or duplicate project.
- [ ] Preserve returned/rejected cases, reviewer comments and history; reassess material changes.
- [ ] Resolve role/quorum/delegation rules through Q05, not invented identities or hidden defaults.

### T06 — Projects, existing segments and value-stream relationships
Sources: V12–V13, V17, V33–V34, V40–V43.

- [ ] Place the authorized project under its previously associated business segment.
- [ ] Keep the established segment experience; do not redesign it unnecessarily.
- [ ] Link outcomes, OKRs, key results, KPIs and project-level metrics to the investment.
- [ ] Navigate both directions between opportunity, case, project, segment and value stream.
- [ ] Show each project's contribution to the value stream and to the investment's value proposition.
- [ ] Use Value and Delivery as the project-facing lenses where approved.

### T07 — PMO Agent, delivery contribution and AIOps
Sources: V17, V37–V40, V42–V43.

- [ ] Provide a first-class PMO Agent destination.
- [ ] Put overall project/delivery statistics, DevOps DORA and AIOps there.
- [ ] Drill aggregate metrics into the actual contributing projects and relevant periods.
- [ ] Keep investment-level AIOps evidence available from Business Cases.
- [ ] Distinguish the regulatory DORA case from DevOps DORA measures.
- [ ] A permitted project change updates its PMO contribution and downstream value analysis.

### T08 — Shared KPI/OKR registry and measurement
Sources: V02–V04, V12–V14, V17, V39, V43.

- [ ] Support Enterprise, Segment and Project ownership levels independently of business-record associations.
- [ ] Link a measure to Enterprise, Segment, Project, Business Case and Opportunity where relevant.
- [ ] Preserve objective/key-result/KPI lineage, baseline/current/target, unit, direction, period and accountable owner.
- [ ] Keep list, detail, project and value-stream calculations consistent after changes.
- [ ] Ask Q08/Q09 before choosing target-edit permissions or aggregation formulas.

### T09 — Skills catalog, versions and inspectable use
Sources: V10, V12, V14, V23, V33, V41–V43.

- [ ] Business detail includes skill name, description, narrative, business value, agents using it, applicability, owner/contact, strengths/limitations and where used.
- [ ] Technical detail includes instructions, rules, expected inputs/outputs, usage guidance and version history.
- [ ] Allow multiple applicable skills per opportunity/case/project.
- [ ] Expose the exact skill/version/rule behind a gap, HOLD, recommendation or rejection rationale.
- [ ] Preserve historical assessments when a revision is published; ask how revisions are adopted and when reassessment runs.
- [ ] Resolve native runtime capability and rule-enforcement boundaries rather than pretending a prompt editor provides either.

### T10 — Independent agents and event-driven operation
Sources: V12, V16, V41–V44.

- [ ] Agents operate independently in the approved scope; not merely on a user's chat question or “generate insights” click.
- [ ] Resolve Q02/Q03/Q07: agent identities, triggers, schedule, writable fields, limits and escalation.
- [ ] Support the owner's requested generated-data activity, project changes and changes affecting approved opportunities.
- [ ] Record the initiating event, affected record/version, before/after values, responsible agent, applicable skills, analysis and downstream work.
- [ ] Recalculate numerical measures on committed data changes; run AI analysis on meaningful changes rather than every keystroke.
- [ ] Route dependent analyses through explicit events so agents react to actual changes, not a prewritten story.
- [ ] Handle duplicate events, interruptions, retries and agent loops without repeated writes, approvals or charges.
- [ ] Keep pause/status/error visibility; do not claim a local simulator proves autonomous production agents.

### T11 — Simulation with actual consequences in the approved demo scope
Sources: V12, V16, V43.

- [ ] Ask Q06 before choosing distributions, allowable ranges, affected fields and current-record versus scenario behavior.
- [ ] Generate and retain actual input changes; do not fake “random” variation using a fixed narrative.
- [ ] Support relevant approved opportunities and projects as selected by the owner.
- [ ] Show the change log and calculated effect on KPIs, delivery, value and risk.
- [ ] Have agents assess those changes and create the appropriate recommendations, alerts or HITL work.
- [ ] Human approval/rejection must change the related record/state and subsequent analysis according to the confirmed policy.
- [ ] Provide repeat/reset/adopt behavior only after clarifying the intended semantics.

### T12 — Actionable HITL and Human-on-the-Loop inbox
Sources: V12, V16, V33–V34, V41–V44.

- [ ] Make the inbox visible and explicitly named; resolve Q04 for approval work versus oversight activity.
- [ ] Populate it from actual assessment, approval, agent and simulation events; do not show only past notification history.
- [ ] Each action includes the linked record, requested decision, reason, evidence, skill/version, proposed change, before/after impact and accountable reviewer.
- [ ] Support confirmed approve/reject/defer/request-information actions and required comments.
- [ ] Persist decisions and update the underlying case/project/opportunity and queue state.
- [ ] Trigger recalculation, agent reassessment, recommendations and notifications from the human action.
- [ ] Keep pending, completed, rejected and deferred history inspectable; prevent duplicate/stale decisions.
- [ ] Demonstrate both an approval-required item and oversight-only agent activity after Q04 is answered.

### T13 — Notification Center
Sources: V16, V43.

- [ ] Notifications, not email, show what was sent, what is waiting and what has been acted upon.
- [ ] Link notifications to their source event, record and HITL decision where applicable.
- [ ] Keep notifications distinct from approval authority and the actionable work queue.
- [ ] New findings and human decisions produce traceable follow-up notices without duplicate flooding.

### T14 — Project-specific questions and value intelligence
Sources: V04, V10, V12, V16, V41–V43.

- [ ] Ground questions in the selected investment, linked measures, evidence, decisions and current state.
- [ ] Respond to changed project/opportunity inputs rather than reuse stale answers.
- [ ] Show current value, potential leakage and improvement recommendations using confirmed definitions.
- [ ] Connect recommendations to scenarios, proposed actions and human review where appropriate.
- [ ] Ask for missing values instead of inventing financial facts or silently estimating.

### T15 — End-to-end acceptance and completion
Sources: V18–V32, V42–V46, V63–V69, V71 and all prior functional sources.

- [ ] Run the full opportunity → agent gap → HOLD → response → Business Case → executive → CFO → project → segment → PMO → value-stream path.
- [ ] Run direct Business Case intake through the same required funding gates.
- [ ] Run an autonomous event → changed data → metrics → agent finding → HITL action → actual update → subsequent insight/notification path.
- [ ] Run genuine randomized simulation through agent and human consequences.
- [ ] Verify agent failure, missing inputs, rejected requests, duplicate events, stale approvals and concurrent updates.
- [ ] Verify tenant isolation, permissions, persistence, native runtime and responsive interactions at the actual implementation layer.
- [ ] Review the complete experience with the owner; do not infer acceptance from individual screen success.
- [ ] Leave every unresolved or unverified item unchecked and explain exactly what remains.

### T16 — Preserve existing Business Case visuals and agentic framework
Sources: V28–V32, V42, V45–V47; original screenshots.

- [ ] Use the actual existing Business Case components as the source; do not recreate a visually different table/list in place of the widget inventory.
- [ ] Preserve square/compact widget geometry, original typography, status colors, metric colors, borders, tab treatment and stakeholder decision blocks.
- [ ] Retain the owner-approved main-page direction rather than apply another global palette change.
- [ ] Compare the widget inventory against `image_1792478544652.png`, Investment against `image_1792478578437.png`, and the Go/No-Go, Stakeholders, Pipeline, AI Insights and AIOps screens against the remaining original images.
- [ ] Inventory the existing agent orchestration/cascade, lifecycle controls, query-backed data, telemetry, recommendations, notifications and automatic refresh behavior before production integration.
- [ ] Keep the actual existing APIs, event subscriptions, tenant scope, source data and dynamic updates; connect the revised screens to them rather than replace them with sandbox state.
- [ ] Preserve calculation functions, approval sequencing, project creation, skill/rule adoption, evidence and historical decisions unless the owner explicitly changes them.
- [ ] Mark sandbox-only adapters clearly in the handoff; never migrate a local no-op or sample provider as if it were the production implementation.
- [ ] Run before/after tests demonstrating that data changes still trigger the existing downstream behavior, and that the new workflow adds its required connections.
- [ ] Do not describe inventory or a typecheck as proof that the complete agent framework has passed regression testing.
- [x] Keep the same master handoff filename and add later owner wording verbatim; do not silently replace source quotations with a new summary. Evidence: `allianz-vro-owner-verbatim.md` preserves the owner’s later flow, metrics/VDT wording, form answers and supplied screen images.

### T17 — Data handoffs, non-regression integration and readable connected experience
Sources: V12–V17, V33–V34, V40–V47.

- [ ] Document and verify the field/relationship handoffs below against actual existing schemas and services before changing production.
- [ ] Retain existing orchestration, lifecycle APIs and query subscriptions; add missing connections instead of replacing the runtime with local UI state.
- [ ] Pass one record's evidence, decisions, funding, ownership and measures through the journey; do not maintain unrelated copies per screen.
- [ ] Preserve changed-data → recalculation → agent analysis → human action → updated record → subsequent analysis/notification behavior with integration tests.
- [ ] Compare the existing application's typeface and rendered sizes with the integrated screens; correct actual small type as well as inspect canvas scaling.
- [ ] Ensure every screen explains the record type, current stage, value proposition, relationships and relevant next action; do not assume users understand an unlabeled table.
- [ ] Obtain owner acceptance of both readable visual continuity and working dynamic behavior before replacing any current navigation.

## Logical data contract — fields that must pass, not a proposed database migration

The table describes information continuity required by the owner's flow. Use existing models/services where they already provide it. These names are conceptual, not authorization to invent table names, schema migrations, new formulae or service endpoints. Ask the owner when meanings, ownership, permission or aggregation remain unresolved.

| Handoff | Information carried or referenced | State/action and observable proof |
|---|---|---|
| Opportunity capture → assessment | Stable opportunity identity; name/problem; proposed operating/value outcome; sponsor/owner; segment; proposed stream; investment classification and CapEx/OpEx treatment; proposed costs/dates; risks/dependencies; criteria; evidence; proposed OKRs/KPIs/measures. | Applicable agent/skills evaluate this record's inputs. Findings identify missing information, rule/version and evidence rather than supply generic prose. |
| Assessment → intake human review | Same opportunity/version; answered questions; skill versions; findings; requested information; go/no-go criteria; human note and decision. | HOLD/NO-GO retains rationale; GO creates or links one Business Case. No project exists merely because intake passed. |
| Intake → Business Case | Originating opportunity link when one exists, collected facts/evidence/assumptions, sponsor/owner, segment/stream and proposed measures. | The Business Case has its own identity and review state while retaining upstream lineage. A direct case has no invented opportunity. |
| Business Case → executive review | Current investment proposal/version; financial model; focal value; alternatives; risks; criteria/evidence; skill findings; stakeholder comments. | Executive contribution, decision, comments, reviewer and reviewed version remain inspectable. Executive approval is not final funding authorization. |
| Executive → CFO/funding review | Same case/version and executive decision; requested funding; supporting model/evidence; conditions; proposed pipeline date. | The authorized funding decision is distinct and retains actual approver evidence. Required eligibility and review rules must be confirmed. |
| Final funding → Project | Stable case link and optional opportunity link; approved budget/date; approved scope; owner/sponsor; segment; value stream; associated outcomes/OKRs/KPIs; relevant conditions and baseline evidence. | Exactly one linked project is created and appears under its assigned segment. Do not copy a case card into an unrelated project inventory. |
| Project → Segment / PMO / Value Stream | The same project identity and current measures, delivery inputs, budget, operational evidence and investment lineage, with measurement periods. | Views derive their contributions from those records. Stream header expands the actual contributing projects; PMO aggregate drills into them. |
| Changed project / approved opportunity → agents | Attributable change, before/after input, record/version, origin, relevant measurement/evidence and applicable skill versions. | Permitted metrics recalculate; meaningful committed changes trigger dependent analysis. Exact field-write authority remains Q02, not an assumed blanket permission. |
| Agent finding → Action Inbox | Linked record/version, proposed action, reason/evidence, applicable skill/version, requested reviewer, affected fields and expected impact when established. | Approval work is actionable and distinguishable from oversight activity and notification history. |
| Human decision → record / agents / notifications | Decision, comments, responsible reviewer, reviewed version, permitted resulting update and originating finding/request. | Apply the approved update once, close/update the work item, recalculate, reassess and generate traceable follow-up notices. Reject/defer retains history without applying the proposed change. |
| Simulation → same consequence chain | Actual generated input changes, selected records, retained scenario/change log, agreed ranges and any adoption decision. | Results derive from those inputs; agents and humans respond to actual events. Do not substitute canned “random” storylines or silently choose write/adoption semantics. |

## How the existing application is integrated without discarding it

1. **Baseline the current app:** identify its current source components, APIs, queries, lifecycle states, agent listeners/cascades and working user actions. Record baseline tests and owner-visible examples.
2. **Reuse presentation:** extract the existing widgets/tabs and source styles. Adapt presentation around the agreed flow; do not recreate the app from screenshots or move sandbox stubs into production.
3. **Bind to existing data:** replace the prototype's local record adapters with the real application's tenant-scoped services and shared cache/event updates. Preserve authoritative identities and history.
4. **Connect the missing handoffs:** implement the confirmed intake, review, funding, project and value relationships against that runtime. Ask about conflicts with existing rules before changing them.
5. **Verify dynamic behavior:** demonstrate actual permitted data changes propagating through calculations, existing agents, reviews, recommendations and notifications. A mock activity feed is not evidence.
6. **Accept before switching:** compare original and revised presentation and run baseline plus new-flow regression tests. If a current function is missing or broken, integration is not complete.

This is the preservation approach, not a blanket guarantee already proven. The production sources have not been replaced by the Design prototype; complete non-regression certification remains required.

## Build handoff preservation contract — V45

The implementation agent must inspect the working prototype source and tests, not rebuild from screenshots alone:

- Entry point: `artifacts/mockup-sandbox/src/components/mockups/allianz-value-journey/ConnectedJourney.tsx`.
- Established accordion and project-derived totals: `_SourceStreamCard.tsx` in that same directory.
- PMO contribution module: `_PmoWorkspace.tsx`.
- Shared KPI and skill registries: `KpiWorkspace.tsx`, `_SkillCatalog.tsx`, `_JourneyRegisters.ts`.
- Original production widget/detail source: `client/src/components/BusinessCaseAssessment.tsx`; original lifecycle companion: `client/src/components/BusinessCaseLifecycle.tsx`.
- Existing production orchestration to preserve and verify: `client/src/lib/agentOrchestrator.ts` and `client/src/lib/agentCascade.ts`.
- Sandbox source-derived Business Case presentation: `_SourceCaseWidgets.tsx` and `_source-case-widgets.css`; it adapts records/callbacks rather than replacing approval logic.
- Existing whole-journey pointer check: `.agents/outputs/vro-prototype-verification.mjs`.

Retain and test these invariants when moving from local state into production services:

1. A Value Stream is a business-value grouping with a proposition and contributing records, not an opportunity or project stage.
2. Clicking its title changes expanded state; it must not accidentally navigate away or collapse when clicking a project link.
3. Project counts, budgets and drivers come from the linked records; do not substitute independently hardcoded card totals.
4. An opportunity's intake approval produces a linked Business Case, not a project.
5. Executive approval advances to separate funding review; final required funding approval creates exactly one project.
6. That same project is discoverable under the assigned segment, PMO and Value Stream, with its originating case and optional opportunity.
7. Human decisions change pending inbox state and preserve review history.
8. Editable measures and skill revisions remain associated with the same records across navigation.

Production integration may adapt components to the application's architecture, but must preserve the confirmed visible interactions and domain behavior. Local React state does not prove durable storage or authenticated authority; replacing it must add those capabilities, not remove the connected behavior.

Before declaring the handoff implemented, run the accordion checks and the full connected-investment test against the actual built application. Show the owner the evidence. A source-file fingerprint identifies the handed-off code version; it is not a substitute for behavioral regression tests.

## Current state — do not misrepresent it

The current Design sandbox demonstrates parts of the connected journey. It has an Action Inbox with local pending Opportunity and Business Case decisions, Approval and Oversight tabs, and a separate Notification Center. It also demonstrates posted measure changes and opt-in bounded random measurement events, followed by normalized-progress calculation, two sequential rule checks and a human-review proposal. A human approval creates a project follow-up; rejection preserves the rationale without that follow-up. This is local prototype behavior, not durable authorized cross-session review or independent AI-agent execution, and does **not** complete T10–T13. Production adoption, genuine inference, an independently editable/versioned policy runtime and shared persistence remain required.

Do not check these tasks as complete until the implemented behavior and the owner's relevant answers support that conclusion.

### T18 — Value overview metrics and accessible, working preview
Sources: V45–V62, V68–V71.

- Retain the compact Opportunity / Business Case / Linked Project summary and the original expandable Value Stream cards.
- Order the home as compact value summary → primary Value Streams accordion → five VRO objectives, all on the same workspace. The stream propositions and their linked records lead; objective measures remain on the page without displacing the stream cards.
- Keep that compact summary above Value Streams. The stream card remains the business value proposition with its actual linked opportunities, cases and projects; title-click expands/collapses those records, while record links and the separate Explore action navigate without changing the accordion.
- Show planning value, benefits realization, investment return and Finance-validated value from connected records, not independent placeholder headline numbers. Specify financial basis, periods, coverage and aggregation; do not conflate forecast benefits with Finance-validated realization.
- Derive workload volume from saved scenario-driver volumes; never solve backwards from a target savings headline. Use stable work-type assumptions, not project-ID randomization. Count a project as AI-enabled only when its work explicitly uses AI; broader digital/cloud/analytics work may be technology-enabled without being mislabeled AI.
- Weight service-level achievement by assessed service volume, and aggregate quality as volume-weighted actual versus target. Exclude projects without service measures from those denominators. Keep direct cash contributions separate from released capacity and vendor savings; deduct contract-rate deviation once when calculating net contribution.
- Make the formula, inputs and period available from the compact summary using the existing outcome-detail experience; do not require an executive to infer the basis from a headline card or invent a new formula.
- Put portfolio-level delivery, project-risk and DORA/AIOps analysis in the PMO Agent, not as a competing right-hand delivery dashboard on Value Home. Keep stream-level project drivers only when they are genuinely tied to the linked work. Provide accessible alternatives and explicit treatment of missing dimensions; complexity and time remain separate possible lenses, and delivery predictability must not be relabeled as either.
- Clicking a stream title must expand and collapse its contributing projects; its separate Explore action opens stream detail. The section is Value Streams, not “Business context → case → project.”
- Preserve the original square Business Case widgets, colors, typography, tabs and business behavior. Inspect existing source and verify record identity, not just similarly named entities.
- Keep the selected preview accessible. Restore a ready frame to Live, focus that existing frame and do not create replacements or move its geometry.
- Wait for active-company resolution before rendering tenant-specific counts or “no streams” states; show a loading state while company and portfolio requests are unresolved.
- Prototype metric formulas currently include investment-weighted linked-case ROI and mean normalized KPI target progress. These are demonstrated calculations, not approval of their use as production aggregate accounting definitions; ask the owner about basis, periods and approved agent-write fields.

## Mandatory build contract — event-driven agents are functional scope, not decorative screens

Source: V51 together with T10–T15. These requirements must be implemented and verified in the application; do not remove them because the preview has a rule demonstration.

1. **Commit before analysis.** A draft edit must not create an agent run. A saved event identifies the tenant, record, measure, previous/current observation, baseline/target version, actual actor/source and event identity. Derived measures recalculate from that committed event.
2. **Value agent.** Consume the affected measurement and its approved value case, measures, evidence and Skill versions. Identify the changed outcome, potential value effect/leakage, missing evidence and a proposed response. Distinguish deterministic calculation from genuine AI inference and keep provider failures visible.
3. **Delivery agent handoff.** Consume the same event and the value finding, then read that project's delivery/risk/capacity context. Preserve the shared event and originating Skill/version references; do not manufacture a separate unrelated recommendation feed.
4. **Human gate.** A proposed action enters the same Action Inbox with before/after effects, evidence, accountable reviewer and reason. Apply only the confirmed decision through the actual authorized record transition; human sign-off is not an AI assertion.
5. **Consequences.** A committed decision updates the related project/action, records the decision, recalculates affected views and emits the relevant subsequent analysis and Notification Center record. Whether to rerun AI depends on agreed materiality; a refresh or keystroke must not duplicate paid analysis or reviews.
6. **Concurrency and history.** Duplicate submissions must not create duplicate actions. A newer measurement or policy revision must invalidate stale pending advice before approval. Preserve the old observation, run and decision history rather than rewriting what the agent originally used.
7. **Versioned policy.** Bind each run to an immutable, inspectable Skill/rule version. Publishing a changed approved policy affects future eligible runs without relabeling prior results; an editable catalog description is not, by itself, an executable policy update.
8. **Simulation.** Opt-in random events traverse the same calculation, analysis, review and consequence path within the confirmed scenario scope. Ask about reset/adoption/replay semantics; do not silently treat a random event as a source-system update.
9. **Acceptance proof.** Demonstrate a meaningful posted event and a randomized event, each followed to an actual decision and resulting project state, audit history and notification. Test below-threshold changes, stale decisions, duplicates, rejection, runtime failure and authorized access after reload.

### Demonstration defaults are not owner-approved production policy

The local demonstration currently uses an 8-percentage-point progress-change threshold, an 8–20% baseline-to-target-span random step, bounded readings and an eight-character rationale minimum. These explain how the preview behaves; they are not answers to the unresolved owner questions about materiality, auto-write fields, reviewer authority or simulation semantics. Confirm those decisions before enabling production behavior.

The preview's two “agents” are synchronous rule-guided checks. They do not establish independent scheduling, real AI reasoning, native Claude Skill execution or shared backend writes. The implementation agent must ask the owner the unresolved questions and deliver those functional requirements explicitly rather than copy the demonstration and call it complete.

## Reference fidelity is an acceptance requirement

Source: V52 and the original screenshots, not an invitation to invent another redesign.

- Review every supplied image and identify whether it is a product-screen reference, a reporting/task-state reference or a third-party catalog reference.
- Keep Business Case Investment, Go / No-Go, Stakeholders, Pipeline, AI Insights and AIOps in the familiar source-derived visual structure; retain the applicable controls, decisions, evidence and linked records.
- Restore expandable Pipeline phase rows, not just static phase headings. Opening a phase must reveal relevant phase details without losing the selected Business Case or its project links.
- Keep the existing Value Stream title accordion, project list and separate detail action.
- Match the Skills Library catalog/card/detail/source-file organization from the supplied references, while retaining the owner's explicit requirement for business narrative, value, consuming agents, ownership, usage and technical information.
- Preserve existing application colors, readable type and connected behavior. Ask the owner if an unresolved reference conflicts with that direction; do not silently globally restyle the application.
- Record the image-to-component mapping and actual verified interactions in the coverage document. A thumbnail or a heading that resembles the reference does not establish functional equivalence.

Confirmed visual decision, V53: Skills Library uses Allianz colors with the reference catalog layout. The dark SkillsMP palette is not the requested implementation. This resolves Q12; it does not approve every current visual detail or close unrelated workflow/runtime questions.
