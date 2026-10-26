#!/usr/bin/env bash
# Pixel comparison of the approved V2 design (mockup sandbox) against the live app route.
# Usage: scripts/v2-parity-diff.sh [app-path] [width] [height]
set -euo pipefail
APP_PATH="${1:-/value-office}"
W="${2:-1440}"
H="${3:-1000}"
OUT="generated-artifacts/parity"
mkdir -p "$OUT"
REF_URL="http://127.0.0.1:23636/__mockup/preview/allianz-value-v2/UniversalValueWorkspaceV2"
APP_URL="http://127.0.0.1:5000${APP_PATH}"
shot() {
  chromium --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
    --force-device-scale-factor=1 --window-size="${W},${H}" \
    --virtual-time-budget=15000 --screenshot="$2" "$1" >/dev/null 2>&1
}
shot "$REF_URL" "$OUT/ref-${W}.png"
shot "$APP_URL" "$OUT/app-${W}.png"
DIFF=$(magick compare -metric AE -fuzz 6% "$OUT/ref-${W}.png" "$OUT/app-${W}.png" "$OUT/diff-${W}.png" 2>&1 || true)
TOTAL=$((W * H))
echo "differing pixels: ${DIFF} of ${TOTAL}"
