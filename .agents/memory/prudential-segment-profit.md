---
name: Prudential segment profit
description: Source and interpretation for Prudential division financial values.
---

For Prudential, the 2025 Annual Report's segment table defines segment performance as “adjusted operating income before income taxes”; its figures are non-GAAP amounts in USD millions, not revenue or GAAP net income. The consolidated adjusted operating income total must remain company-level, never copied to individual divisions.

**Why:** The data-quality `profit2024` field is generic, and the same report separately shows a consolidated adjusted-operating-income figure. Using that companywide figure for segments would falsely attribute company earnings to individual divisions.

**How to apply:** When mapping the report's segment table, keep each segment row separate and attach the metric label, period, USD-million unit, annual-report page, and non-GAAP basis in visible source context.

The five business-segment figures exclude Corporate and Other, whose result is reported separately and can be materially negative. The report's total segment adjusted operating income includes that separate line; reconciling items then bridge the adjusted measure to GAAP pre-tax income.

**Why:** A sum of the five segment cards can exceed total segment adjusted operating income without any segment value being wrong, and adjusted operating income is not GAAP income.

**How to apply:** Include Corporate and Other when reconciling segment totals, and keep the separate adjusted-to-GAAP reconciliation visible.

Do not put FY2025 reported amounts in a 2025 target field. If the current schema has no structured FY2025 actual field, keep those amounts explicitly labeled as actuals in sourced descriptions or research snapshots and leave target fields empty.

**Why:** A reported result is not a plan or target; storing it as a target would misstate the evidence and its period.

**How to apply:** Preserve the report period and source with each amount. If a dedicated period-specific actual field is introduced later, move the values there without reusing target fields.

The 2025 Annual Report lists Jacques Chappuis as Head of Global Asset Management and George P. Waldeck as Head of U.S. Businesses, but does not name a separate head for each reportable segment.

**Why:** Assigning a group-level leader to every segment as its individual head would overstate what the officer list supports.

**How to apply:** Keep group-level roles qualified as such; leave a segment leader blank unless the source names one.