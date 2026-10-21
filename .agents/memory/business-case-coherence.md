---
name: Business Case go/no-go coherence
description: Why BC go/no-go scores must be signal-derived (not constants), and how the UI computes them — to avoid the "looks hardcoded" trap.
---

# Business Case go/no-go must be signal-derived, never constant

**Rule:** Each go/no-go criterion's score must derive from a project's REAL fields
(priority/status/risk, ROI, payback, plus a stable per-row offset), then a
decision penalty is applied, and the criterion *status* is computed from the score
via thresholds (met ≥72, partial ≥45, else not-met). The headline `go_no_go_score`
is always `count(met)/criteria.length`. Votes follow the decision (approved → all
approve, rejected → majority reject, review → ≥1 defer). Approved cases keep a
floor (only the financial + resourcing gates may dip → ~3/5..5/5) so they read as
green but still VARY across projects.

**Why:** An earlier generator hardcoded the five criterion scores to the same
literals (88,90,85,80,78) on every project, so every approved case computed to an
identical "4/5". Users immediately read identical scores across cards as
"hardcoded / fake data" and lose trust. Variation must come from genuine per-row
signals, not random noise and not constants.

**How to apply:** The UI (`BusinessCaseAssessment.tsx`) computes met/total
*directly from the `go_no_go_criteria` array*, NOT from the stored
`go_no_go_score` string — so (a) the stored string must always match the array
length (stale denominators like "4/4" on a 5-criteria row are a bug), and (b)
fixing the array is what changes the display. The generator
(`whiteLabelWizard.ts`) and any DB-repair script must use the SAME calibration so
newly-generated and repaired rows can't diverge (e.g. both must give approved
all-approve votes). White-label tenants load BCs from the DB; the default config
uses hardcoded sample cases.

## Allianz demo detail consistency

For any tenant's synthetic business-case details, use the same cashflow assumptions
as the linked project's financial outlook. Do not invent a second ROI/NPV or
derive benefits backwards from a desired return. Preserve existing authored
cases while filling missing sections, and leave newly added stakeholder reviews
pending rather than inventing approvals or named historical reviewers.

**Why:** The owner expects populated demo business-case insights, not just
readiness stubs. The project and business case must describe the same investment,
and synthetic detail does not provide independent approval evidence.

**How to apply:** Fill the full financial, evaluation, schedule and recommendation
sections together; retain synthetic provenance internally without repeated
Allianz UI caveats, and do not reset owner edits on replay.

## Business-case to VRO financial synchronization

**Rule:** Use one explicit field mapping at conversion and reconciliation. Keep
adoption, expected-benefit rate, containment, handling reduction, annual operating
cost, variable AI cost per unit, cash conversion and implementation cost separate.
Annual operating cost is not a per-contact AI cost. Reconcile a linked VRO benefit
even when no KPI observation changed, but never create a human approval to make a
system reconciliation appear reviewed.

**Why:** Treating annual operating cost as a unit AI cost understated ongoing
costs, and tying financial synchronization to new KPI observations left previously
converted cases stale. Copying an old approval onto a newly reconciled version
would falsely imply that a person approved the new VRO snapshot.

**How to apply:** Share the same case-to-VRO mapping for conversion and refresh.
Recalculate linked value assumptions independently from KPI-observation writes;
record the system reconciliation as an event, retain existing approval history,
and require a real reviewer for any new baseline or Finance approval.
