---
name: Opt-in dashboard customization
description: Preserve the demo view and avoid treating demo access as authenticated personalization.
---

Company widget policies must not rearrange dashboards for people who have never opted into section customization. Reset is an explicit opt-in to following the company default.

**Why:** This feature was requested as optional post-demo work, with preservation of the existing demo appearance taking precedence over automatically applying administrator defaults.

**How to apply:** Keep the untouched view distinct from an intentionally empty personal view and from a view following company defaults. Avoid auto-saving on mount or on opening Customize.

Personal preference and company-policy writes must fail closed when only demo identity is available; do not enable or replace authentication as a side effect of dashboard customization.

**Why:** Demo access historically bypassed authentication and assigned anonymous admin access. Treating that as a real account would mix visitors' preferences and permit public changes to company policy. Changing the application's sign-in behavior was outside the post-demo customization request.

**How to apply:** Verify actual authenticated identity and stored admin authorization before persistence, while leaving the demo dashboard readable.

Public-demo PM inquiries must remain available without adding a surprise login
wall, but are stateless and cannot save conversations or create proposals.

**Why:** demo access is intentionally public, whereas shared anonymous histories
and keyword-triggered mutations would mix visitors' data and change the demo.

**How to apply:** keep read-only demo chat distinct from authenticated history and
proposal capabilities; do not mistake a permissive demo middleware for identity.