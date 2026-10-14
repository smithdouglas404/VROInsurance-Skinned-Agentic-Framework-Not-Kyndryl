#!/bin/bash
set -euo pipefail

# Development database only: the platform invokes this hook after task merges.
# Managed production schema changes are applied by Replit Publish, never startup.
# Fail visibly instead of merging code against a silently stale schema.
npm run db:push

echo "Post-merge setup complete"
