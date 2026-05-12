#!/usr/bin/env python3
"""
Transform a tenant-filtered pg_dump fragment into a current-schema-aware,
idempotent SQL load file.

Reads:  argv[1] - tenant-filtered INSERT statements (output of extract.awk)
Writes: argv[2] - load file:
            BEGIN;
            SET LOCAL session_replication_role = replica;
            INSERT INTO "tbl" ("c1",..,"cN") VALUES (..) ON CONFLICT DO NOTHING;
            ...
            COMMIT;

Behavior:
- Looks up current ordered column list per table from information_schema
  (uses $DATABASE_URL).
- Drops INSERTs for tables that no longer exist in the current schema.
- Drops INSERTs whose tenant key (`config_id`, or `id` for
  `white_label_configs`) does not equal TOKIO_UUID. This catches rows
  that merely referenced Tokio in a text payload but belong to other
  tenants.
- For column drift (old fork wider than current), truncates trailing
  values to the current schema's column count. Drizzle migrations
  append, so tail-truncation is the right call.
- For column drift in the other direction (current wider), pads with
  NULLs.
"""
import os, re, subprocess, sys

TENANT = os.environ.get('TENANT_ID', '46a7ab82-d8f9-4efa-9cfa-ae043321960c')
TOKIO = TENANT  # legacy alias
TOKIO_LIT = f"'{TENANT}'"

def get_schema_cols(db_url: str) -> dict[str, list[str]]:
    out = subprocess.check_output(['psql', db_url, '-tAc',
        "SELECT table_name, column_name "
        "FROM information_schema.columns "
        "WHERE table_schema='public' "
        "ORDER BY table_name, ordinal_position"]).decode()
    cols: dict[str, list[str]] = {}
    for ln in out.strip().split('\n'):
        if '|' not in ln: continue
        t, c = ln.split('|')
        cols.setdefault(t, []).append(c)
    return cols

def split_values(s: str) -> list[str]:
    """Split a top-level VALUES tuple body on commas, respecting SQL strings
    and parens. Handles doubled single-quote escapes ('')."""
    out: list[str] = []
    cur = ''
    depth = 0
    in_str = False
    i = 0
    while i < len(s):
        ch = s[i]
        if in_str:
            cur += ch
            if ch == "'":
                if i + 1 < len(s) and s[i + 1] == "'":
                    cur += s[i + 1]
                    i += 2
                    continue
                in_str = False
        else:
            if ch == "'":
                in_str = True; cur += ch
            elif ch == '(':
                depth += 1; cur += ch
            elif ch == ')':
                depth -= 1; cur += ch
            elif ch == ',' and depth == 0:
                out.append(cur.strip()); cur = ''
            else:
                cur += ch
        i += 1
    if cur.strip():
        out.append(cur.strip())
    return out

def tenant_key_index(table: str, schema_cols: list[str]) -> int | None:
    if table == 'white_label_configs':
        return schema_cols.index('id')
    if 'config_id' in schema_cols:
        return schema_cols.index('config_id')
    return None

def main() -> int:
    if len(sys.argv) != 3:
        print('usage: transform.py <input.sql> <output.sql>', file=sys.stderr)
        return 2
    src, dst = sys.argv[1], sys.argv[2]
    db = os.environ['DATABASE_URL']
    cols = get_schema_cols(db)

    skipped_missing: dict[str, int] = {}
    skipped_wrong_tenant: dict[str, int] = {}
    emitted: dict[str, int] = {}

    with open(src) as fin, open(dst, 'w') as fout:
        fout.write('BEGIN;\nSET LOCAL session_replication_role = replica;\n')
        acc: list[str] = []
        in_ins = False

        def emit() -> None:
            if not acc:
                return
            stmt = ''.join(acc)
            m = re.match(r'INSERT INTO public\.(\w+)\s+VALUES\s*\((.*)\);\s*$',
                         stmt, re.DOTALL)
            if not m:
                return
            tbl, vals_body = m.group(1), m.group(2)
            if tbl not in cols:
                skipped_missing[tbl] = skipped_missing.get(tbl, 0) + 1
                return
            schema = cols[tbl]
            vals = split_values(vals_body)
            ki = tenant_key_index(tbl, schema)
            if ki is None:
                # Refuse to import any table that lacks a tenant key — we
                # cannot prove the row belongs to Tokio without one. This
                # closes the "text-mentions-UUID-but-belongs-elsewhere" hole.
                skipped_wrong_tenant[tbl] = skipped_wrong_tenant.get(tbl, 0) + 1
                return
            if ki >= len(vals) or vals[ki].strip() != TOKIO_LIT:
                skipped_wrong_tenant[tbl] = skipped_wrong_tenant.get(tbl, 0) + 1
                return
            n = len(schema)
            if len(vals) > n:
                vals = vals[:n]
            elif len(vals) < n:
                vals = vals + ['NULL'] * (n - len(vals))
            col_list = ','.join(f'"{c}"' for c in schema)
            fout.write(
                f'INSERT INTO public."{tbl}" ({col_list}) '
                f'VALUES ({",".join(vals)}) ON CONFLICT DO NOTHING;\n')
            emitted[tbl] = emitted.get(tbl, 0) + 1

        for line in fin:
            if line.startswith('INSERT INTO public.'):
                emit()
                acc = [line]
                in_ins = True
                if line.rstrip().endswith(');'):
                    emit(); acc = []; in_ins = False
            elif in_ins:
                acc.append(line)
                if line.rstrip().endswith(');'):
                    emit(); acc = []; in_ins = False
        emit()
        fout.write('COMMIT;\n')

    print(f'emitted: {sum(emitted.values())} rows across {len(emitted)} tables',
          file=sys.stderr)
    if skipped_wrong_tenant:
        print(f'skipped (wrong tenant): {skipped_wrong_tenant}', file=sys.stderr)
    if skipped_missing:
        print(f'skipped (missing tables): {skipped_missing}', file=sys.stderr)
    return 0

if __name__ == '__main__':
    sys.exit(main())
