# NextEra Energy tenant onboarding research

**Research cutoff:** October 13, 2026 (America/New_York)  
**Workspace label:** Nextera  
**Legal identity:** NextEra Energy, Inc. (NYSE: NEE)  
**Coverage:** FY2025 annual report/combined Form 10-K; FY2026 Q2 Form 10-Q and earnings release; 2026 proxy and May investor presentation; sustainability data and assurance materials; regulator and transaction records.

## What was reviewed and how

The supplied PDF contains 144 pages and is a combined NextEra Energy / Florida Power & Light Form 10-K, not a separate shareholder-letter book. Its embedded text and the supplied Markdown companion have unreliable character mapping. Core accounting figures were checked against SEC filing HTML and filed table components R107/R108; segment and operating detail was cross-checked against company IR sources. Sustainability figures were checked against the 2025 Data Appendix, Environmental Stewardship report and Cameron-Cole limited-assurance opinion. Current transaction and regulatory status was checked against issuer, SEC and commission records.

All 144 PDF pages have now been rendered and OCR-processed, and all 12 contact sheets were visually inspected. The complete page-numbered text is retained in [the OCR source](nextera-energy-onboarding/sources/nee-fy2025-annual-report-ocr.md), with a [deterministic page coverage index](nextera-energy-onboarding/sources/nee-fy2025-annual-report-page-index.md). Cover, intentionally blank, signature, exhibit and back-matter pages are included. This completes extraction coverage, not independent verification of every OCR table cell; numerical dashboard actuals continue to use the SEC HTML and other cited source checks. The source registry lists 34 distinct URLs; snippet-only items are marked and are not used for numeric claims. The source onboarding payload contains 49 financial/operating KPIs, 25 sustainability/environment/safety metrics, both reportable segments and 11 risk disclosures.

The portfolio now includes five regular, non-M&A delivery plans per reportable segment, alongside three retained M&A-linked project trackers (13 projects total). The regular plans cover grid reliability, large-load readiness, storm protection, environmental stewardship, affordability/business planning/OCM, restart review, renewables/storage backlog, transmission, disclosure governance and asset AIOps/workforce enablement. Each regular project has a formal objective with three key results, three additional project-control KPIs, an epic, features and stories. Proposed control targets are explicitly distinguished from reported company targets. Key results start at a labeled modeled zero planning baseline; project-control KPI measurements remain unset until owners provide evidence. New planning budgets are labeled modeled estimates, not reported company budgets. Existing owner/project records are preserved.

No standalone Chairman letter was present in the supplied annual-report PDF. The 2026 Proxy includes a Lead Director letter by Amy B. Lane. Her quotation is attributed to her role, not to the Chairman. Strategy themes below are sourced to the proxy and investor materials, not presented as a fabricated Chairman quote.

## Executive overview

NextEra Energy is a U.S. electric utility and energy-infrastructure company with two reportable operating segments: FPL, a regulated Florida utility, and NextEra Energy Resources (NEER), the competitive generation/infrastructure business. NextEra Energy Transmission (NEET) is included in NEER for segment reporting, not a third reportable segment. FPL serves more than six million customer accounts; NEER reported roughly 121 million MWh of generation in FY2025.

FY2025 consolidated operating revenues were $27.412B, operating income $8.280B, and net income attributable to NextEra Energy, Inc. $6.835B. These are different accounting measures. Reported adjusted FY2025 net income was $7.683B and adjusted EPS $3.71 (non-GAAP). FY2026 adjusted EPS guidance is $3.92–$4.02, and management's May 2026 presentation targets 8%+ adjusted EPS CAGR through 2035 off FY2025 adjusted EPS. Guidance and long-range targets are not realized actuals.

The group is investing for utility reliability and growth while pursuing large-load and data-center opportunities. FPL disclosed 21 GW of large-load interest, including 12 GW in advanced discussions; these are not executed contracts. NEER disclosed a 35.1 GW renewables/storage backlog at Q2 2026 and a 15 GW data-center large-load base case by 2035; neither is installed capacity or contracted revenue. FPL's $90–$100B investment plan through 2032 is a plan, not actual expenditure.

Current decision points include FPL rate recovery and customer affordability, storm hardening, federal tax-credit/emissions-policy changes, large-project delivery and supply-chain constraints, merchant power/fuel exposure, and M&A approvals/integration. The FPL 2027 Storm Protection Plan filing requests approximately $1.105B of jurisdictional revenue requirement; it is proposed recovery, not approved spend. The announced Dominion combination remains proposed and subject to approvals. Symmetry closed in January 2026, but public sources do not disclose its synergy target or internal integration status.

Environmental reporting needs careful basis management: the 2024 SASB gross-global Scope 1 figure is 42,674,351 MT CO2e, while the separate CY2024 limited-assured Scope 1 inventory is 43,409,916.37 MT CO2e. Source documents state different reporting bases/boundaries. Scope 3 in the assurance statement covers only Categories 3 and 6. NextEra's environmental report also qualifies its 2045 ambition: it says the company does not see a realistic path to actual zero-carbon emissions by 2045. Do not summarize this as an unqualified net-zero commitment.

## FY2025 audited financial and segment facts

All amounts are USD millions unless noted. Values retain the Form 10-K line labels.

| Measure | FY2025 / date | Comparator | Basis |
|---|---:|---:|---|
| Consolidated operating revenues | 27,412 | 24,753 FY2024 | Audited; not relabeled as net operating revenues |
| Operating income | 8,280 | — | GAAP operating income, not adjusted operating profit |
| Net income attributable to NEE | 6,835 | 6,946 FY2024 | Exact attribution retained |
| Adjusted net income | 7,683 | — | Non-GAAP FY2025 company measure |
| Adjusted EPS | $3.71 | — | Non-GAAP FY2025 company measure |
| Total assets | 212,721 at Dec. 31, 2025 | 190,144 at Dec. 31, 2024 | Balance-sheet amounts |
| Cash and cash equivalents | 2,809 at Dec. 31, 2025 | — | Balance-sheet amount |
| Net cash provided by operating activities | 12,485 | 13,260 FY2024 | Cash-flow statement |
| Capital expenditures, independent power and other investments and nuclear fuel purchases | 24,606 | 24,729 FY2024 | Exact R108 line; includes nuclear fuel purchases |
| Employees | Approximately 17,400 | — | As of year-end 2025 |

### Reportable segments

| Segment | FY2025 revenue | FY2024 revenue | FY2025 net income | FY2024 net income |
|---|---:|---:|---:|---:|
| FPL | 18,262 | 17,019 | 5,012 | 4,543 |
| NEER | 8,760 | 7,542 | 2,975 | 2,299 |

Only FPL and NEER are reportable segments. NEET is within NEER. Consolidated totals and segment amounts should not be mixed without preserving eliminations/unallocated items.

### Capacity and generation basis

- FPL 10-K: approximately 36,616 MW net generating capacity for serving load (36,372 MW from FPL-owned facilities and 244 MW available through PPAs). The separate portfolio spreadsheet reports 36,954 MW of firm and non-firm system capacity. These are differently defined figures; both are retained with their source labels and not reconciled into one number.
- NEER 10-K: approximately 35,647 MW contracted net generating capacity and approximately 1,878 MW merchant net generating capacity. The separate portfolio spreadsheet reports 37,382.6 MW total net generating capability. The report keeps those source bases distinct.
- FY2025 output mix by MWh: FPL 68% gas, 20% nuclear, 11% solar, 1% other; NEER 62% wind, 18% solar, 16% nuclear, 4% natural gas. Do not confuse this with capacity mix by MW.

### FY2026 Q2 and forward-looking disclosures

The Q2 release reports three-month GAAP net income of $3.144B versus $2.028B in Q2 2025 and adjusted net income of $2.407B versus $2.164B. Six-month operating cash flow was $7.276B versus $5.958B. FPL six-month revenue was $9.167B versus $8.705B and net income was $2.874B versus $2.591B. Q2 total assets were $232.807B at June 30, 2026. These interim figures are unaudited and separate from FY2025 audited results.

## Sustainability, ESG and operating statistics

All environmental values below are company/group disclosures unless explicitly identified as FPL or NEER. Values retain their reported periods and units.

| Topic | 2024 value | Boundary / caveat |
|---|---:|---|
| SASB gross global Scope 1 | 42,674,351 MT CO2e | 2023: 41,323,533; joint sites adjusted to ownership share; source notes CO2 vs CO2e difference |
| Separately assured Scope 1 inventory | 43,409,916.37 MT CO2e | CY2024 limited assurance; not interchangeable with SASB row |
| Scope 2, location-based | 24,559.89 MT CO2e | CY2024 inventory boundary applies |
| Scope 2, market-based | 25,603.00 MT CO2e | CY2024 inventory boundary applies |
| Scope 3 | 65,222.95 MT CO2e | Categories 3 and 6 only; not full Scope 3 |
| Emissions covered by limiting regulations | 0.5% | 2024 SASB; 2023: 0.21% |
| Emissions covered by reporting regulations | 100% | 2024 SASB; 2023: 100% |
| Owned-generation CO2 | 42,627,033 MT CO2 | CO2, not CO2e; 2023: 41,280,028 MT |
| NOx / SO2 / PM10 | 6,590 / 369 / 729 MT | 2024; 2023: 7,423 / 454 / 667 MT respectively |
| Lead / mercury | 0.04 / 0.004 MT | 2024; 2023: 0.03 / 0.01 MT |
| SF6 emissions | 17,009 MT CO2e | 2024; 2023: 9,199 MT |
| Water withdrawal / consumption | 7,840,189 / 114,244 thousand m³ | 2024; nearly 75% of withdrawal was saltwater |
| Withdrawal / consumption in high or extremely high water-stress regions | 0.0009% / 0.0591% | 2024; one of 25 operating/ownership-share power sites in those regions |
| Water permit noncompliance | 0 incidents | 2024 SASB |
| Coal combustion residuals generated | 52,530.73 tons | 2024; source unit retained |
| CCR recycling rate | 443.76% | 2024; above 100% because reuse included a facility that no longer generates CCR |
| CCR impoundments | 4 | One low, two significant and one high hazard; all rated satisfactory; one closure completed, two continuing and one started |
| TRIR / fatality rate | 0.35 / 0.0 | 2024; TRIR was 0.24 in 2023; NMFR not tracked comparably |
| Smart-grid technology coverage | 99% of electric load | 2023 and 2024 SASB disclosure |

Cameron-Cole provided limited assurance for the CY2024 inventory under the stated GHG/ISO framework. The opinion specifies exclusions and reports a CY2023 emissions-rate baseline error caused by an incorrect temperature basis for fuel-density constants. This is a data-quality and comparability issue; it does not authorize silently replacing the SASB table figure.

FPL affordability disclosures include typical monthly bills of $72.01 at 500 kWh and $134.14 at 1,000 kWh in 2024, versus $72.57 and $135.40 in 2023. The Data Appendix's 2023 average rates are $0.1492/kWh residential, $0.1138 commercial and $0.0867 industrial. Its 2024 table points to separate rate sheets, so these 2023 rates are not presented as FY2024 values.

## Strategy, leadership and current concerns

The 2026 Proxy names John W. Ketchum as Chairman and CEO and identifies Amy B. Lane as Lead Director. Lane's governance letter says: “I strongly believe our management team is equipped to develop innovative approaches that help the Company achieve positive outcomes and deliver long-term value for both shareholders and stakeholders.” This is her statement as Lead Director, not a Chairman quotation.

Company materials emphasize FPL investment/reliability and rate affordability, growth from data centers and large loads, NEER renewable/storage/transmission buildout, 8%+ adjusted EPS growth guidance, and transaction execution. These are stated strategies or expectations, not realized results. Current risks include regulatory decisions, customer bill impacts, major-program supply chain/cost/schedule execution, tax-credit and federal policy change, financing/refinancing, severe weather, merchant power exposure, ongoing emissions-boundary limitations, nuclear licensing and transaction approvals.

The EPA page reports a September 14, 2026 signed partial repeal of carbon-pollution standards for fossil-fuel-fired units and a supplemental proposal. This is recorded as an evolving policy matter; no conclusion about subsequent court, stay, or effective status is inferred from that source.

## M&A workspace setup

The tenant's M&A workspace contains three public-source transactions in addition to the pre-existing, visibly synthetic Apex Energy Services demo. Public facts and modeled execution data are kept distinct. Undisclosed deal values and synergy targets remain null and display as “Not disclosed,” not $0. To demonstrate the actual workflow, the three public-source deals also have explicitly labeled illustrative workstreams, role-based owners, statuses, milestones, opportunity cases, risks and value-ledger rows. Those assumptions are not NextEra or counterparty forecasts, approved integration plans, or reported actuals.

1. **Symmetry Energy Solutions — post-close tracking.** NextEra Energy Resources announced the acquisition December 8, 2025; it closed January 9, 2026. The Q2 2026 filing describes approximately $0.8B cash consideration plus approximately $0.3B in estimated working-capital/other adjustments subject to adjustment. The deal-value field captures the $0.8B base only; it is not total consideration. No public synergy target or internal integration status was disclosed.
2. **Dominion Energy combination — regulatory review.** Announced May 18, 2026; expected close is second half of 2027 subject to approvals. South Carolina docket 2026-186-EG showed an October 12, 2026 entry and remained open. The transaction is not closed; deal value and synergy target remain undisclosed.
3. **FPL 660 MW dual-fuel peaking-facility acquisition — regulatory/closing tracker.** The 10-K states FERC approval in 2025 and expected close in 2027. Asset identity, consideration, exact close date and synergy target remain undisclosed in the cited passage.

The three public-source deals contain 14 illustrative workstreams, 40 milestones, 11 modeled opportunities, eight modeled risks and 14 pending forecast/integration-cost ledger entries. Role owners, progress and scenario amounts are clearly labeled illustrative. All ledger rows remain pending; no realized savings or finance approvals are recorded. Two synthetic vendor CSVs demonstrate procurement matching and produce four exact-name candidates that require human review; spend overlap is not savings. Public-source links are included in each deal record. The Apex demo remains labeled synthetic and is not a NextEra actual.

A source-anchored planning project also tracks the proposed Duane Arnold 610 MW restart: NRC exemption and license amendments remain under review, and the draft EA/FONSI is not final approval or operating capacity. Its project budget, schedule and execution status are illustrative demo assumptions. Other public initiatives include FPL's storm-cost request, the Google Cloud partnership and the proposed Dominion transaction.

## Owner review items left open

- Confirm internal accountable owners, integration plans, synergy targets, cost baselines and finance-approved realized value for each real transaction.
- Supply the target asset name and closing details for FPL's 660 MW peaking-facility acquisition if internally available.
- Confirm final disposition of the FPL rate appeal, 2027 storm-plan request, shareholder settlement process and Dominion approvals before updating status.
- Reconcile the two FPL capacity definitions and NEER portfolio figures only if an authoritative bridge is available; current records preserve each source basis separately.
- Choose which emissions basis is the approved executive comparison and keep the other as separately reported evidence.
- Replace modeled project budgets, schedules, owners and delivery progress with owner-approved inputs before treating them as company plans or actuals. Project business cases remain not valued; public-source figures retain their original scope and basis.

## Source registry

See research/nextera-energy-onboarding/sources.json for 34 deduplicated URLs, evidence level and local evidence paths. The import payload at research/nextera-energy-onboarding/import-payload.json contains 49 financial/operating KPIs, 25 climate/ESG metrics, both reportable segments, 11 disclosed risk areas and eight planning projects; the M&A seed and deal descriptions keep public transaction facts separate from modeled workflow data. Snippet-only sources are marked as discovery only and are not the basis for numeric claims.
