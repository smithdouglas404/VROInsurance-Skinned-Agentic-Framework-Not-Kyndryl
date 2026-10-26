#!/usr/bin/env bash
# Regenerates the approved Unified Workbench design (readable 10/13 type + bottom accordion menu)
# from the pre-readable V2 sources at a given git revision, then mirrors it into the app.
# Usage: scripts/v2-build-workbench.sh <git-rev-of-original-v2>
# The last revision holding the original small-type V2 sources is d96a5bc27e964b9850792cdda5537d6cc7f4fb7d.
set -euo pipefail
REV="$1"
M=artifacts/mockup-sandbox/src/components/mockups/allianz-value-v2
A=client/src/components/value/v2
T=$(mktemp -d)
mkdir -p "$T/mock" "$T/app"
git show "$REV:$M/UniversalValueWorkspaceV2.css" > "$T/orig.css"
git show "$REV:$M/UniversalValueWorkspaceV2.tsx" > "$T/mock/UniversalValueWorkspaceV2.tsx"
git show "$REV:$A/UniversalValueWorkspaceV2.tsx" > "$T/app/UniversalValueWorkspaceV2.tsx"
node scripts/v2-type-scale.mjs "$T/orig.css" "$T/mock/UniversalValueWorkspaceV2.css" 10 13
cp "$T/mock/UniversalValueWorkspaceV2.css" "$T/app/"
node scripts/v2-layout-variants.mjs "$T/mock" "$T/mockB" "$T/mockC"
node scripts/v2-layout-variants.mjs "$T/app" "$T/appB" "$T/appC"
cp "$T/mockB/UniversalValueWorkspaceV2.tsx" "$T/mockB/UniversalValueWorkspaceV2.css" "$M/"
cp "$T/appB/UniversalValueWorkspaceV2.tsx" "$A/"
cp "$M/UniversalValueWorkspaceV2.css" "$A/UniversalValueWorkspaceV2.css"
cmp "$M/UniversalValueWorkspaceV2.css" "$A/UniversalValueWorkspaceV2.css"
echo "approved design regenerated and mirrored into the app"
