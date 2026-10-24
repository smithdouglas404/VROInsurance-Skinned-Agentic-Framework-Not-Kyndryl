# Allianz VRO — Presenter’s Demo Walkthrough

## The promise

> We connect an AI investment to measurable operating improvements, help the business convert those improvements into value, and give Finance a traceable basis for validating it.

**Companion deck:** [Client presentation and speaker notes](../presentations/allianz-vro-client-presentation.md).

**Suggested duration:** 15–20 minutes after the presentation; allow another 10 minutes for questions.

**Demo principle:** Show one connected investment, one meaningful change, one human response and the resulting measurement/review trail. Do not tour every feature.

---

## 1. Readiness checklist — complete before the client session

This is a runbook, not a claim that the live session has been rehearsed. The current dashboard shows 4 Opportunities, 28 Business Cases and 27 value-linked projects. The remaining 30 projects stay in Segments and PMO without a Business Case link (57 projects total). Review the selected case’s current stage, project link and reviewer assignments during rehearsal; these counts do not prove that a specific approval flow has been completed.

- [ ] Confirm the selected company is Allianz.
- [ ] Confirm the main dashboard and relevant value stream load.
- [ ] Prepare a policy-amendment value case through the existing intake flow.
- [ ] Select the intended existing Allianz segment and value stream; do not invent a new reporting segment.
- [ ] Record the case name, case ID, linked project ID, stream and URL in the session sheet below.
- [ ] Open the Allianz development workspace and select the Admin or CFO persona in its development role selector. This preview workflow does not use a browser-session sign-in and is not production authentication. The approved demo path allows the same Admin to sponsor and approve; use CFO to demonstrate the alternate funding authority.
- [ ] Verify any named reviewer assignments before the session.
- [ ] Complete guided discovery and required answers before preparing an investment packet.
- [ ] Rehearse approval/project conversion once; use the already-converted case during a short client session.
- [ ] Confirm the project links and measurement relationships after conversion.
- [ ] Prepare an open conversion action in the appropriate benefit workspace.
- [ ] Rehearse the exact measurement change and confirm it crosses the attached skill’s configured threshold.
- [ ] Verify managed-Claude availability using the intended contextual question.
- [ ] Confirm that the response, review and notification can be found again after refresh.
- [ ] Keep a separate draft case if demonstrating an investment decision live.
- [ ] Keep local simulation separate from shared monitoring and Finance decisions.

### Session sheet

| Item | Fill in during rehearsal |
|---|---|
| Case name / ID | |
| Accountable business segment | |
| Value stream / ID | |
| Converted project name / ID | |
| Sponsor identity | |
| Funding approver (Admin or CFO; same Admin permitted) | |
| Attached skill versions | |
| Baseline / target / starting current value | |
| Planned changed value | |
| Open conversion action and owner | |
| Linked benefit and baseline version | |
| Investment amount and benefit period | |

**Stop condition:** If the case is missing, access is insufficient or the provider fails, explain the specific limitation. Do not substitute a local simulation for a saved shared decision or claim a provider response that did not occur.

---

## 2. Navigation map

| Destination | Route | Purpose |
|---|---|---|
| Main dashboard | `/dashboard` | Executive value posture, pipeline and stream entry |
| Value cases | `/dashboard?tab=business-cases` | Opportunity intake, discovery and investment decision |
| VRO Agent | `/dashboard/vro` | Company-wide stream/project investigation and benefit context |
| Selected value stream | `/dashboard/vro?stream=STREAM_ID` | Existing stream with its contributing projects |
| Policy Amendment Automation | `/dashboard/vro/policy-amendment` | Detailed insurance workflow and financial scenario |
| Shared monitoring | `/value-operations?tab=monitoring&case=CASE_ID` | Measurements, events and contextual analysis |
| Shared review inbox | `/value-operations?tab=inbox&case=CASE_ID` | Decisions, assignments and review history |
| Notification Center | `/value-operations?tab=notifications&case=CASE_ID` | Sent, waiting and completed notification records |
| Skills | `/value-operations?tab=skills&case=CASE_ID` | Skill information, versions, tests and attachments |
| Project-linked operations | `/value-operations?project=PROJECT_ID` | Locate the lifecycle case linked to a project |
| VRO Framework | `/vro-framework` | Presentation material, not operational work |

Replace placeholders with the IDs captured during rehearsal. Use existing project and segment links rather than guessing their routes.

---

## 3. Act One — Establish the investment and accountability

### Step 1 — Start with the portfolio, not an agent catalog

**Open:** `/dashboard`

**Show:** “From opportunity to outcome,” forecast value, Finance-validated value, value at risk, the case pipeline, the five VRO objectives and existing value streams. Point out the published Group/segment anchors: FY2025 operating profit €17.374B, FY2026 target €17.4B ± €1B, Core RoE 18.1%, P&C combined ratio 92.2%, and Life/Health new-business margin 5.7% against a 5% ambition.

**Say:** “Leadership needs to see whether investments are producing outcomes, which benefits need attention, and who owns the next action.”

**Proof point:** The dashboard is the summary; deeper work remains attached to the underlying stream, case and project. It shows the 4 / 28 / 27 lifecycle counts, 30 projects without a Business Case link, the compact value cards and the five objectives with the expandable Value Driver Tree.

**Avoid:** Adding up all visible figures. Forecast, validated value and risk are different measures, and may refer to different subsets.

### Step 2 — Enter the business context

**Action:** Select the prepared value stream and open its contributing project.

**Show:** Accountable owner, business segment, objectives, measures and delivery context.

**Say:** “The stream explains the outcome; the segment explains ownership. Value and Delivery are two views of the same project.”

**Proof point:** Navigate to the existing segment context and back. Do not present the stream as a replacement segment or duplicate project.

### Step 3 — Inspect the value case

**Open:** `/dashboard?tab=business-cases`

**Action:** Select the prepared case.

**Show:** Problem, intended outcome, alternatives, investment, criteria, dependencies, risks, measures, sources and skill bundle.

**Say:** “We capture what value means before delivery starts. That commitment follows the investment into execution and later review.”

**Optional live intake:** Use **New opportunity** only if time allows. Do not enter a long form during the main walkthrough.

### Step 4 — Explain the two human gates

**Show:** **Approve for assessment**, guided discovery and the investment packet.

**Action, if rehearsed:** Run **Run guided discovery**, answer required questions, then **Prepare investment packet**. Use the authorized Admin or CFO for **Approve investment and create / link project**. The agreed demo path permits the same Admin who sponsored the case to approve it.

**Say:** “The first approval authorizes assessment. The second authorizes the investment. The agent prepares the decision; it does not grant spending authority.”

**Expected result:** The approved case converts through the existing project-creation/linking flow, and its project and measurement mappings remain inspectable.

**Short-session option:** Inspect an existing decision and linked project instead of replaying approval. Approval on the same case is not a repeatable animation.

---

## 4. Act Two — Prove how operating improvement becomes value

### Step 5 — Make the insurance example concrete

**Open:** `/dashboard/vro/policy-amendment`

**Action:** Select the rehearsed commercial-property/coverage-endorsement profile.

**Say:** “This is a request to amend an insurance contract. An administrative correction and a material coverage change require different treatment.”

**Show:** Applicable request fields, controls and review behavior.

**Expected result:** The selected workflow responds to its actual inputs and controls. A policy request decision is distinct from an investment or Finance decision.

### Step 6 — Walk through the financial bridge

**Show these annual scenario inputs:**

| Input / result | Value |
|---|---:|
| Contacts | 2M |
| Starting cost per contact | €6 |
| Containment | 15% |
| Handling-time improvement on remaining contacts | 15% |
| AI cost per contained contact | €1.20 |
| Self-service value | €1.8M |
| Agent-assist value | €1.53M |
| AI run cost | €360K |
| Net capacity value | €2.97M |
| Cash conversion assumption | 60% |
| Annual cash benefit | €1.782M |

**Say:** “This creates capacity. Converting that capacity into cash benefit requires specific business actions.”

**Calculation checks:** At 30% conversion, annual cash benefit is €891K. At 60%, it is €1.782M. Do not assert the old €1.64M total without a separate deduction. Do not promise six-month payback without the implementation investment and calculation basis.

**Then show the Value Driver Tree:** Group Operating Profit / Core RoE → Net Underwriting Result → operating drivers: automation rate, claims cost/speed and quality, FTE/cost per FTE, vendor-contract deviations and technology/AI run cost. The owner-supplied bridge is `Δ FTE efficiency × cost/FTE + third-party spend reduction − tech amortization`. The tree now also exposes annual amortization, pre-tax contribution, tax effect, after-tax contribution, project-to-service cost mapping and OE Growth / Margin Expansion / Capital Efficiency targets. Its capitalizable share, amortization period and tax rate are editable scenario assumptions—not Allianz-approved policy or published OE targets. Keep the application’s published P&C denominator as operating insurance revenue, not relabeled earned premiums.

**Scope check:** The policy model and value-case financial bridge may have different input structures. Do not imply they are synchronized automatically. Use an explicit project/benefit association and adoption path where supported; inspect the actual linked benefit before claiming a portfolio contribution.

### Step 7 — Expose a conversion dependency

**Action:** Open the prepared benefit and its conversion actions in the VRO workspace.

**Show one:** Workforce scheduling, vendor seat-band renegotiation or workforce consultation.

**Say:** “The operating KPI can improve while the benefit remains exposed. Here is the specific action, owner and date that explain the gap.”

**Expected result:** The action and its state are saved and visible in the benefit context. Accepting a recommendation or completing a task does not, by itself, post a Finance-validated benefit.

---

## 5. Act Three — Show the change, agent response and human decision

### Step 8 — Save a meaningful change

**Open:** `/value-operations?tab=monitoring&case=CASE_ID`

**Preparation example:** A higher-is-better measure with baseline 0%, target 15% and starting current 12%. Rehearse a decline to 6%; confirm the active skill’s rules treat it as material.

**Action:** Record the new dated actual with a note/reference using the authorized owner path.

**Say:** “We have changed the measurement—not simply asked the agent to invent an alert.”

**Expected result:** The saved measurement, before/after event and related calculated progress update. A material event queues analysis using the case’s pinned skills.

**Timing:** Saved commands update the shared state; imported source changes are reconciled on an approximately 15-second monitoring interval. AI completion depends on provider response time. Refresh or wait for the query update; do not promise instantaneous streaming.

**Source-managed measure:** Use its correction-request path instead. Do not overwrite an imported actual to force the demonstration.

### Step 9 — Inspect the explanation

**Show:** The originating event, relevant measurements, skill version, analysis status and recommendation.

**Ask one contextual question:**

> “What changed in this case, which approved outcome is exposed, and what should the business owner do next?”

**Follow-up:**

> “Separate delivery risk from value-realization risk. Which measurements and decisions support your answer?”

**Expected result:** A scoped answer grounded in the selected case and its saved context. Provider failure is shown explicitly; it is not a successful insight.

**Avoid:** Repeated paid requests just to vary the wording. Identical unchanged questions can reuse a cached answer.

### Step 10 — Take a human action and inspect the notification

**Open:** `/value-operations?tab=inbox&case=CASE_ID`

**Action:** Inspect the recommendation, supporting packet and reviewer. Enter a rationale and take one authorized action: approve, return, defer or reject.

**Say:** “The agent proposes. The accountable person decides. We preserve the decision and the context in which it was made.”

**Then open:** `/value-operations?tab=notifications&case=CASE_ID`

**Show:** Sender, recipient, related review, time and waiting/completed state as applicable.

**Expected result:** Review and notification history persist across refresh. No email is sent. An approved recovery action remains a plan until later measurements show an outcome.

### Step 11 — Demonstrate recovery or a governed amendment

**Recovery option:** Save a later dated measurement that satisfies the approved measure and relevant rule. Inspect recalculation and the response to the improved observation.

**Say:** “We judge the response by the next measurement, not by whether someone clicked Approve.”

**Amendment option:** Submit a baseline/target amendment with a reason; use an independent authorized reviewer. Show the earlier approved snapshot and the new revision.

**Say:** “If the business commitment changes, we preserve the old approval and review the amendment. We do not rewrite the original promise.”

**Finance distinction:** Investment approval, measurement progress, an accepted action and Finance validation of a specific benefit version are different events. Show the explicit benefit-review decision in the benefit workspace before describing an amount as Finance validated.

---

## 6. Reveal the expertise, then return to the outcome

### Step 12 — Inspect the skill behind the analysis

**Open:** `/value-operations?tab=skills&case=CASE_ID`

**Show:** Skill purpose, scope, instructions, controls, dependencies, tests, revision comparison and attached versions.

**Say:** “This expertise is inspectable and change-controlled. Activating a repository version does not silently change the skill used by an existing case or rewrite an earlier finding.”

**Optional:** Show a previously prepared revision and its fixture results. Do not activate a new rule during the primary walkthrough unless its effects have been rehearsed.

**Runtime wording:** Describe the current implementation as versioned application-owned instructions and enforced controls with the configured Replit-supported AI path. Native Claude Skills execution remains blocked by the gateway’s HTTP 405 response. Do not claim that a catalog entry, prompt or application validator is a native Skill run.

### Step 13 — Close at the portfolio

**Return:** `/dashboard`

**Say:**

> “We started with an investment and an accountable business owner. We followed it into operating measures, exposed a conversion dependency, inspected the agent’s response, and recorded a human decision. The VRO continues after go-live, giving the business and Finance a traceable way to manage value.”

Only describe a portfolio figure as changed if the linked/adopted benefit and its review actually changed. Do not promise that every scenario adjustment alters executive totals.

---

## 7. Optional simulation branch

**Entry:** Main dashboard → **Run simulation**.

Use the opt-in simulation to explore bounded changes, inspect event history, replay a seed and reset.

**Say:** “This lets us explore the causal response without changing the shared business records.”

Keep it separate from the shared walkthrough:

- Local simulation decisions do not become shared inbox decisions.
- Reset does not undo previously saved shared measurements or approvals.
- Do not claim the local scenario generated a shared notification or Finance sign-off.
- Use saved measurements in the shared case to demonstrate the shared human-review loop.

---

## 8. Presenter guardrails and success criteria

### Avoid these claims

- “Every project has been investment-approved.”
- “Capacity released is automatically cash saved.”
- “Approving the recommendation books the benefit.”
- “A policy endorsement approval is the same as Finance approval.”
- “The policy scenario, intake model and portfolio totals always synchronize automatically.”
- “Every source update generates an immediate AI call.”
- “A skill label proves native Claude Skills execution.”
- “A successful backend test means the signed-in browser journey has been rehearsed.”

### A successful demonstration leaves the client able to answer

1. What outcome did the organization invest in?
2. Who owns it, and where does it sit in the business?
3. Which operating measures support the benefit calculation?
4. What prevents capacity from becoming the intended benefit?
5. What did the agent identify, and what did a person decide?
6. Which baseline, skill version and evidence support that decision?
7. What can Finance validate, and what still needs action?

### Current verification boundary

Latest verification (2026-10-24): `npm run check` passed and the focused VRO accounting, service-map, OE-target and objectives suite passed 15/15. The rendered `/dashboard` and `/dashboard/vro` pages loaded without browser runtime errors; the current API returned 57 VRO projects and 32 total case records, presented on the dashboard as 4 Opportunities and 28 Business Cases. It reports 27 value-linked projects and 30 projects without a Business Case link. The three project-to-case links for AI Transformation, DORA and India JV resolve to their corresponding project names. This pass reviewed the rendered page, APIs and current walkthrough; it did not rehearse a new opportunity through both approvals and project conversion, or perform an owner-approved shared case-to-project action. Native Claude Skills execution remains blocked by HTTP 405. Do not claim a live approval rehearsal, a production release or full-suite verification from these checks. Recheck counts and assignments immediately before the client session.
