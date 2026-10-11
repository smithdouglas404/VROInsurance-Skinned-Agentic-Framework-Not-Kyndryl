---
name: Uploaded report source of record
description: Source-first extraction and review rules for uploaded annual reports and other company documents.
---

# Uploaded reports are the source of record

**Rule:** Extract and preserve report-backed facts before web research, review, or user questions. For annual reports, scan the full saved text for financial KPIs, reportable segments, executive statements and quotes, sustainability/climate metrics, and disclosed risks. Do not interpret an empty review array as an empty source category; review layers are additive/corrective. Exclude a fact or category only through an explicit, scope-aware exclusion. Ask only for facts the document truly omits or for genuine entity/reporting-boundary ambiguity.

**Why:** A completed analysis can already contain the facts even when a later “reviewed” object is blank. Treating that blank as an allowlist silently discards the source of record and asks owners to repeat information they already supplied.

**How to apply:** Bind extracted facts to the exact uploaded-document snapshot. Preserve the raw extraction and review history, apply non-empty corrections over source values, and keep entity, period, unit, and reporting basis attached. Before showing a gap or asking a question, compare it with the full extracted source facts.
