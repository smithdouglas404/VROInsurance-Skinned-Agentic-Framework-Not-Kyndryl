# Extract INSERT statements that reference the Tokio Marine tenant UUID.
# Handles multi-line INSERTs whose text columns contain embedded newlines
# by accumulating until we see a line ending in `);` outside any string.
#
# Usage:
#   awk -f extract.awk attached_assets/tokio_1778576794503.sql > tokio_only.sql

BEGIN {
  if (TENANT == "") TENANT = "46a7ab82-d8f9-4efa-9cfa-ae043321960c"
  TOKIO = TENANT
  acc = ""
  in_ins = 0
}

/^INSERT INTO public\./ {
  # flush any prior accumulated statement
  if (in_ins && acc != "" && index(acc, TOKIO) > 0) print acc
  acc = $0 "\n"
  in_ins = 1
  if (acc ~ /\);[[:space:]]*$/) {
    if (index(acc, TOKIO) > 0) printf "%s", acc
    acc = ""; in_ins = 0
  }
  next
}

in_ins {
  acc = acc $0 "\n"
  if ($0 ~ /\);[[:space:]]*$/) {
    if (index(acc, TOKIO) > 0) printf "%s", acc
    acc = ""; in_ins = 0
  }
}

END {
  if (in_ins && acc != "" && index(acc, TOKIO) > 0) printf "%s", acc
}
