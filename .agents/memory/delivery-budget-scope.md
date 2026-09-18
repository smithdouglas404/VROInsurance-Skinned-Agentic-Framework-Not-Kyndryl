---
name: Delivery budget scope
description: Why delivery summaries use explicitly labeled average project budget percentages rather than summed monetary values.
---

Do not aggregate project budget amounts without establishing their currency and
scale. A clearly labeled average of each project's spent/budget percentage avoids
mixing incompatible amounts, but is not a portfolio-weighted consumption rate.

**Why:** live project records mix bare currency codes with explicit million-unit
labels, while existing screens do not consistently interpret their scale.
Assuming all records have the same unit can produce a misleading financial total.

**How to apply:** retain the explicit per-project-average label in delivery
summaries. Before introducing monetary totals or weighted consumption, reconcile
unit provenance rather than guessing a multiplier. Missing spending is not zero;
exclude incomplete pairs and disclose coverage.

Currency-only labels (such as USD) do not establish a legacy project's magnitude.
Do not infer millions from the company currency or nearby records. The same rule
applies to epic cost totals and budget-at-risk cards; disclose excluded records.

**Why:** a portfolio mixed currency-only and explicit-million records, and one
chat calculation divided the raw sum by a million, reporting a nonzero budget as
zero. Reusing the first record's unit elsewhere produced a different false total.

**How to apply:** normalize only explicit currency-plus-scale amounts, keep
currencies separate without an approved FX basis, and label individual ambiguous
amounts as well as aggregate coverage. ROI percentages and progress cannot prove
realized monetary benefits.