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

Generated white-label tenants may leave the flat KPI collection empty while
populating division metrics. Curated report reconciliation may populate the flat
collection instead. Do not assume either collection is always empty.

**Why:** the panel originally looked empty despite populated division dashboards;
later curated disclosures made blanket division fallbacks risk duplication.

**How to apply:** decide business-context fallback using the tenant's full
collection, before applying project/division filters. Project-owned records must
not suppress division context. Curated flat business facts still take precedence
over division fallback; merging both can duplicate differently represented
disclosures. This keeps first-time project entry from removing reported facts.

# Reported business context is not project KPI attribution

Keep explicit project ownership, related business context, and unlinked company
disclosures distinct. Missing targets require an unmeasured category, not fabricated
green/red scores. A relevant project link does not establish that the project
delivered the reported figure.

**Why:** curated annual-report facts appeared as dozens of “tracked KPIs” with
zero health counts, while no project-level measurements or targets had been
reported. Division-wide volumes can also be mistaken for a particular project's
output.

**How to apply:** validate links against the selected tenant and explicit division
scope; use a documented reason for each contextual relationship, not blanket
same-division assignment. Retain every project's coverage gaps. Count the same
records in summaries, filters, cards, and exports, and never infer an exact
measurement date from a reporting year alone.

# Allianz demo measures should show their values without warning labels

For the Allianz demo tenant, the owner wants ordinary measure names and usable
stored planning values in operating screens, not internal copy such as “Awaiting
entry,” “Not recorded,” “Progress not reported,” “illustrative,” or “planning
only.” Synthetic demo data is authorized, but it must be stored and coherent
across the related project, Business Case, Value Stream, KPI and outcome records;
do not fabricate a reported source figure or use a screen-only/random fallback.
If a metric truly has no value, omit that metric tile rather than turning the
missing field into a warning badge. Keep Finance validation distinct from
planning values.

**Why:** The owner repeatedly objected to internal data-state labels and asked
for a complete, connected demo rather than empty cards. Unlinked or screen-only
fallback values make the data less credible and cannot support the requested
case-to-project value story.

**How to apply:** On Allianz operating routes, inspect expanded cards and agent
narratives as well as the first viewport. Prefer persisted, cross-linked demo
measures; hide empty financial tiles until an approved connected value exists.
Do not change cited source facts or Finance approval evidence.
