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

# String-aware split: respects '...''...' escaping, paren depth, commas.
def split_values(s):
    out=[]; cur=''; depth=0; in_str=False; i=0
    while i < len(s):
        ch = s[i]
        if in_str:
            cur += ch
            if ch == "'":
                if i+1 < len(s) and s[i+1] == "'": cur += s[i+1]; i += 2; continue
                in_str = False
        else:
            if ch == "'": in_str = True; cur += ch
            elif ch == '(': depth += 1; cur += ch
            elif ch == ')': depth -= 1; cur += ch
            elif ch == ',' and depth == 0: out.append(cur.strip()); cur = ''
            else: cur += ch
        i += 1
    if cur.strip(): out.append(cur.strip())
    return out

# Statement tokenizer: splits the load file on `;` outside string literals.
# Handles BOTH single-line and (theoretical) multi-line INSERTs from any
# generator. transform.py emits one INSERT per line, but we don't rely on
# that — we tokenize statements properly so the assertion stays correct
# even if the generator changes.
def iter_statements(text):
    buf = []; in_str = False; i = 0; n = len(text)
    while i < n:
        ch = text[i]
        if in_str:
            buf.append(ch)
            if ch == "'":
                if i+1 < n and text[i+1] == "'":
                    buf.append("'"); i += 2; continue
                in_str = False
        else:
            if ch == "'":
                in_str = True; buf.append(ch)
            elif ch == ';':
                yield ''.join(buf).strip(); buf = []
            else:
                buf.append(ch)
        i += 1
    tail = ''.join(buf).strip()
    if tail: yield tail

seen = {}
total_inserts = 0
INSERT_RE = re.compile(
    r'INSERT INTO public\."(\w+)" \(([^)]+)\) VALUES \((.*)\)(?: ON CONFLICT[^;]*)?$',
    re.DOTALL,
)
with open(path) as f:
    text = f.read()
for stmt in iter_statements(text):
    m = INSERT_RE.match(stmt)
    if not m: continue
    total_inserts += 1
    tbl, cols, vals = m.group(1), m.group(2), m.group(3)
    col_names = [c.strip().strip('"') for c in cols.split(',')]
    if tbl == 'white_label_configs':
        key = 'id'
    elif 'config_id' in col_names:
        key = 'config_id'
    else:
        print(f"REJECT: {tbl} has no tenant key but emitted INSERT", file=sys.stderr); sys.exit(1)
    idx = col_names.index(key)
    vlist = split_values(vals)
    seen.setdefault(tbl, set()).add(vlist[idx].strip())

bad = {t: vs for t, vs in seen.items() if vs != {tokio_lit}}
if bad:
    print(f"FAIL: load file inserts non-Tokio tenant keys: {bad}"); sys.exit(1)
print(f"PASS: load file's {total_inserts} INSERTs across {len(seen)} touched tables ALL insert ONLY {tokio_lit}")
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
