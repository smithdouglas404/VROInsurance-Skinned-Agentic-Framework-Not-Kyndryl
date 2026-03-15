#!/bin/bash
set -e

npx drizzle-kit push --force 2>/dev/null || true

echo "Post-merge setup complete"
