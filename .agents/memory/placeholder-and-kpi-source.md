---
name: Placeholder names + KPI table source
description: Why grounded exec writes must filter placeholders, and which table holds white-label KPIs.
---

# Executive names: never persist placeholders

A 10-K names its officers by reference to the proxy statement, so the document
parser legitimately returns "Not specified in document" for CEO/CFO. Every path
that writes ceo/cfo/cro from grounded facts MUST gate on `isPlaceholderName()`
(in `server/documentGrounding.ts`) or it will clobber good researched names with
a placeholder and surface garbage in the UI.

**Why:** placeholders are honest parser output, not data — they must never win
over a real, sourced name.

**How to apply:** there are THREE write paths (config override, ai_research_data
patch, and the company_overview write in `applyGroundedFactsToDashboard`). Guard
all of them. Real leader names usually already exist in
`ai_research_data.leadershipInsights` (role + leader + source) — promote from
there (`ensureTenantExecutives`), deterministically, no AI, only filling
placeholder/blank slots (no fabrication).

# KPI panel reads the wrong table by default

White-label tenants leave the flat `kpis` table EMPTY by design; real KPIs live
in `division_kpis`. The KPI panel / `/api/kpis` historically read only the flat
table, so a fully-seeded tenant looked empty ("run wizard").

**Why:** dashboards read `division_kpis`; the flat table is never seeded.

**How to apply:** fall back to `division_kpis` (mapped to the panel's DbKpi
shape) ONLY when the flat table returns zero rows AND no project/businessUnit
filter is set — otherwise tenants that DO have flat rows (e.g. Chubb) break.
