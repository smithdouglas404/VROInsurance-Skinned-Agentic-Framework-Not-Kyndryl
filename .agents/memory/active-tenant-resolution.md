---
name: Active tenant resolution is implicit and mutable
description: "Active tenant" = most-recently-applied config, not an explicit flag; it gets mutated as a side effect, which causes per-tenant ops to hit the wrong company.
---

# Active tenant is "most-recently-applied", and that timestamp is mutable

## Owner-required active company
Allianz is the owner's expected active company in both development and production. Do not switch another company active as a side effect of an audit, test, or enrichment operation.
**Why:** The owner explicitly stated that the active tenant should be Allianz in development and production.
**How to apply:** Check both environments independently. Do not assume publishing copies tenant records; if Allianz is missing in production, explain the transfer and overwrite implications before changing production data.

`getActiveConfigId()` (server/storage.ts) does **not** read an `is_active`/`active`
flag — there is none. It returns the config with the newest `applied_at`
(`ORDER BY applied_at DESC`, excluding `wl-int-%` test tenants), cached 5s.

**Why this bites:** earlier work has deliberately **bumped a tenant's `applied_at`**
to force it active (e.g. so executive-insights generation, which runs on the active
config, targets that tenant). That silently changes which company every background
job and every un-scoped (`getActiveConfigId`) path operates on.

**The failure mode that actually happened:** a long/expensive per-tenant operation
(deep annual-report grounding scan) was run against a config id carried forward in
a task summary (Chubb), while the user was viewing a different tenant (Aon). ~2h of
AI credits were spent on the wrong company.

**How to apply — before ANY expensive or destructive per-tenant operation:**
- Do NOT trust a config id inherited from a task summary, prior session, or
  hardcoded constant. Re-validate it.
- Resolve the tenant the user actually has open. The UI selects per-request via the
  `x-config-id` header (`getRequestConfigId`); background defaults to
  `getActiveConfigId()` (newest `applied_at`). Confirm these agree, and confirm the
  resolved company name with the user when spending credits.
- Adding a new customer via the wizard sets `applied_at=now`, so it correctly
  becomes the active tenant — that path is safe. The risk is manual/admin ops that
  pin a stale id.

## Similar names are not authorization to delete another tenant
Onboarding may rebuild only its explicit target config; do not deduplicate other customers by a name prefix.
**Why:** Prefix-based cleanup in apply could delete a distinct customer's data even though the new run was intended to be isolated.
**How to apply:** Keep deletion an explicit, separately authorized operation. Compare other tenants' project/division identifiers before and after sensitive onboarding operations.

New-company onboarding must use that company's own tenant, never the currently active customer's tenant.
**Why:** The user explicitly requires Allianz to be isolated from existing customers; active selection is not permission to reuse another customer's data scope.
**How to apply:** Keep source documents, analysis jobs, and applied dashboard rows on the new company's explicit config ID, and verify tenant-local relationships after apply.

## Production promotion must preserve applied tenant data
Promote only the intended company's complete tenant data; never overwrite the entire production database or relabel another company's records.
**Why:** The user explicitly requires no data loss or cross-company contamination. Saved research is not necessarily a snapshot of the applied dashboard: later additions can exist only in the tenant's operational rows.
**How to apply:** Compare saved research with applied records before selecting an import method. Reject a reconstruction that omits later additions. Creating an incomplete new production tenant is not deletion of the source tenant; explain these risks distinctly. Counts alone establish scope, not a complete content-isolation audit.

## Client hydration must not select a placeholder tenant
Wait for the company configuration to resolve before issuing tenant-keyed AI requests, and send the same explicit tenant identifier used in the query cache key.
**Why:** a transient `default` client configuration replaced a correctly resolved company during hydration, causing the executive panel to disappear and initiate AI generation for the wrong tenant.
**How to apply:** distinguish “configuration not loaded” from a genuinely selected default company. Shared request helpers must preserve explicit tenant headers rather than overwrite them with mutable global state.
