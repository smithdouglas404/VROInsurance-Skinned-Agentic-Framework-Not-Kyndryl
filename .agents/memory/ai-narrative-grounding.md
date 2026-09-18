---
name: AI narrative grounding
description: How to keep AI-generated portfolio narrative (exec insights, Ask-PM, impact analysis) from inventing figures.
---

# Grounding AI narrative in real figures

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
- Feed the model REAL figures so it has something honest to cite: portfolio budget/spent/util%,
  realized ROI value (sum of project `roi_value`), avg expected ROI, and "budget at risk" (total
  cost of at-risk/red epics) — the last is the concrete stand-in for any "leakage" concept. These
  match `/api/portfolio/metrics` math so the narrative agrees with the dashboard cards.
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
