---
name: Active tenant resolution and browser pinning
description: Preserve explicit tenant scope from browser selection through caches, API transport and storage; do not confuse it with the mutable global default.
---

## Browser tenant pinning

A per-tab tenant override must scope the company provider and its query cache as well as API transport. Do not let a pinned project link load the globally active company configuration.

**Why:** Transport supported tenant overrides while the company provider still read global active configuration; explicit headers derived from that provider then selected the wrong tenant despite a pinned URL.

**How to apply:** Resolve a pinned configuration by its explicit ID through the read-only config endpoint, key the provider query by that override, and never implement a per-tab pin by changing global applied timestamps.

Explicit request scope must reach storage reads, including secondary widgets and comparison data. Custom query functions must use tenant-aware transport and tenant-specific cache keys.

**Why:** A correctly labeled Bupa Group screen still fetched another company's project totals and benchmarks through paths that retained the global default. Correct branding alone does not prove data isolation.

**How to apply:** Check a non-default company while the global default remains different. Verify nested project links, aggregate totals and benchmark ownership, not only the main company response.

When the user identifies the tenant currently in scope, treat that tenant as authoritative; do not replace it with the global active tenant reported by an unscoped endpoint. Use the identified tenant's explicit config ID for data checks and clearly distinguish a browser-pinned tenant from the global default.

**Why:** The global default can differ from the tenant shown in the user's browser, and using it caused an irrelevant MetLife check while the user was working in Pacífico.

**How to apply:** Carry the user's stated tenant through all queries and debugging. If a global endpoint disagrees, report that only as a separate diagnostic, not as the current screen's tenant.

Persist an explicit `?tenant=<id>` pin in `sessionStorage`, never `localStorage`.
Without a URL pin or same-tab session pin, resolve the company's current applied
configuration.

**Why:** a localStorage tenant pin survived company switches and was shared by
every tab; the dashboard could keep displaying Allianz while the active tenant
and server API correctly resolved to Nextera.

**How to apply:** use the URL query for explicit links, scope any continuation to
the same tab, and ignore old cross-tab `tenantOverride` values in localStorage.

# Active tenant is "most-recently-applied", and that timestamp is mutable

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

Database-backed browser fixtures that might survive an interrupted test must use
the `wl-int-` company-name prefix and must not set `applied_at`. Teardown alone is
not enough to protect the active company.

**Why:** a browser review test repeatedly left an applied fixture tenant behind
after aborted runs; because active-company selection follows newest `applied_at`,
the test company became the dashboard tenant even though its data rows were
separate.

**How to apply:** keep browser-test configs unapplied, use the established
test-tenant prefix, and still clean all fixture-owned rows in `finally`.
