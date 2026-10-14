---
name: M&A finance reconciliation semantics
description: Distinguish source matching and explicit FX conversion from finance approval.
---
A reconciliation match is not finance approval. Imported actuals must remain separate from realized totals until a pending ledger submission is explicitly approved through the existing finance workflow.

**Why:** Duplicate imports or currency mixing can otherwise inflate claimed synergies, while a reference-level match can misleadingly appear to certify a business saving.

**How to apply:** Compare opportunity, reporting period, transaction reference, entry type and deal-currency amount together. Preserve original source amounts; foreign currency requires an explicit directional rate, source and effective date. Missing or ambiguous matches stay visible for review rather than becoming new approved actuals.

All exposed finance-import entry points must use the same reconciliation-first staging flow. Do not restore the old Evidence Finance CSV uploader as a direct pending-ledger importer.

**Why:** An alternative importer bypasses deduplication and FX evidence, creating duplicate rows that can later be approved despite a safe reconciliation workbench.

**How to apply:** Regression-check both the workbench and legacy upload endpoint. Keep legacy source documents intact; block new bypass uploads rather than rewriting historical finance records.
