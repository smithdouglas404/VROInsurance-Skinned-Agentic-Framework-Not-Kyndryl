---
name: Prudential segment profit
description: Source and interpretation for Prudential division financial values.
---

For Prudential, the 2025 Annual Report's segment table defines segment performance as “adjusted operating income before income taxes”; its figures are non-GAAP amounts in USD millions, not revenue or GAAP net income. The consolidated adjusted operating income total must remain company-level, never copied to individual divisions.

**Why:** The data-quality `profit2024` field is generic, and the same report separately shows a consolidated adjusted-operating-income figure. Using that companywide figure for segments would falsely attribute company earnings to individual divisions.

**How to apply:** When mapping the report's segment table, keep each segment row separate and attach the metric label, period, USD-million unit, annual-report page, and non-GAAP basis in visible source context.