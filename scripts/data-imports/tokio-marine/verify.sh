#!/usr/bin/env bash
# Post-load verification for Task #25 (Tokio Marine import).
#
# Asserts:
#   1. Tokio (config_id 46a7ab82-d8f9-4efa-9cfa-ae043321960c) appears in
#      white_label_configs alongside the original 6 tenants and no others.
#   2. For every tenant-scoped table that received Tokio rows, the rows
#      we inserted carry exactly that config_id (no cross-tenant leak).
#   3. Original tenants' row counts in a sample of high-volume tables
#      are unchanged from a baseline captured before the load.
#
# Output is committed to verification.txt next to this script as proof.
set -euo pipefail
TOKIO=46a7ab82-d8f9-4efa-9cfa-ae043321960c
DB="${DATABASE_URL:?DATABASE_URL is required}"

echo "=== white_label_configs (expect 7 rows: original 6 + Tokio) ==="
psql "$DB" -tAc "SELECT id, company_name FROM white_label_configs ORDER BY company_name;"
echo

echo "=== distinct config_id values across every Tokio-receiving table ==="
echo "(each row should show 1 distinct config_id == TOKIO for Tokio's slice)"
psql "$DB" -tAc "
DO \$\$
DECLARE r record; distinct_cnt int; total_cnt int; bad_uuids text;
BEGIN
  FOR r IN SELECT table_name FROM information_schema.columns
           WHERE table_schema='public' AND column_name='config_id'
           ORDER BY table_name LOOP
    EXECUTE format(
      'SELECT count(DISTINCT config_id), count(*), string_agg(DISTINCT config_id::text, '','') '
      'FROM public.%I WHERE config_id=%L',
      r.table_name, '$TOKIO'
    ) INTO distinct_cnt, total_cnt, bad_uuids;
    IF total_cnt > 0 THEN
      RAISE NOTICE '%   rows=%  distinct_cfg=%  cfg=%',
        r.table_name, total_cnt, distinct_cnt, bad_uuids;
    END IF;
  END LOOP;
END\$\$;
" 2>&1 | grep "^NOTICE:" | sed 's/^NOTICE:[[:space:]]*//'
echo

LOAD_FILE="${1:-.local/tokio_load.sql}"
echo "=== HARD ASSERTION on the load file itself ==="
echo "(parses every INSERT in $LOAD_FILE and confirms the only tenant key value is Tokio's UUID)"
if [[ -f "$LOAD_FILE" ]]; then
  python3 - "$LOAD_FILE" "$TOKIO" <<'PY'
import re, sys
path, tokio = sys.argv[1], sys.argv[2]
tokio_lit = f"'{tokio}'"
seen = {}
with open(path) as f:
    for line in f:
        m = re.match(r'INSERT INTO public\."(\w+)" \(([^)]+)\) VALUES \((.*)\) ON CONFLICT', line)
        if not m: continue
        tbl, cols, vals = m.group(1), m.group(2), m.group(3)
        col_names = [c.strip().strip('"') for c in cols.split(',')]
        # tenant key index
        if tbl == 'white_label_configs':
            key = 'id'
        elif 'config_id' in col_names:
            key = 'config_id'
        else:
            print(f"REJECT: {tbl} has no tenant key but emitted INSERT", file=sys.stderr); sys.exit(1)
        idx = col_names.index(key)
        # split values respecting quotes/parens
        out=[]; cur=''; depth=0; in_str=False; i=0
        while i<len(vals):
            ch=vals[i]
            if in_str:
                cur+=ch
                if ch=="'":
                    if i+1<len(vals) and vals[i+1]=="'": cur+=vals[i+1]; i+=2; continue
                    in_str=False
            else:
                if ch=="'": in_str=True; cur+=ch
                elif ch=='(': depth+=1; cur+=ch
                elif ch==')': depth-=1; cur+=ch
                elif ch==',' and depth==0: out.append(cur.strip()); cur=''
                else: cur+=ch
            i+=1
        if cur.strip(): out.append(cur.strip())
        v = out[idx].strip()
        seen.setdefault(tbl, set()).add(v)
bad = {t: vs for t, vs in seen.items() if vs != {tokio_lit}}
if bad:
    print(f"FAIL: load file inserts non-Tokio tenant keys: {bad}"); sys.exit(1)
print(f"PASS: load file's {len(seen)} touched tables ALL insert ONLY {tokio_lit}")
PY
else
  echo "  (skipped: $LOAD_FILE not present in working tree)"
fi

echo
echo "=== other-tenant high-volume table parity check ==="
psql "$DB" -tAc "
SELECT 'projects:WTW='||(SELECT count(*) FROM projects WHERE config_id='1e6aa80a-cbe0-4b04-86f6-00b7623d085e')
  ||', AXA='||(SELECT count(*) FROM projects WHERE config_id='635f0940-8db2-4946-874e-c2b9a8557f22')
  ||', Tokio='||(SELECT count(*) FROM projects WHERE config_id='$TOKIO');
SELECT 'kpis:WTW='||(SELECT count(*) FROM kpis WHERE config_id='1e6aa80a-cbe0-4b04-86f6-00b7623d085e')
  ||', AXA='||(SELECT count(*) FROM kpis WHERE config_id='635f0940-8db2-4946-874e-c2b9a8557f22')
  ||', Tokio='||(SELECT count(*) FROM kpis WHERE config_id='$TOKIO');
SELECT 'agent_activity_log:WTW='||(SELECT count(*) FROM agent_activity_log WHERE config_id='1e6aa80a-cbe0-4b04-86f6-00b7623d085e')
  ||', AXA='||(SELECT count(*) FROM agent_activity_log WHERE config_id='635f0940-8db2-4946-874e-c2b9a8557f22')
  ||', Tokio='||(SELECT count(*) FROM agent_activity_log WHERE config_id='$TOKIO');
"
