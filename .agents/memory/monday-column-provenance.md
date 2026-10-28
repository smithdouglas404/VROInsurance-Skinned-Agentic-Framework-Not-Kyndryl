---
name: Monday column provenance
description: Preserve accurate source-column labels when reading Monday item values.
---

For Monday GraphQL item reads, `column_values.text` contains the cell value, not the human-readable column title. Preserve provenance by joining each value's `id` to the board's `columns { id title }` metadata.

**Why:** A text alias used as a title mislabeled a long Gatekeeper JSON payload as its source column title, which caused validation to fail before the webhook could stage the review.

**How to apply:** Any Monday webhook, source-read, or evidence-capture path that needs a source column name must retrieve board column metadata and match by ID. Never infer a column label from its cell value.
