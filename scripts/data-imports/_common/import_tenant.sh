#!/usr/bin/env bash
# Import a single tenant from the old-fork pg_dump into the current heliumdb,
# strictly tenant-isolated. Pass the source dump file and target tenant UUID.
# Optionally pass --wipe to delete all existing rows for that config_id first
# (use to "replace" an existing tenant).
#
# Usage:
#   import_tenant.sh <dump.sql> <tenant_uuid> <work_dir> [--wipe]
#
# Strict isolation:
#   - extract.awk filters INSERT statements to those that reference the
#     tenant UUID literal.
#   - transform.py double-checks the tenant key column (config_id, or id for
#     white_label_configs) equals the tenant UUID and rejects rows that just
#     happen to mention the UUID inside text.
#   - --wipe deletes only rows whose config_id equals the target tenant UUID,
#     plus rows in no-config child tables (e.g. `messages`) whose FK points
#     into a tenant-scoped parent for that tenant. Auto-discovered from
#     information_schema. Never touches other tenants.
#   - --wipe + load run in a single psql transaction, so a failed load rolls
#     the wipe back and never leaves the tenant in a half-cleared state.
set -euo pipefail

DUMP="${1:?dump path required}"
TENANT="${2:?tenant uuid required}"
WORK="${3:?work dir required}"
WIPE=0
if [[ "${4:-}" == "--wipe" ]]; then WIPE=1; fi

[[ -f "$DUMP" ]] || { echo "dump not found: $DUMP"; exit 2; }
mkdir -p "$WORK"

HERE="$(cd "$(dirname "$0")" && pwd)"
SCRIPTS="$HERE/../tokio-marine"  # reuse extract.awk + transform.py
DB="${DATABASE_URL:?DATABASE_URL must be set}"

ONLY="$WORK/tenant_only.sql"
LOAD="$WORK/load.sql"
COMBINED="$WORK/combined.sql"

echo "[1/4] extract INSERTs referencing $TENANT"
awk -v TENANT="$TENANT" -f "$SCRIPTS/extract.awk" "$DUMP" > "$ONLY"
wc -l "$ONLY"

echo "[2/4] transform to current schema"
TENANT_ID="$TENANT" python3 "$SCRIPTS/transform.py" "$ONLY" "$LOAD"

if [[ "$WIPE" == "1" ]]; then
  echo "[3/4] build wipe SQL for $TENANT (config_id tables + no-config children)"
  WIPE_SQL="$WORK/wipe.sql"
  : > "$WIPE_SQL"

  # Phase 2: no-config child tables (FK to a tenant-scoped parent).
  # Delete BEFORE the parent rows so referential integrity is preserved
  # even without session_replication_role=replica.
  psql "$DB" -tAc "
    SELECT 'DELETE FROM public.\"' || tc.table_name || '\" WHERE '
        || kcu.column_name
        || ' IN (SELECT id FROM public.\"' || ccu.table_name
        || '\" WHERE config_id = ''$TENANT'');'
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema    = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name
     AND ccu.table_schema    = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
      AND tc.table_name NOT IN (
        SELECT table_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'config_id'
      )
      AND ccu.table_name IN (
        SELECT table_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'config_id'
      )
    ORDER BY tc.table_name;
  " >> "$WIPE_SQL"

  # Phase 1: every public table with a config_id column.
  psql "$DB" -tAc "
    SELECT 'DELETE FROM public.\"' || table_name || '\" WHERE config_id = ''$TENANT'';'
    FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'config_id'
    ORDER BY table_name;
  " >> "$WIPE_SQL"

  # white_label_configs uses 'id' as the tenant key.
  echo "DELETE FROM public.\"white_label_configs\" WHERE id = '$TENANT';" >> "$WIPE_SQL"

  WIPE_COUNT=$(grep -c '^DELETE' "$WIPE_SQL" || true)
  echo "wipe will hit $WIPE_COUNT statements"
else
  echo "[3/4] skip wipe"
  WIPE_SQL=""
fi

echo "[4/4] atomic wipe+load into heliumdb"
{
  echo "BEGIN;"
  echo "SET LOCAL session_replication_role = replica;"
  if [[ -n "$WIPE_SQL" ]]; then
    cat "$WIPE_SQL"
  fi
  # transform.py output already wraps its own BEGIN/COMMIT — strip those
  # so we have one outer transaction.
  grep -v -E '^(BEGIN|COMMIT|SET LOCAL session_replication_role)' "$LOAD"
  echo "COMMIT;"
} > "$COMBINED"

psql "$DB" -v ON_ERROR_STOP=1 -q -f "$COMBINED"

echo "--- summary for $TENANT ---"
psql "$DB" -tAc "
  SELECT 'projects        ' || COUNT(*) FROM public.projects WHERE config_id='$TENANT' UNION ALL
  SELECT 'features        ' || COUNT(*) FROM public.features WHERE config_id='$TENANT' UNION ALL
  SELECT 'risks           ' || COUNT(*) FROM public.risks WHERE config_id='$TENANT' UNION ALL
  SELECT 'dependencies    ' || COUNT(*) FROM public.dependencies WHERE config_id='$TENANT' UNION ALL
  SELECT 'kpis            ' || COUNT(*) FROM public.kpis WHERE config_id='$TENANT' UNION ALL
  SELECT 'business_cases  ' || COUNT(*) FROM public.business_cases WHERE config_id='$TENANT' UNION ALL
  SELECT 'conversations   ' || COUNT(*) FROM public.conversations WHERE config_id='$TENANT' UNION ALL
  SELECT 'white_label     ' || COUNT(*) FROM public.white_label_configs WHERE id='$TENANT';
"
