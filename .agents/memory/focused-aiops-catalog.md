---
name: Focused AIOps catalog
description: How a tenant opts out of one-service-per-project AIOps coverage (MetLife), and why.
---
Owner wants AIOps to show only a few services tied to projects that matter, not a laundry list.
Setting grounded_facts `aiopsCatalogScope: "focused"` stops automatic per-project coverage inserts and hides virtual per-project rows; only projects with a real service are in AIOps scope.

**Why:** MetLife owner (Dec 2026) asked for a small set of services that show how AIOps data improves project insights.
**How to apply:** when curating a tenant's catalog, also rewrite grounded_facts.observability (it is reconciled by slug and would re-add deleted services) and keep healthSignalsSeededAt set so generic signals are not layered on.
