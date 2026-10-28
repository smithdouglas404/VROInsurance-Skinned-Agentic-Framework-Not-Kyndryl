# Allianz VRO — Gap Register & Status Verdict

**As of 2026-10-28.** Living status snapshot — **not** the authoritative checklist.
The authoritative lists remain `.local/tasks/vro-completion-checklist.md` (371 rows)
and the Linear issues (INN-389–408). This file records the current done/not-done
verdict and the actionable queue so context survives across sessions. Do not treat
it as a competing implementation list.

## Scoreboard
- **Linear INN-389–408: all `Todo`.** Nothing marked green. (Correct — see below.)
- Two scopes: **Workbench/value experience** (T01–T18 / INN-389–397) and
  **Monday/AI/Admin** (F01–F10 / INN-398–408). I am scoped to INN-399–408 only.

## Owner decision gate (the #1 blocker)
3 answered (Q01 main screen, Q04 inbox, Q12 skills theme), 1 partial (Q02 agent
auto-write fields/limits), **8 OPEN**: Q03 auto-run events, Q05 approval roles per
gate, Q06 simulation bounds, Q07 skills/rules per type, Q08 editable source values,
Q09 benefit roll-up, Q10 missing history, Q11 native-skills runtime. Owner rule:
*"OPEN decisions are not permission to implement a default."* → completion blocked
until answered.

## Workbench scope (T01–T18 / INN-389–397) — NOT my scope; status for context
**Verified (prototype + main-app UI layer, via automated checks):** value-stream
home, source cards, accordion, PMO destination; opportunity intake + HOLD/GO (GO→BC
not project); exec→CFO gates → one linked project; BC 6-tab detail + direct-BC path;
KPI registry; Skills catalog + governed immutable versioning; unified Action Inbox
(Approval+Oversight). `npm run check`/`build` + ~53 + 65 focused tests passed.

**NOT done (production + mandatory dynamic tier):**
- T10 independent event-driven agents — only synchronous rule-checks exist.
- T11 consequential simulation — no genuine isolated-scenario randomized flow.
- T12 actionable HITL inbox — local pending only, no durable authenticated authority.
- T09/Q11 native Claude Skills runtime — **HTTP 405** (confirmed live 2026-10-28).
- Executable/versioned policy — hardcoded demo rule; 8pp/8–20% are demo defaults.
- Production persistence, server-side approver auth, atomic/idempotent funding+project,
  tenant isolation, non-regression into `agentOrchestrator.ts`/`agentCascade.ts`.
- Owner full-flow visual acceptance; named opens J10 (metric formula/input/period),
  J11 (PMO DORA drill-down), Q10 (history completeness). Tenant API returns 0 cases.

## Monday/AI/Admin scope (F01–F10 / INN-398–408) — MY scope
| Issue | Feature | Done (this session) | Not done / blocked |
|---|---|---|---|
| INN-402 F04 | Monday connection + boards | `verifyConnection`+`/connect` (tests, live read-back, email-free); account `16549532` verified; WorkForm provisioned+read-back (17 Qs, no dup) | Account-identity screen = **user-owned, in progress**. Board provisioning read-back, per-company grant: open. |
| INN-403 F05 | Opportunity Gatekeeper | **Versioned prompt + output schema + 15 boundary tests** (advisory-only enforced); one advisory native agent run demonstrated on item `13402890028` | Native-skill **runtime 405**; live WorkForm acceptance; recording gatekeeper output into an app advisory store. |
| INN-404 F06 | Business Case evaluator | — | **Nothing built.** Deterministic NPV/ROI/BCR, typed completeness checks, forecast-scenario labeling, budget-burn/progress-gap defs, configurable review triggers, advisory-only schema + tests. **← top local candidate.** |
| INN-405 F07 | Agent rules governance | AI-credit criterion removed per owner (API+failure-state kept) | Agent config/version/evidence capture; runtime-gated. |
| INN-401 F03 | Temporal graph / explainability | tenant-scoped graph tables + Monday projection exist | Full as-of traversal, version-pinned evaluations, stale-recommendation flagging, shared Excel projection. Overlaps user graph work — coordinate. |
| INN-400 F02 | Import preview (Monday+Excel) | Excel repeat-import bug fix validated locally (user) | Shared central mapper/apply, graph-backed import. **Importer files user-owned — off-limits.** |
| INN-399 F01 | Ontology mapping | SAFe/Waterfall ontology + shared mapping contract exist (green tests) | Both Monday + workbook project to one canonical graph with lineage. Overlaps importer. |
| INN-406 F08 | Secure Monday event exchange | local challenge/auth-receipt/worker/refresh + tests | **Production webhook registration + live event read-back — externally gated.** |
| INN-407 F09 | Workbench commit refresh | query-invalidation code + tests exist | Scoped-listener/tenant-isolation hardening; two-tenant no-crossover proof. Workbench-adjacent. |
| INN-408 F10 | Migration rehearsal | — | **End-to-end rehearsal — externally gated** (needs production webhook + live flow). |

## Standing constraints (do not violate)
- No live Monday mutations, paid agent jobs, production webhook registration, publish,
  or new live items **without explicit per-action owner authorization**.
- Do not edit the importer (`server/vroImportCenter.ts`) or `tests/vroImportCenterFlow.test.ts`
  or the INN-402 account-identity files — user-owned.
- Do not work INN-389–398 (Workbench scope).
- Do not mark any Linear issue green until every acceptance criterion has evidence.

## Actionable queue (mirrored in the task tracker)
1. **[next] INN-404 F06** Business Case evaluator — fully local, deterministic, testable; mirrors the gatekeeper pattern; no collision.
2. INN-403 F05 — record/parse gatekeeper output via the versioned schema into an advisory store + tests (runtime stays 405-blocked).
3. INN-401 F03 — as-of graph read + version-pinned evaluation + stale-recommendation flag + tests (coordinate with user's graph work first).
4. INN-407 F09 — harden tenant/record-scoped query invalidation + two-tenant no-crossover tests (reuse approved V2 workbench).

Blocked-not-mine (tracked, not active): INN-406/408 (externally gated), INN-399/400/402 (user-owned/coordinate), Q03/Q05–Q11 owner decisions, native-skills 405.

## Progress — 2026-10-28
- **F06 (INN-404): core DONE + verified.** `shared/businessCaseEvaluator.ts` (deterministic `npv`/`roi`/`benefitCostRatio` kept distinct; `budgetProgressGap`; `forecastScenarioValue`; strict advisory-only versioned output schema) + `tests/businessCaseEvaluatorSchema.test.ts` (13 pass). `tsc` clean. INN-404 stays Todo. Follow-ons NOT done (await owner): (1) register as a `business-case-evaluator` versioned skill (SKILL.md + skillIds + benefit-picker filter) mirroring the gatekeeper; (2) wire into `server/businessCaseAiops.ts`.

## Swarm grounding — 2026-10-28 (read-only; ready-to-execute plans for the next tasks)
- **F06 adversarial review:** no correctness defect in the shipped code (divide-by-zero → `null`, not Infinity; discount convention `cf/(1+r)^t` matches `allianzFinancialScenario`). Optional refinements only: distinguish zero-cost/cost-avoidance from unknown for ROI/BCR; add an NPV-agreement test vs `allianzFinancialScenario`; add a currency/period-mismatch guard at the evaluator boundary.
- **#2 F05 (INN-403) plan:** do NOT reuse the benefit-centric `skillRuns` (the run route explicitly rejects gatekeeper-vs-benefit). Add a new `opportunityGatekeeperRuns[]` on `VroPortfolioState` (optional-on-parse for back-compat, no presence-guard change); record schema in `shared/opportunityGatekeeper.ts`; `appendOpportunityGatekeeperRun` in `server/vroPortfolioStore.ts`; `POST /api/vro-portfolio/opportunity-gatekeeper` validating `opportunityGatekeeperOutputSchema`; idempotent by UUID + optimistic version lock; no graph projection; no native execution (405). Test mirrors `tests/vroPortfolioPersistence.test.ts`.
- **#3 F03 (INN-401) plan:** existing graph tables already carry `valid_from/valid_to` (effective) + `recorded_at` (transaction) + `mapping_version`/`ontology_version` + `supersedes_*` chains → as-of traversal is feasible by time-window filtering. Add permission-scoped as-of read + version-pinned evaluation + stale flag. **HIGH collision risk** with INN-400/399/407 — coordinate before editing; stay off the importer + its flow test.
- **#4 F09 (INN-407) plan:** 5 gaps. Blocking: (Gap1) no reconnect/catch-up invalidation on socket reopen — add tenant-scoped `invalidateQueries` in `ws.onopen`; (Gap3) no unsubscribe on tenant switch (scoping bug). Already correct: socket-connectivity-indicator is transport-only, not sync health (document in tests). Two-tenant no-crossover test at the `shouldInvalidateVroQuery` predicate layer. Collision confined to the `subscribe_vro` effect in `UnifiedWorkbenchV2Page.tsx` (INN-389).

## Progress update — local task queue complete (2026-10-28)
All four actionable local tasks done + verified (tsc clean throughout). Linear issues stay Todo — these are local foundations + tests, not live/owner acceptance.
- **#1 F06 (INN-404):** `shared/businessCaseEvaluator.ts` (distinct NPV/ROI/BCR, forecast-only value, budget gap, advisory-only schema) + tests; **follow-ons done** — registered `business-case-evaluator` versioned skill (SKILL.md + skillIds + benefit-picker filter) and wired `buildBusinessCaseEvaluation` into `server/businessCaseAiops.ts` (additive; reuses `calculateCaseFinancials`).
- **#2 F05 (INN-403):** `opportunityGatekeeperRunSchema` + `opportunityGatekeeperRuns[]` state (optional-on-parse) + `appendOpportunityGatekeeperRun`/`recordGatekeeperResult` store + `POST /api/vro-portfolio/opportunity-gatekeeper` (advisory-only, idempotent, version-locked) + tests.
- **#4 F09 (INN-407):** `isVroQueryKey` + reconnect catch-up invalidation in `WebSocketContext` (VRO-scoped) + bidirectional tenant/two-project no-crossover tests. Deferred: strict same-tenant per-project isolation (refetch model makes over-invalidation safe; tightening risks under-invalidation).
- **#3 F03 (INN-401):** FINDING — as-of traversal (recorded+effective), version-pinned snapshots, and cross-tenant/correction history were **already implemented and tested** (the bitemporal test). Added the one missing acceptance test: **stale-recommendation flagging** (`vroSkillRunFreshness` → stale on graph/ontology/skill/input change; evidence not rewritten). Genuinely-open F03 remainder = shared Excel↔Monday graph projection + clickable lineage UI = importer/UI (INN-400, owner-owned) — not touched.

Still externally gated / not mine: production webhook + live rehearsal (F08/F10), native-skills HTTP 405 (Q11), owner decisions Q03/Q05–Q11, importer/INN-402/Workbench files.
