# Tenant import driver

Generic, tenant-isolated importer that reuses `tokio-marine/extract.awk` and
`tokio-marine/transform.py`. Filters the old-fork pg_dump to a single
`config_id`, transforms to the current schema, optionally wipes existing rows
for that tenant, then loads.

```
bash scripts/data-imports/_common/import_tenant.sh <dump.sql> <tenant_uuid> <work_dir> [--wipe]
```

Isolation guarantees:
1. `extract.awk` only emits INSERTs whose text contains the tenant UUID literal.
2. `transform.py` re-checks the tenant key column (`config_id`, or `id` for
   `white_label_configs`) and drops rows that merely mention the UUID inside
   text. Tables with no tenant key are dropped entirely.
3. `--wipe` deletes only `WHERE config_id = '<uuid>'` (and the matching
   `white_label_configs.id` row). It never touches other tenants.

## Imports performed (May 12 2026)

| Tenant | UUID | Mode | proj / feat / risk / dep / kpi / bc |
|---|---|---|---|
| Tokio Marine Holdings | `46a7ab82-…1960c` | (prior) | 45 / 180 / 222 / 227 / 194 / 13 |
| Liverpool Victoria Financial Services | `cac6422f-…9286` | fresh | 39 / 291 / 218 / 46 / 9 / 10 |
| Burns & McDonnell, Inc | `07b2d006-…2159` | wipe + reimport | 52 / 276 / 275 / 71 / 25 / 13 |

Full FK isolation audit (post-import, all three tenants):
- features → projects mismatch: **0**
- risks → projects mismatch: **0**
- dependencies → projects mismatch: **0**
- kpis → projects mismatch: **0**
- kpis → business_units mismatch: **0**
- stories → features mismatch: **0**
- BM stale messages (no-config child of `conversations`): **0**

The wipe auto-discovers no-config child tables via `information_schema` so any
future schema additions (e.g. another no-config link table) are wiped without
script changes. Wipe + load run in a single `psql` transaction with
`ON_ERROR_STOP=1`, so a failed load rolls the wipe back.
