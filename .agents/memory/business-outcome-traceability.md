---
name: Business outcome traceability
description: Why executive outcomes must reconcile to operating inputs rather than repeated seeded percentages.
---

Apply realism and traceability to every tenant dataset, including AIOps—not only
financial summary cards. Missing execution, savings, utilization, workforce and
culture evidence must not be replaced with synthetic actuals or histories.
Independent review scenarios may use explicit assumptions, but never derive
benefits backwards from a desired ROI or vary numbers solely to look realistic.

**Why:** the user rejected identical copied ROI estimates and repeatedly required
every data element, explicitly including AIOps, to be realistic and traceable.

**How to apply:** preserve original records; disclose field-level source records,
formulas, assumptions and unavailable measurements. Audit relationship and
provenance gaps without claiming that stored values or source labels establish
independent factual verification.

Use the existing project return assumptions as the common basis for modeled
financial and customer outcomes. Show each contribution and the arithmetic that
reconciles it to the headline; never add random variation to repeated seed values.

**Why:** the user explicitly rejected drill-downs that repeated the same
business-case percentage and asked for realistic values they could map back to
their inputs. Different-looking numbers alone do not satisfy this requirement.

**How to apply:** show project amounts immediately, with expandable volumes,
unit values, costs, ramps, formulas, and links. Maintain the same assumptions as
the project's baseline return view. Do not overwrite reported KPIs, budgets,
business cases, or saved scenario history to make dashboard values agree.

Keep projections and recorded performance distinct through normal metric labels
and calculation periods, not warning banners.

**Why:** the application intentionally combines synthetic planning assumptions
with reported company figures, but expected benefits are not actual realization
and company-wide insurance payouts are not transformation-attributed impact.

**How to apply:** identify first-year benefit capture and five-year expected ROI
as such. Customer-service interactions are not unique customers; only sum
compatible measures. Goal progress must expose baseline/current/target inputs,
retaining genuinely equal results instead of forcing every percentage to differ.

Keep unsupported or unscoped recorded values visible with concise evidence
labels; do not hide them because their source, period, scope, or verification is
missing. A source URL or title alone does not establish those facts.

**Why:** the user explicitly rejected filtering unsupported values and asked to
show them to viewers with honest qualification.

**How to apply:** in dashboards and executive context, retain the stored value,
label modeled/unverified/shared records, and say when period, scope, or target
approval is not established. Do not substitute zero or invent a unit.

Keep owner-approved business-case ROI and payback visible when they are clearly
labeled as planning estimates, separate from realized outcomes.

**Why:** the owner chose to preserve these estimates rather than hide them while
source-backed actual return records are unavailable.

**How to apply:** put the estimate label beside each ROI and payback value, and
never present either as a realized result.

Separate a comparison reference from a period-specific performance target.
Annual full-run-rate potential is not a Year 1 actuals target, and 0% ROI is
break-even, not the company's required investment return. Preserve signed goal
movement so deterioration is not hidden by a zero floor.

**Why:** the user challenged positive headlines without a baseline and asked
for negative performance to be visible. A calculable projection is not evidence
of actual target attainment.

**How to apply:** display period, reference, plan, current/forecast, and signed
variance together. Missing actuals or dated targets remain explicitly missing;
never subtract a Year 1 rollout plan from full-run-rate potential and label the
difference underperformance. Use normal metric labels rather than warning banners.

Dated outcome comparisons must share one exact reporting window across cards;
an outcome missing in that window stays missing rather than borrowing another
period's actuals or the original forecast.

**Why:** the user asked to finish all outcome comparisons, not merely show
calculations. Mixing independently selected latest dates would create apparently
comparable headlines that describe different periods.

**How to apply:** preserve original assumptions as a separate reference view.
Aggregate only matched actual/target pairs in compatible units and disclose
coverage; never average project ROI percentages to manufacture portfolio ROI.

Before calling an OKR or outcome "not reported," check semantically related,
tenant-scoped KPI and annual-report evidence elsewhere in the system. Keep
reported actuals without a stated target visible but out of target-based scoring.
When a cited target exists but no baseline does, label actual ÷ target as target
attainment, not baseline-normalized progress; never average it with a different
progress scale.

**Why:** the user rejected "not reported anywhere" when relevant Annual Report
evidence already existed elsewhere and asked for visible, source-backed OKR
progress instead of unlabeled synthetic values.

**How to apply:** search by measure, scope, and reporting period; attach the
matching source and period; use synthetic planning only with visible provenance;
and score only against a target stated by the source.

Report-backed key-result metadata must be declared in the canonical serializer,
not only added to a stored JSON object; startup normalization can rewrite legacy
rows and discard fields the canonical shape does not preserve.

**Why:** startup normalization removed the report period and source link from a
newly enriched objective while retaining its numeric value, leaving incomplete
evidence after restart.

**How to apply:** extend the canonical key-result type and round-trip tests for
every metadata field the dashboard needs, then reapply an idempotent migration
and verify it survives an application restart.

Separate modeled demo portfolios from reported-performance data. For an
explicitly synthetic demo, use coherent project-type and lifecycle assumptions
with a varied status mix; source verification is not a prerequisite. Keep the
values identifiable as modeled scenarios, not realized company results. For
reported tenant data, retain project-specific evidence requirements for health,
completion, baselines, and dated forecasts.

**Why:** The owner clarified that Allianz is synthetic demo data and asked for
useful portfolio improvements without treating missing source verification as
a reason to leave the demo unchanged.

**How to apply:** Align budgets, expected returns, progress, dates, milestones,
features, and stories with project type and lifecycle. Compare sibling
workspaces to spot repetitive scaffolding and calibrate variety, but do not copy
their values. Preserve explicitly proposed work packages and keep data edits
within the requested tenant. Ensure dashboards prefer project-level deliverable
totals when child rows are only generic scaffolding.

For M&A demonstrations, keep user-supplied scenario figures visibly separate
from company disclosures and finance-verified realization. A synergy target or
forecast is not realized value; only evidence-backed, human-approved ledger
entries count as realized. Costs and dissynergies reduce net value, and amounts
in different currencies must not be combined without an explicit FX method.

**Why:** The supplied Nextera Act 1 script contains illustrative transaction
figures, but no verified Nextera deal or supporting finance files. The user
expects credible tracking rather than demo values presented as company results.

**How to apply:** Mark scenario deals and their opportunities/risks as synthetic;
do not create company facts or pretend the script itself is financial evidence.
Preserve evidence, approval status, period, and currency for every value entry.