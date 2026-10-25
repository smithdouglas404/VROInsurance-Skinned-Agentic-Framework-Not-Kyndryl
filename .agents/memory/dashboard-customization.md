---
name: Opt-in dashboard customization
description: Preserve the demo view and avoid treating demo access as authenticated personalization.
---

Company widget policies must not rearrange dashboards for people who have never opted into section customization. Reset is an explicit opt-in to following the company default.

**Why:** This feature was requested as optional post-demo work, with preservation of the existing demo appearance taking precedence over automatically applying administrator defaults.

**How to apply:** Keep the untouched view distinct from an intentionally empty personal view and from a view following company defaults. Avoid auto-saving on mount or on opening Customize.

Personal preference and company-policy writes must fail closed when only demo identity is available; do not enable or replace authentication as a side effect of dashboard customization.

**Why:** Demo access historically bypassed authentication and assigned anonymous admin access. Treating that as a real account would mix visitors' preferences and permit public changes to company policy. Sign-in restoration was subsequently authorized separately; see [public demo access policy](auth-access-policy.md).

**How to apply:** Verify actual authenticated identity and stored admin authorization before persistence, while leaving the demo dashboard readable.

Public-demo PM inquiries must remain available without adding a surprise login
wall, but are stateless and cannot save conversations or create proposals.

**Why:** demo access is intentionally public, whereas shared anonymous histories
and keyword-triggered mutations would mix visitors' data and change the demo.

**How to apply:** keep read-only demo chat distinct from authenticated history and
proposal capabilities; do not mistake a permissive demo middleware for identity.

The delivery section's default presentation should prioritize business outcomes
over operational flow metrics. Preserve Delivery Risk and Budget Consumption
when changing the surrounding cards unless the user explicitly asks otherwise.

**Why:** the user selected those two cards as the reference format and requested
benefits, investment returns, strategic goals, and customer outcomes rather than
cycle time or throughput on the executive view.

**How to apply:** use the same compact summary-and-drilldown format for new
business cards. Keep operational metrics accessible in detail/customization,
and preserve explicitly saved personal layouts rather than silently resetting them.

Prioritize M&A, KPIs, VRO Framework, and Portfolios in navigation. Other tools
should remain available as secondary navigation, not be removed.

**Why:** The owner explicitly asked to de-emphasize everything except these four
areas, rather than delete features or tenant data.

**How to apply:** Preserve this hierarchy when adding navigation destinations;
keep secondary navigation user-expandable without automatically reopening it.

The Value Home “projects to start next” shortlist may contain only created project records in Draft or Pending Approval. Do not include unconverted Business Cases or imply a predicted start probability.

**Why:** The owner explicitly chose project records only for the executive shortlist; project status is evidence, while a probability would be an unsupported inference.

**How to apply:** Let the user select up to three eligible projects and show their actual approval status, segment, and recorded delivery/start details. If those details are absent, label them as unavailable rather than estimating them.
