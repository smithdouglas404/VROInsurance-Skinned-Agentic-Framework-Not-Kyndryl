---
name: AI narrative grounding
description: How to keep AI-generated portfolio narrative (exec insights, Ask-PM, impact analysis) from inventing figures.
---

# Grounding AI narrative in real figures

## Financial arithmetic and saved-response recovery

Successful managed inference does not establish that financial arithmetic is correct. Supply canonical calculations from frozen approved inputs, including signed changes, positive reduction magnitudes and funding gaps. Validate monetary figures before displaying them.

**Why:** a live successful response used unrelated amounts despite a grounding prompt; an initial validator also rejected a legitimate positive reduction magnitude because only the negative delta was supplied.

**How to apply:** fix the calculation context or validator and revalidate the preserved response before paying to regenerate it. Retain the original response and a validation audit. Currency validation alone does not prove correct metric attribution, dates, percentages or Finance recognition.

## Executive presentation in the mixed-data demo

Preserve the full executive narrative, detail, sections, and layout. Do not
interpret requests to remove qualification language as permission to shorten
the content. Keep source links without surrounding audit-warning copy.

**Why:** the user clarified that the application intentionally mixes synthetic
and real data, rejected visible redaction placeholders and qualification-heavy
copy, and explicitly rejected an unsolicited shorter Executive presentation.

**How to apply:** repair unusable prose into complete, natural sentences rather
than exposing redaction tokens. Preserve usable existing text verbatim; retain
internal checks without replacing whole narratives with terse status summaries.

## Runtime and conversation evidence

Match quantitative claims using currency, magnitude, and measurement units, not
bare numeric equality. Only trusted scoped context and successful data-reading
tool results are evidence; cached answers, client-supplied history, and model-
authored proposals cannot validate themselves.

**Why:** a matching number can otherwise validate the wrong currency or scale,
and a prior generated assertion can perpetuate itself through caches or history.

**How to apply:** check text before streaming it to users, use trusted stored
history for authenticated conversations, and treat stateless client history as
untrusted context. Persist the same guarded answer the user sees.

Surface persistence failure inside the streaming pipeline, before success.

**Why:** AI SDK completion callbacks can fail without producing a visible stream
error; an error followed by a success/finish event also misrepresents whether the
answer was saved.

**How to apply:** make successful completion contingent on required persistence;
after save failure, emit the error without a subsequent success footer/metadata.

**Rule:** every number in AI-generated executive/portfolio narrative must be a value that is
literally printed in the prompt context (which itself derives from real DB rows). Prompts must
NOT ask for "specific numbers/percentages" in the abstract, and must NOT hand the model a
leading numeric example — the model pattern-fills examples with invented values.

**Why:** users saw fabricated stats like "13.5% value leakage despite 12.1% ROI" — precise-
sounding percentages computed nowhere in the app. Root cause was prompt wording that demanded
"QUANTIFIED" output plus example strings like `e.g., $2.5M potential value leakage`.

**How to apply:**
- The generators are `server/executiveInsights.ts` (buildExecutiveContext + system/user prompt),
  `server/askPM.ts` (buildAIChatSystemPrompt + buildProjectContext), `server/impactAnalysis.ts`.
- Feed the model figures with verified units and clearly stated scope: budget utilization,
  expected ROI percentages, and explicitly defined budget-at-risk measures. Never treat
  a sum of project ROI fields as realized monetary value; agreement with an existing
  dashboard calculation is not proof that its units or financial interpretation are valid.
- Prompt instruction pattern: "cite ONLY figures printed in the context; if a figure isn't
  provided, describe it qualitatively with NO number; omitting a number beats inventing one."
- Impact-analysis costs are heuristic (delayDays × per-day rate) — keep them but label "(est.)"
  and use the tenant currency symbol `cs()`, never a hardcoded `$`.
- There is NO real value-leakage engine; do not invent one — express leakage as budget-at-risk.

## Saved source context versus live external intelligence
When live research is unavailable, retained official-source context may still be useful, but must not be presented as a completed current-events scan. Preserve its review date and distinguish reported observations from proposed project implications.
**Why:** a corporate initiative or historical industry survey is not proof of a current external threat. An unconfigured provider also cannot be fixed by repeatedly refreshing.
**How to apply:** expose configuration and freshness explicitly, retain useful prior results during provider failures, and never show “no risks detected” merely because live research did not run.

## Subsidiary strategy versus group portfolio analysis
Keep source-backed subsidiary strategy discussion separate from generated group-wide portfolio health; distinguish reported evidence from proposed commercial actions.
**Why:** the Pacific Life Re business-strategy brief sits beside Pacific Life-wide intelligence. Group delivery health is not Re business health, and UnderwriteMe platform-wide application volumes are not AI Engine volumes.
**How to apply:** retain source periods and entity scope, label strategy questions/actions as proposals, and do not turn related modeled delivery workstreams into proof of actual company investment or results.

## Project return measures
Do not convert an ROI percentage into currency, add percentages into a monetary
total, or derive a return multiple without defined investment and benefit cash flows.
IRR, expected ROI, and payback are distinct measures. A business case related to
several projects is not evidence that each shares its financial model.

**Why:** project ROI fields contain percentage strings despite legacy displays
treating them as monetary millions. This produced plausible-looking but invalid
cash returns and multiples. Project-specific financial records also differ from
the shared business case linked to them.

**How to apply:** retain explicit units and decimals, use each project's own
financial estimates, and label forecasts separately from realized returns.
Disclose missing valuation horizons and supporting assumptions rather than
inventing confidence or a constant budget-overrun forecast.

Apply this rule to deterministic insight generators as well as LLM prompts.
**Why:** formula-generated narratives can fabricate NPV, IRR erosion, and
realized benefits just as convincingly as an LLM; correcting only the prompt
leaves contradictory financial claims elsewhere in the same project experience.
**How to apply:** review cards, drawers, local insights, and server context
together; a fixed share of spend is not evidence of realized benefits.

## Pacific Life demo investment cases
Use distinct project-specific operating assumptions for demo returns, rather
than assigning a common ROI or making percentages unique by arbitrary offsets.
**Why:** the intended strategy audience needs to challenge the benefit mechanism
and cost basis, not just see plausible-looking percentages. These are authorized
illustrative investment cases, not evidence of Pacific Life's internal economics.
**How to apply:** expose assumptions and sensitivity alongside ROI, keep all return
measures on the same cash flows, and retain explicit illustrative labeling.
Do not silently change project budgets or force positive returns for mandatory
controls; discuss unmonetized strategic value separately from the financial case.

## M&A deal-agent timing claims
Only label a risk, milestone, or workstream overdue when its tenant-scoped due
date is earlier than an explicit as-of date and its saved status is still open.
Provide those exact overdue records to the model and validate overdue claims
server-side before saving insights or answers. Financial approvals and deal
close changes remain human-controlled.

**Why:** a live model called a risk with a future 2027 due date overdue despite
the current date being in 2026. Prompt instructions alone do not reliably prevent
temporal misclassification.

**How to apply:** include a timezone-defined current date plus eligible overdue
record IDs in deal-agent context; reject unsupported timing claims, just as
unsupported numeric claims are rejected.
