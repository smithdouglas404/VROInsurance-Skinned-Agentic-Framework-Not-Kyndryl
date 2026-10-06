import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

const MAX_PASSWORD_LENGTH = 512;
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

type FailureBucket = { count: number; resetAt: number };

export function companySwitchPasswordMatches(candidate: unknown, expected: string | undefined): boolean {
  if (typeof candidate !== "string" || !expected || candidate.length > MAX_PASSWORD_LENGTH) return false;
  const candidateDigest = createHash("sha256").update(candidate, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(candidateDigest, expectedDigest);
}

export function createCompanySwitchPasswordGuard(
  getPassword: () => string | undefined = () => process.env.COMPANY_SWITCH_PASSWORD,
): RequestHandler {
  const failuresByIp = new Map<string, FailureBucket>();
  let requestsSinceCleanup = 0;
  return (req, res, next) => {
  const expected = getPassword();
  if (!expected) {
    res.status(503).json({ error: "Company switching is not configured." });
    return;
  }

  const now = Date.now();
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  let bucket = failuresByIp.get(ip);
  if (bucket && bucket.resetAt <= now) {
    failuresByIp.delete(ip);
    bucket = undefined;
  }

  if (bucket && bucket.count >= MAX_FAILURES) {
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfterSeconds));
    res.status(429).json({ error: "Too many incorrect passwords. Try again later.", retryAfterSeconds });
    return;
  }

  if (!companySwitchPasswordMatches(req.body?.password, expected)) {
    const nextBucket = bucket ?? { count: 0, resetAt: now + FAILURE_WINDOW_MS };
    nextBucket.count += 1;
    failuresByIp.set(ip, nextBucket);
    requestsSinceCleanup += 1;
    if (requestsSinceCleanup % 256 === 0 || failuresByIp.size > 20_000) {
      for (const [address, entry] of failuresByIp) {
        if (entry.resetAt <= now) failuresByIp.delete(address);
        if (failuresByIp.size <= 15_000) break;
      }
    }
    res.status(401).json({ error: "Incorrect password." });
    return;
  }

  failuresByIp.delete(ip);
  next();
  };
}

export const companySwitchPasswordGuard = createCompanySwitchPasswordGuard();
