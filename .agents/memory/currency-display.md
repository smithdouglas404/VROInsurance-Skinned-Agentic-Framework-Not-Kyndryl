---
name: Currency display convention
description: Project-wide compact display of large monetary amounts.
---
Large monetary amounts should display with compact magnitude suffixes, such as `$18M` rather than `$18,000,000`, without unnecessary trailing decimal zeroes.

**Why:** The owner explicitly requested this across the application to make financial values easier to read.

**How to apply:** Use compact currency presentation in cards, lists, tables, drilldowns and generated financial summaries. Preserve stored numeric amounts, calculations and editable input precision; retain cents where small per-unit or ledger amounts require them.
