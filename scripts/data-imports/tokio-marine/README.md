# Tokio Marine tenant import (Task #25)

One-shot migration of the Tokio Marine tenant
(`config_id = 46a7ab82-d8f9-4efa-9cfa-ae043321960c`) from an old-fork
`pg_dump` (`attached_assets/tokio_1778576794503.sql`, 130MB, 313k INSERTs,
71 tables, 7 tenants) into the current dev DB **without touching the 6
existing tenants**.

## Result

8991 Tokio rows loaded, 0 errors. Tokio appears as the 7th "Ready
Dashboard" on `/select`. All 247 regression tests pass; typecheck clean.
The 6 pre-existing tenants (AXA, Burns & McDonnell, Pacífico, RIMAC,
UnipolSai, WTW) were verified untouched.

| Table              | Tokio rows loaded |
|--------------------|------------------:|
| agent_activity_log | 4216 |
| interventions      | 1264 |
| tasks              | 843 |
| stories            | 414 |
| resources          | 363 |
| dependencies       | 225 |
| risks              | 219 |
| audit_trail        | 211 |
| kpis               | 194 |
| features           | 180 |
| milestones         | 180 |
| agent_task_queue   | 105 |
| agent_memory       | 86 |
| project_metrics    | 61 |
| projects           | 45 |
| project_financials | 45 |
| division_risks     | 32 |
| division_kpis      | 31 |
| benchmarks         | 26 |
| climate_metrics    | 20 |
| alerts             | 20 |
| capabilities       | 18 |
| vro_metrics        | 18 |
| teams              | 14 |
| key_results        | 15 |
| business_cases     | 13 |
| agent_patterns     | 11 |
| division_okrs      | 10 |
| policies           | 10 |
| divisions          | 9 |
| enterprise_risks   | 9 |
| agent_discussions  | 8 |
| epics              | 8 |
| challenges         | 8 |
| sprints            | 7 |
| executive_insights | 7 |
| notifications      | 6 |
| arts               | 5 |
| program_increments | 5 |
| enterprise_risk_categories | 5 |
| strategic_themes   | 5 |
| okrs               | 5 |
| portfolios         | 4 |
| business_units     | 4 |
| value_streams      | 3 |
| uploaded_document_files | 2 |
| company_overview   | 1 |
| white_label_configs | 1 |

## Approach

1. **Filter dump to one tenant (coarse pass)** — `extract.awk` accumulates
   each `INSERT INTO public.<tbl> VALUES (...)` statement until it sees
   a line ending in `);` and emits the statement only if the Tokio UUID
   appears anywhere in its text. This is a deliberately permissive
   pre-filter: it can include false positives (other tenants' rows that
   merely mention "Tokio" in a JSON payload) and it relies on the
   convention that `pg_dump` does not embed literal `\n);` inside text
   values without escaping. Both of those concerns are resolved by step 2.
2. **Build current-schema-aware load file** — `transform.py` (this dir)
   re-parses each statement with a proper SQL string-state tokenizer
   (handles `''` escapes, parenthesis depth, embedded commas) and:
   - Queries current `information_schema` for ordered column lists per
     table.
   - **Strict tenant filter**: refuses to emit any INSERT for a table
     that does not have a tenant key (`config_id`, or `id` for
     `white_label_configs`), and drops any row whose tenant key does
     not equal the Tokio UUID. This caught 14 `audit_trail` rows that
     mentioned Tokio in payloads but belonged to other tenants. Every
     emitted INSERT is guaranteed to be Tokio-owned.
   - **Skip dropped tables**: `external_influences` (44),
     `project_external_influences` (146), `risk_media_mentions` (15),
     `tenant_own_domains` (18) — these features no longer exist.
   - **Column drift**: 16 tables had +1..+7 trailing columns in the old
     fork. Truncates extras and emits explicit
     `INSERT INTO X ("c1",..,"cN") VALUES (v1,..,vN) ON CONFLICT DO NOTHING`
     so positions bind to the current schema's first N columns. Drizzle
     migrations append, so tail-truncation is safe here.
   - Wraps the file in `BEGIN; SET LOCAL session_replication_role = replica; ...; COMMIT;`
     so FK ordering is bypassed and the load is one atomic unit.
3. **Apply** —
   `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q < .local/tokio_load.sql`
   (`ON_ERROR_STOP=1` aborts the wrapping `BEGIN ... COMMIT` on any
   per-statement error, so a partial load is never committed.)
4. **Verify** — `bash scripts/data-imports/tokio-marine/verify.sh`
   asserts: (a) all 7 tenants present in `white_label_configs`,
   (b) every Tokio-receiving table contains exactly one distinct
   `config_id` for Tokio's slice (the Tokio UUID), and (c) the load
   file itself only inserts Tokio's UUID across all 46 touched tables.

### Schema-drift assumption (and failure mode)

The transform handles column-count mismatches by **truncating trailing
values** when the dump is wider than the current schema. This is safe
**only when migrations are append-only** (Drizzle's default behavior:
new columns are added at the end). If the current schema has dropped
or reordered a column from the **middle** of the table, the positional
mapping breaks silently — values would land in the wrong columns.

If you re-run this against a future schema, sanity-check by spot-reading
a few imported rows in the largest drift tables (`projects`, `features`,
`enterprise_risks` — the latter had +7 trailing columns). If column
contents look mis-aligned, switch to a name-based intersection by
restoring the dump into a scratch DB first and copying via
`INSERT INTO target (cols) SELECT cols FROM scratch.source` with the
column-name intersection computed from `information_schema`.

## Note on count drift (README vs `verification.txt`)

The per-table counts in the table above are the **rows emitted by the
import** (taken from `transform.py`'s stderr summary at load time).
`verification.txt` is captured later and reflects **live counts**, which
will be slightly higher for tables the running app keeps writing to —
notably `agent_activity_log` (4216 → 4233), `interventions` (1264 →
1270), `agent_memory` (86 → 91), `agent_patterns` (11 → 12),
`executive_insights` (7 → 8). The dev server's reactive monitor and
agent-simulation cron tick every minute and append to those tables for
whichever tenant is active — that's the only source of the deltas, and
they all carry the Tokio `config_id` (the active tenant when verify ran),
which `verification.txt` confirms (each row in the audit shows
`distinct_cfg=1` and the same Tokio UUID).

## Re-running

The intermediate files are kept in `.local/` (gitignored) since they're
data and the source dump is in `attached_assets/`. To re-run:

```bash
# 1. Re-extract Tokio rows from the source dump (awk extractor)
awk -f scripts/data-imports/tokio-marine/extract.awk \
  attached_assets/tokio_1778576794503.sql > .local/tokio_only.sql

# 2. Build the current-schema-aware load file
python3 scripts/data-imports/tokio-marine/transform.py \
  .local/tokio_only.sql .local/tokio_load.sql

# 3. Apply (ON_ERROR_STOP=1 so any failure aborts the BEGIN..COMMIT)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q < .local/tokio_load.sql

# 4. Verify - asserts no cross-tenant leak into any of the 47 receiving tables
bash scripts/data-imports/tokio-marine/verify.sh
```

The load is idempotent — every INSERT carries `ON CONFLICT DO NOTHING`,
so re-running against an already-populated DB is a no-op for matching ids.

## Post-load fix

The dump's `applied_at` for Tokio was today's date (newest of all 7
tenants), so the landing page started using Tokio's logo as default
branding. Backdated to `2026-04-15` so WTW (the previous most-recent)
remains the default landing tenant. Tokio is still selectable on
`/select` — only the default-pick logic was nudged.
