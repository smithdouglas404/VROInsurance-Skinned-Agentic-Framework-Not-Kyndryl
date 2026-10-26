# Monday VRO consolidated execution prompt

**Status:** Working execution brief. The owner-provided source remains preserved verbatim; this file adds the owner-confirmed VRO requirements and safety corrections needed before treating a Monday board as complete.

## Source and connection

- Base prompt: `attached_assets/Pasted-Act-as-an-Enterprise-Solutions-Architect-specializing-i_1792994189256.txt`. It is byte-identical to `..._1792990837877.txt`; both are 127 lines. Keep the attached source unchanged.
- Use the connected **Monday Demo MCP** for board provisioning and board read-back. When implementing application runtime sync, use Monday GraphQL API with `MONDAY_API_TOKEN` stored in Replit Secrets; that runtime sync is not yet implemented. Do not expose or copy the token, and do not use OAuth Client ID/secret for this single-workspace demo.
- Target workspace: **Insurance VRO & PPM Hub**, open workspace ID `18183229`.
- The existing board ID `18437060319` is an empty public board in Main, actually named **Insurance VRO & PPM Hub** with one generic group. It is not the requested private intake board or a completed VRO workspace board. Do not claim it is private, do not add real/synthetic records to it, and do not delete it without owner confirmation.
- Four private boards have now been provisioned in the target workspace: **Allianz Project Opportunity Intake** (`18437064618`), **VRO Opportunities & Business Cases** (`18437063600`), **Insurance Project Execution Portfolio** (`18437063693`), and **VRO KPI & Value Metrics** (`18437064059`). The earlier public Main board (`18437060319`) remains empty and untouched.

## Deliverables and lifecycle

The following private structures are provisioned in the target workspace. The dedicated intake board is the crowdsourced entry/pre-validation source; the lifecycle board holds the VRO pipeline and cases. Continue with the remaining form, agent, plan, mapping and runtime behavior; do not describe board creation alone as a working lifecycle:

1. **Allianz Project Opportunity Intake**: `New Submissions`, `Needs More Information`, `Ready for VRO Review`, `Potential Duplicate — Human Review`, `Closed / Withdrawn`. It contains the required title, description, segment and opportunity-type fields; optional values, regulatory nature, supporting files and agent evidence fields.
2. **VRO Opportunities & Business Cases**: `Stage 1: Opportunity Intake`, `Stage 2: Active Business / Investment Cases`, `Stage 3: Approved & Handed Off to Projects`, `Archived / Deferred`.
3. **Insurance Project Execution Portfolio**: `Draft / Pending Approval`, `Planning & Setup`, `In Delivery`, `Completed / Realizing Value`, `Rejected / Returned`.
4. **VRO KPI & Value Metrics**: `Organizational KPIs`, `Business Segment KPIs`, `Project KPIs`. Each KPI is defined once and classified Organizational, Business Segment or Project level. Fields include metric definition, baseline, current, target, modeled and Finance-validated actual values, unit/currency, direction, reporting period/source, status, segment, Value Stream, objective and evidence.
5. Relationship columns connect intake↔VRO record, cases↔projects, cases/projects↔KPIs, KPIs↔direct projects and indicative projects, and parent KPI/driver nodes. Keep Monday's links as source relationships; the VRO temporal graph remains the canonical cross-source history.

The default Monday `Name` column is the case/project/KPI title; the API does not permit renaming that system column. Do not add a second title field just to work around the label.

Use the private **Allianz Project Opportunity Intake** board as the designated submission/pre-validation source; any WorkForm access still needs to be built and tested. After the opportunity passes requiredness and the VRO human review, link it to its VRO lifecycle record in **VRO Opportunities & Business Cases**; Stage 1 there is the admitted VRO opportunity pipeline, followed by Business/Investment Case and then approved Project. Preserve **Project Opportunity → Business/Investment Case → approved Project** and the stable source relationship. A Business Case must have a confirmed segment; ordinary projects may be segment-linked without a strategic case. Never create or activate a project before the required human gate. Use one Financial Currency field consistently for related monetary estimates and project budget/value columns.

## Owner-required Project Opportunity intake

Required to submit: **title**, **basic description/problem statement**, **business segment** and **opportunity type**. Allow `Not sure yet` for segment/type so the intake can still be submitted for human clarification. Opportunity types: Innovation, Revenue generation, Cost reduction, Efficiency. Record regulatory nature separately (Yes/No/Not sure yet). Reuse the current Allianz segment values rather than replacing them with generic insurer divisions: Asia Pacific (Property-Casualty); Corporate and Other; Asset Management; German Speaking Countries, Central Europe (Life/Health); Western & Southern Europe (Life/Health); Asia Pacific (Life/Health); Global Insurance Lines, Anglo Markets, Iberia, Latin America, Africa (Life/Health); Property-Casualty; Life/Health; German Speaking Countries, Central Europe (Property-Casualty); Western & Southern Europe, Allianz Direct, Allianz Partners (Property-Casualty); Global Insurance Lines, Anglo Markets, Iberia, Latin America, Africa (Property-Casualty); USA (Life/Health); Not sure yet.

Capture:

- Submitter, line of business, strategic-opportunity designation, initial strategic-fit score and VRO workflow status.
- Optional indicative implementation cost, annual value, investment ask, ROI, currency, expected value-realization metrics and value-realization statement.
- Multiple supporting files, including common office documents, spreadsheets, presentations and images. Preserve source IDs and attachment evidence.
- Keep the opportunity editable and crowdsourced; incomplete optional estimates do not block intake.

## Business / Investment Case additions

On progression from an opportunity, capture the source prompt's NPV, payback, combined-ratio impact, underwriting/risk complexity, actuarial/financial model sign-off, executive sponsor and evaluation summary, plus:

- Segment and Value Stream; business-case and project type; baseline and target KPI/OKR references, units, direction and periods.
- Investment breakdown by category and time period; benefits, costs, assumptions, dependencies, risks, stakeholders, evidence, and review history.
- Multiple KPI/OKR relationships where applicable. A KPI can be organizational/business-level or project-level; retain both classifications and show linked projects.
- Source/version fingerprints and immutable decision snapshots.

## Execution project additions

Retain the source prompt's project lead, approved budget, spend, progress, delivery health, completion date and key risk indicator. Add:

- Segment, Value Stream, linked approved case, linked KPI/OKRs, strategic/non-strategic classification, and use-case versus traditional-project type.
- Draft, Pending Approval, Rejected/Returned, Approved/Ready and Active lifecycle states. Program Management must expose pending/draft work separately from active work; only approved projects are promoted into the active segment view.
- Explicit Waterfall or scaled-agile methodology. Use a methodology-matched plan template; never translate Waterfall phases into SAFe increments or infer a methodology.
- A project template selection for new projects (including SAP and AI patterns). For use cases, preserve the project-only BMAD action and explicit Replit generation flow.

## Gatekeeping and AI

- One logical **VRO Agent** owns lifecycle Skills/Jobs, evidence, memory policy and audit trail. Do not create separate Opportunity and Business Case domain agents.
- Monday-native AI may run bounded pre-validation jobs for opportunity intake and Business Case review. It may identify missing fields, likely duplicates, calculation inconsistencies, risk tags and strategic-fit evidence; attach evidence and uncertainty to every finding.
- AI findings are proposals only. It may not approve/reject a case, advance a formal stage, activate a project, alter Finance-validated actuals, or overwrite owner-entered source facts. Formal approval remains in the VRO Action Inbox and is mirrored to Monday.
- Recheck requiredness, duplicate candidates, role permissions and source version at submit/review time; do not rely on prompts as access control.

### Verified Monday-native setup — 2026-10-26

The connected Monday Demo MCP successfully created one real platform agent, **Allianz VRO Agent** (`563583`), using Monday's native Agent management commands. This is one agent with three scoped Jobs, not the two separately named agents in the source prompt:

1. **Project Opportunity pre-validation** — trigger configured for a newly created intake item on board `18437064618`.
2. **Business Case financial and risk review** — watches Stage Status changes on board `18437063600`; instructions run the review only when the current stage is `Business Case Under Review`.
3. **Project health and modeled value review** — watches Progress % and Delivery Health changes on project board `18437063693`.

The Opportunity Job checks title, basic description, segment and type (accepting the owner's `Not sure yet` choice); Line of Business and Estimated Annual Value remain optional follow-up context. It returns evidence-backed duplicate candidates and a proposed strategic score without rejecting, merging or moving records. The Case Job reviews currency-compatible financial inputs, treats ROI above 10x and Combined Ratio impact above 2 percentage points as owner-configured review flags only, grounds risk tags in record evidence, and drafts a two-sentence summary without setting sign-off. The Project Job uses the supplied progress/health formula only for **Modeled Value at Current Delivery Health**, with operands and missing-input checks; it never writes to Realized Financial Value or actuals.

The agent has read-only access to the four provisioned intake, case, project and KPI boards. Monday's Duplicate Finder, Project Risk Insights and Executive Summary skill-attachment calls returned success, but the current API cannot independently list skills attached to a particular agent. The agent is currently **INACTIVE**, all three Jobs and all four triggers are **disabled**, and no board records have been changed or analyzed. Identity, state, Jobs, triggers and board permissions were read back after configuration; the global identity is present and the agent remains inactive.

Do not activate the agent or enable Jobs until the write boundary, trigger behavior, auditability and review experience have been verified. The current MCP agent-management surface grants board-level READ/READ_WRITE access; a least-privilege write path for recommendation-only fields has not been verified. Monday documents this Agent API as a developer/preview surface without a stable public GraphQL equivalent. Treat the current configuration as a real but inactive demo-account proof of capability, not as production-ready automation. One configuration update unexpectedly surfaced the agent as ACTIVE and a subsequent read showed its identity blank; it was explicitly deactivated, its global identity was reapplied last, and the final read confirmed identity present and state INACTIVE. Re-read agent identity/state and Job/trigger enabled flags after every configuration change.

## Value, synthetic examples and accounting boundaries

Use the sample cases and projects in the source prompt only as isolated planning examples. Preserve their inputs and links, but do not present fabricated values as reported Allianz results. No records have been seeded yet; first verify relationship targets and the human gate representation, then create only records that do not fabricate an approval or Finance actual.

The source's progress-weighted equation is a **modeled value at current delivery health**, not realized financial value:

`modeled value = target financial value × (progress ÷ 100) × delivery-health multiplier`

Keep `Realized Financial Value` blank unless evidence supports an actual outcome and Finance validates it. Keep forecast, capacity, modeled value, cash-converted benefit and Finance-validated realized value distinct. Do not let a progress percentage write into an actuals field.

## Mapping, imports and temporal graph

- Map Monday boards and approved Excel/Office uploads into the same versioned VRO ontology. Persist source system/board/item IDs, mapping version, source revision, effective time, recorded time, and file/sheet/row/cell or page evidence where available.
- Preview creates, updates, links, ambiguous matches and unmapped fields before applying. A human confirms uncertain entity and relationship matches; never guess a project-to-case, segment, Value Stream or KPI link.
- Keep historical values and relationship changes; do not overwrite approved snapshots. Use idempotent processing, conflict review, retries and loop prevention for any two-way sync.
- The central Admin Import Center owns document upload, mapping, preview and audit. Do not claim a chat MCP connection alone provides unattended application sync.

## Acceptance before declaring this build complete

- Read back the actual workspace, board names, visibility, groups, column IDs/types/options and board links using Monday Demo MCP. The four private board IDs/groups, active Allianz segment options and relationship-column targets are read-back verified. Before seeding, verify item-level links and confirm no approval or Finance-actual state is being fabricated.
- Verify required Opportunity fields in the real intake submission route; board-column descriptions alone are not enforcement.
- Verify Business Case and Project fields, all gate states, segment/Value Stream/KPI links, project templates and plan profiles.
- Seed and link only the source's sample records after schema verification; read back every item and relation.
- Verify modeled values separately from actuals, and do not publish a sample result as Finance-approved.
- Update the single master checklist and handoff with each read-back result. Keep every unverified item open.
