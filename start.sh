#!/bin/bash
# Start Redis if not already running
if ! redis-cli ping > /dev/null 2>&1; then
  echo "[Startup] Starting Redis..."
  redis-server --daemonize yes --port 6379 --save "" --appendonly no 2>/dev/null
  sleep 1
  if redis-cli ping > /dev/null 2>&1; then
    echo "[Startup] Redis is running"
  else
    echo "[Startup] WARNING: Redis failed to start — queue will not work"
  fi
else
  echo "[Startup] Redis already running"
fi

# Start the application
NODE_ENV=development exec tsx server/index.ts
