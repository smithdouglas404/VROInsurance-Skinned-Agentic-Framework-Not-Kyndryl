#!/bin/bash
if ! redis-cli ping > /dev/null 2>&1; then
  echo "[Production] Starting Redis..."
  redis-server --daemonize yes --port 6379 --save "" --appendonly no 2>/dev/null
  sleep 1
fi
exec node ./dist/index.cjs
