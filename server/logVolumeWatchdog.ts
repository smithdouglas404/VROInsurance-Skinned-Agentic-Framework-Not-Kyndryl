// Log-volume watchdog.
//
// WHY: two publish failures were caused by workflow logs under
// `.local/state/workflow-logs` growing to ~15 GB — the deployment image
// push fails near the 8 GiB cap. Root causes were (1) the demo simulator
// logging several lines per 12s tick and (2) the express request logger
// dumping full JSON response bodies. Both are fixed (and guarded by
// tests/logVolumeGuard.test.ts), but any FUTURE logging regression would
// silently regrow the logs. This watchdog measures the log directory at
// boot and then hourly, and warns loudly when it exceeds a threshold.
//
// It only WARNS (console.error) — it never deletes files or exits, so it
// is safe in every environment. Cost: one directory walk per hour.

import { promises as fs } from "node:fs";
import path from "node:path";

const LOG_DIR = ".local/state/workflow-logs";
const WARN_BYTES = 1 * 1024 * 1024 * 1024; // 1 GiB — well below the ~8 GiB publish cap
const CHECK_INTERVAL_MS = 60 * 60 * 1000; // hourly

async function dirSizeBytes(dir: string): Promise<number> {
  let total = 0;
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return 0; // dir missing (e.g. production) — nothing to measure
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    try {
      if (entry.isDirectory()) {
        total += await dirSizeBytes(full);
      } else if (entry.isFile()) {
        total += (await fs.stat(full)).size;
      }
    } catch {
      // file vanished mid-walk — ignore
    }
  }
  return total;
}

export async function checkLogVolume(): Promise<{ bytes: number; warned: boolean }> {
  const bytes = await dirSizeBytes(LOG_DIR);
  const gib = (bytes / 1024 ** 3).toFixed(2);
  if (bytes > WARN_BYTES) {
    console.error(
      `[LogVolumeWatchdog] ⚠️  ${LOG_DIR} is ${gib} GiB (threshold ${(WARN_BYTES / 1024 ** 3).toFixed(1)} GiB). ` +
        `Runaway logs have broken publishing before (deployment image cap ~8 GiB). ` +
        `Find the chatty logger (check request-body truncation in server/index.ts and per-tick logs in background loops) and clear old logs.`,
    );
    return { bytes, warned: true };
  }
  return { bytes, warned: false };
}

let watchdogTimer: NodeJS.Timeout | null = null;

export function startLogVolumeWatchdog(): void {
  if (watchdogTimer) return;
  checkLogVolume().catch(() => {});
  watchdogTimer = setInterval(() => {
    checkLogVolume().catch(() => {});
  }, CHECK_INTERVAL_MS);
  // Never keep the process alive just for the watchdog.
  watchdogTimer.unref?.();
}

export function stopLogVolumeWatchdog(): void {
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}
