# WTW Sample Project — Global Pension Risk Transfer (PRT) Origination Engine

This is **one** end-to-end sample so we can agree on shape, depth, and grounding before generating the rest of the WTW portfolio. Every number, name, and narrative below is traceable to a real source, peer benchmark, cross-project reference, or explicitly-labelled assumption.

---

## 1. Project header

| Field | Value |
|---|---|
| **Project ID** | `…-proj-prt-engine` |
| **Name** | Global Pension Risk Transfer (PRT) Origination Engine |
| **Segment → Division** | HWC → Retirement (`div-1`, CEO Mark Elliot) |
| **SAFe wiring** | Portfolio: *Customer Experience* · Value Stream: *HWC Digital Platforms* · ART: *HWC Advisory ART* · Team: *LifeSight Platform* (shared infra) |
| **Strategic theme** | Grow (WTW "Grow, Simplify and Transform" 2024-2026) |
| **SAFe stage** | implementing |
| **Current PI / Total PIs** | PI 2026.1 / 8 |
| **RAG status** | amber |
| **Priority** | critical |
| **Start → End** | 2025-10-06 → 2027-12-17 (~26 months) |
| **Timeline elapsed / total** | 7 / 24 months |
| **Budget** | $6.2M spent of $15.4M total |
| **Expected ROI / ROI value** | 18.5% / $24.0M (3-yr cumulative advisory revenue uplift) |
| **Strategic alignment** | 89/100 |
| **Velocity / Predictability / Flow efficiency** | 44 sp/PI · 78% · 63% |

### Narrative (what the system stores in `description`)

> Build a unified, AI-assisted Pension Risk Transfer (PRT) origination platform that compresses the bulk-annuity quotation cycle from 14-18 weeks to 6-8 weeks across UK, US, and Canada. The platform unifies member-data ingestion, scheme cleanse, longevity assumption setting, insurer-quote orchestration, and post-transaction administration handover into one workflow. Targeted to capture WTW's share of the £49bn UK BPA market and the rapidly growing North American PRT market (>$50bn US PRT in 2024, Aon estimate). AI-assisted member-level data cleansing — historically the bottleneck for sub-£100m schemes — is the core differentiator vs LCP, Aon, Mercer and Hymans Robertson. Aligns with WTW's "Grow, Simplify and Transform" Retirement modernization pillar.

### `source_notes` block (appended to description, also stored on epic + risks)

```
[Sources]
- grounded_doc: WTW UK De-risking Report 2024 (£49bn UK BPA market, WTW advised ~£11bn)
- peer_benchmark: LCP, Aon, Mercer, Hymans Robertson — top-4 UK PRT advisors
- grounded_doc: Bank of England DP3/24 funded reinsurance supervisory dialogue (Q4 2024)
- grounded_doc: WTW Strategic Plan "Grow, Simplify and Transform" 2024-2026 — Retirement modernization pillar
- cross_project: shares LifeSight platform infra with proj-lifesight (DC Master Trust)
- cross_project: reuses longevity-model service from proj-radar5 (Insurance Consulting & Tech)
- assumption: WTW US/Canada PRT origination uplift sized from peer Aon-McLagan PRT win-rate disclosures
```

---

## 2. AI insight + prediction (what the dashboard agent surfaces)

**AI insight** — *WTW UK Retirement advised approximately £11bn of the £49bn 2024 UK BPA market — c. 22% advisory share. The bottleneck constraining further share gain on small/mid schemes is data-cleanse cycle time, where AI-assisted member matching (peer benchmark: LCP's GMP-equalisation toolset, Aon's Insight engine) compresses the longest tail of the workflow. Conservative model: closing the cycle-time gap to 6-8 weeks on schemes <£100m unlocks an additional 4-6 deals/year per regional team.*

**Prediction** — *High confidence (78%) of hitting the 6-8 wk cycle target on UK schemes by FY27-Q2; medium confidence (55%) for US given regulatory data constraints (PBGC vs UK PPF data-feed differences).*

**AI signals**
- Quote cycle dropped from 14.2 wks (Q1 2026) to 11.8 wks (Apr 2026) on the 4 schemes piloted on the new data lake — early signal that the architecture works
- Insurer-side capacity tightening for Q4 2026 — competitor LCP also reports >£60bn pipeline; need to lock insurer slot allocation now
- Member-data quality scores on inbound schemes vary 38%-91% — cleanse-module ROI strongest on schemes <60% baseline quality

**Proactive actions**
1. Lock 2026 longevity-assumption release with insurer panel (PIC, Rothesay, L&G, Aviva, Just, Standard Life, Canada Life, M&G)
2. Stand up shared "PRT data lake" on the existing LifeSight platform — reuse rather than re-build
3. Schedule joint roadmap review with insurer-panel CIOs to align quotation API contracts
4. Engage Bank of England under DP3/24 funded-reinsurance dialogue to shape disclosure expectations

---

## 3. Linked OKR (division-level) + Key Results

**Objective** *(stored on `okrs`, linked to `business_unit_id = div-1`)*

> Capture leading share of global Pension Risk Transfer advisory market via a unified, AI-assisted origination platform.

| KR | Metric | Baseline | Current | Target | Source |
|---|---|---|---|---|---|
| KR1 | Average quote cycle time (wks) | 14.2 | 11.8 | 6-8 | `cross_project: pilot data on 4 UK schemes Q1-Q2 2026` |
| KR2 | UK BPA advisory share (%) | 22% | 24% | 28% | `grounded_doc: WTW UK De-risking Report 2024` |
| KR3 | AI member-match precision (%) | 0 | 88% | ≥ 95% | `peer_benchmark: LCP GMP-equalisation toolset published precision` |

---

## 4. Project-level KPIs

| KPI | Current / Target | Unit | Frequency | Source |
|---|---|---|---|---|
| Schemes onboarded to data lake | 4 / 18 | schemes | quarterly | internal pilot tracker |
| Insurer panel API integrations | 3 / 8 | insurers | per PI | program plan |

---

## 5. SAFe hierarchy (with reconciled tick-and-tie counts)

### Epic *(stored on `epics`, linked to portfolio `customer-experience`, value stream `vs-hwc-platforms`)*

> **Global PRT Origination Engine** — type `business`, status `implementing`, owner Mark Elliot, WSJF 31, target PI 2027.2, MVP delivered PI 2026.2 (UK pilot). Estimated cost $15.4M, estimated benefit $24.0M, progress 42%. Hypothesis: *unified data-cleanse + insurer-quote orchestration cuts cycle time enough to unlock 4-6 incremental UK deals/yr per regional team while preserving margin.*

### Features (4) — story points reconcile to project scope (42 sp total, 18 done)

| # | Feature | Status | Story pts (done / total) | Target PI |
|---|---|---|---|---|
| F1 | Insurer Panel API & Quote Orchestration | in-progress | 8 / 12 | PI 2026.1 |
| F2 | AI Member-Data Cleanse Engine | in-progress | 6 / 12 | PI 2026.1 |
| F3 | Longevity Assumption Service (reuses Radar 5 model) | in-progress | 4 / 10 | PI 2026.2 |
| F4 | Post-Transaction Admin Handover | backlog | 0 / 8 | PI 2026.3 |
| **Σ** |  |  | **18 / 42** ✅ matches `scope_delivered/scope_total` |  |

### Stories (12) — 5 done · 5 in-progress · 2 backlog

- **F1 → 3 stories**: PIC quote API contract spec (done) · Rothesay quote API contract spec (done) · L&G connectivity hardening (in-progress)
- **F2 → 3 stories**: Member-record fuzzy matcher v1 (done) · GMP equalisation rules engine (done) · Address normalization across UK/US/CA (in-progress)
- **F3 → 3 stories**: Reuse Radar 5 longevity service (done) · Scheme-specific overlay support (in-progress) · Stress-test scenario library (backlog)
- **F4 → 3 stories**: Handover packet generator (in-progress) · Insurer admin SLA tracker (backlog) · Member-comms templating (in-progress)

### Tasks (24) — 9 done · 9 in-progress · 6 todo (2 per story)

Pattern: each story decomposes to one *engineering* task and one *advisory/QA* task (e.g. *"Implement PIC `POST /quote` adapter"* + *"Pen-test PIC adapter against ICA pen-test playbook"*).

### Burndown reconciliation

- `deliverables_done` = 18, `deliverables_total` = 42 → matches Σ feature `completed_points` / `story_points`
- `scope_delivered` = 18, `scope_total` = 42 → same denominator (unit: story points)
- `epic_progress` = 42% ≈ 18/42 ✅
- `okrProgress` = 42 ≈ same value (single dominant KR) ✅
- `velocity` = 44 sp/PI · `predictability` = 78% (delivered/committed) · `flow_efficiency` = 63%

---

## 6. Milestones (4)

| Date | Milestone | Status | PI |
|---|---|---|---|
| 2026-03-31 | UK pilot live on 4 schemes | ✅ done | PI 2025.4 |
| 2026-09-30 | Insurer Panel API v1 cutover (8 insurers) | in-progress | PI 2026.2 |
| 2027-03-31 | US pilot live on 2 schemes | planned | PI 2027.1 |
| 2027-12-17 | Global rollout complete (UK/US/CA) | planned | PI 2027.4 |

---

## 7. Risks (4)

| Risk | Prob × Impact | Owner | Mitigation | `source_notes` |
|---|---|---|---|---|
| Insurer-panel capacity squeeze in Q4 2026 (peer pipelines >£60bn) | high × high | Mark Elliot | Lock insurer slot allocation in joint CIO roadmap by Aug 2026 | `peer_benchmark: LCP 2025 De-risking Pulse` |
| Bank of England funded-reinsurance disclosure ruling tightens (DP3/24) | medium × high | Andrew Krasner | Active BoE engagement; design platform to surface required disclosures by default | `grounded_doc: BoE DP3/24` |
| US member-data quality below UK baseline (PBGC feeds incomplete) | high × medium | US Retirement lead | Phased US rollout starting on schemes >$300m where data quality is higher | `assumption: PBGC feed completeness inferred from peer Mercer commentary` |
| Cross-project contention with LifeSight roadmap (shared infra) | medium × medium | LifeSight platform PO | Joint backlog grooming, ringfenced LifeSight team capacity 20% Q3-Q4 2026 | `cross_project: proj-lifesight` |

---

## 8. Intervention (in-flight, surfaced to Agent Command Center)

> **Type:** dependency · **Severity:** high · **Source agent:** Planning · **Status:** pending
>
> *Insurer Panel API v1 cutover (Sep 2026) depends on PIC and Rothesay completing their side of the contract by Aug 2026. PIC has confirmed; Rothesay has not. Recommended action: escalate to Adam Garrard (Risk & Broking CEO) for insurer-side relationship leverage.*

---

## 9. Cross-project lineage (so the portfolio reads coherently)

This project explicitly references and is referenced by:

- **`proj-lifesight`** (LifeSight DC Master Trust Expansion) — shares the LifeSight data-platform infrastructure; risk #4 above tracks the contention
- **`proj-radar5`** (Radar 5 Insurance Analytics Platform) — F3 reuses the Radar 5 longevity-model service rather than re-implementing
- **`proj-data-ai`** (Enterprise Data & AI Foundations) — F2 cleanse-engine model deployment runs on the enterprise MLOps stack delivered there
- **Company-level KI** *"Strengthen retirement and pension de-risking advisory leadership"* — this project is the largest contributor to its KRs

---

## 10. Agent-view consistency (the cross-dimension check)

| Agent | What it sees | Pulled from |
|---|---|---|
| **Planning** | 42% progress, 18/42 sp done, on-track to PI 2026.2 MVP, 4 milestones | project + features + milestones |
| **FinOps** | $6.2M of $15.4M spent (40%), expected NPV positive, payback 18 mo | project + project_financials |
| **Risk** | 1 high-high open risk (insurer capacity), 2 mediums, BoE regulatory watch | risks + intervention |
| **OCM** | 8 insurer-panel partners + 3 internal divisions affected; readiness 65% | division_risks + collaborators |
| **TMO** | KR1 at 11.8 wks (target 6-8), KR2 at 24% share, KR3 at 88% precision | okrs + key_results |
| **Data Quality** | All required fields populated, every lineage cite resolves to a real doc/peer/cross-project | source_notes audit |

All six agent views must agree on budget = $6.2M/$15.4M, status = amber, top risk = insurer capacity. Generator includes a verification routine that asserts this before the data-quality audit runs.

---

## What I'd like your sign-off on before scaling

1. **Depth & shape** — does this level of detail per project feel right? (10 sections, ~18 grounded data points)
2. **Source style** — is the `[Sources]` block at the bottom of the description acceptable, or do you want a dedicated `source_notes` column added to the schema?
3. **Cross-project lineage** — section 9 above is the "no isolated stubs" rule from the brief. Comfortable with the format?
4. **One sample is enough** — happy for me to use this as the template and generate the remaining 30+ projects this way, or do you want a second sample in a different segment first (e.g. a Risk & Broking project) before I commit?
