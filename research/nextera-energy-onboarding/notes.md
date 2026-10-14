# NextEra Energy onboarding — research notes

Status: reviewed source set; Nextera development tenant applied and full-onboarding checks passed. Research cutoff: 2026-10-13 (America/New_York).

## Verified identity and segments
- Requested workspace label: Nextera. Legal entity: NextEra Energy, Inc. (NYSE: NEE), headquartered in Juno Beach, Florida.
- Two reportable operating segments only: FPL and NEER; NEET is included in NEER.
- FY2025 segment results (USD millions): FPL revenue 18,262 / net income 5,012; NEER revenue 8,760 / net income 2,975. FY2024 comparators retained in the import.
- FPL net generating capacity for serving load per 10-K: 36,616 MW (36,372 owned + 244 PPAs). Separate portfolio table: 36,954 MW firm/non-firm system total. Keep definitions distinct.
- NEER contracted capacity 35,647 MW and merchant capacity 1,878 MW; separate portfolio table total net generating capability 37,382.6 MW. Do not collapse bases.

## Financials and outlook
- FY2025 operating revenues $27.412B; operating income $8.280B; net income attributable to NEE $6.835B; adjusted net income $7.683B (non-GAAP); adjusted EPS $3.71 (non-GAAP).
- Total assets $212.721B; cash $2.809B; operating cash flow $12.485B; capital expenditures, independent power and other investments and nuclear fuel purchases $24.606B (exact R108 label).
- Q2 2026/interim data kept separate and marked unaudited; $3.144B quarterly GAAP net income, $2.407B adjusted net income, and $7.276B six-month operating cash flow.
- FY2026 adjusted EPS guidance $3.92–$4.02; 8%+ adjusted EPS CAGR target through 2035; forward-looking, not actual.
- Excluded unverified debt amounts and all values from the unverified Nextera seed KPI JSON.

## Sustainability and scope controls
- Import includes 25 environmental/safety measures: Scope 1/2/partial Scope 3, coverage, air pollutants, water, CCR, TRIR/fatality and smart-grid data.
- Retain both 2024 Scope 1 figures: SASB gross global 42,674,351 MT CO2e and separate Cameron-Cole limited-assured inventory 43,409,916.37 MT CO2e. Source boundaries differ; do not merge.
- Scope 3 categories 3 and 6 only. 2045 zero-carbon language is qualified. Environmental assurance is limited and has stated exclusions; the 2023 emissions-rate baseline error is noted.
- Sustainability values remain group-level unless the source explicitly defines FPL/NEER scope.

## Current transaction and regulatory status
- Symmetry closed 2026-01-09; about $0.8B cash consideration plus about $0.3B estimated working-capital/other adjustments subject to adjustment. No synergy target disclosed.
- Dominion combination remains proposed; expected close 2H 2027 subject to approvals. South Carolina docket latest cited entry 2026-10-12; not closed. No deal value or synergy target entered.
- FPL 660 MW dual-fuel peaker: FERC approval reported in 2025; expected close in 2027; price and synergies not disclosed.
- M&A workspace: three public-source deals plus the pre-existing synthetic Apex demo; 14 modeled workstreams, 40 milestones, 11 illustrative opportunities, eight illustrative risks and 14 pending forecast/integration-cost entries. None are approved/realized values.
- Symmetry vendor matching demo uses two explicitly synthetic CSVs; four exact-name overlap candidates require human review and do not represent actual suppliers or savings.
- FPL 2027 Storm Protection Plan recovery request: $1,104,884,879 proposed jurisdictional revenue requirement (not approved or actual); hearing held 2026-09-15 through 09-17, final disposition not verified.
- Duane Arnold: proposed 610 MW restart, NRC draft EA/FONSI, final approval not verified.

## Evidence and process notes
- Supplied PDF is a 144-page combined NEE/FPL 10-K. All 144 pages are now OCR-processed and all contact sheets visually inspected. Complete source text and deterministic PDF-page coverage index are retained under sources/nee-fy2025-annual-report-*.md. OCR coverage is complete; table-cell numerical verification still relies on SEC HTML and official records.
- The annual-report PDF contains no standalone Chairman letter. Amy B. Lane's proxy statement is a Lead Director letter and is attributed accordingly.
- Source registry: 34 unique URLs, snippet-only items marked; source registry and individual saved evidence are in this folder.
- Import payload: import-payload.json; regular-project-plans.json adds preservation-safe delivery plans to the cached tenant research. The Nextera development tenant has five non-M&A plans per segment plus three retained M&A-linked trackers. The regular projects have formal OKRs/key results and project-control KPIs as well as epics/features/stories. Proposed targets are not reported company results. Existing tenant and M&A records were preserved.
- Project-level budgets, dates, progress and role owners are explicitly illustrative modeled inputs, not company-reported or approved. Project business cases remain not valued. Source-backed financial and ESG facts retain their reported scope, period and citations.
- The existing synthetic Apex M&A demo is preserved and remains clearly labeled; public-source deal terms/status and modeled integration scenarios are separately classified.
