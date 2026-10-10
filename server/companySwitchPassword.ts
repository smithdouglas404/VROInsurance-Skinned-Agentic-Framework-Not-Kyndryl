import { createHash, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler } from "express";

const MAX_PASSWORD_LENGTH = 512;
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
const SWITCH_ACCESS_TTL_MS = 15 * 60 * 1000;

type FailureBucket = { count: number; resetAt: number };
type CompanySwitchSession = {
  companySwitchAuthorizedUntil?: unknown;
  save?: (callback: (error?: Error | null) => void) => void;
};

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

function getSwitchSession(req: Request): CompanySwitchSession | undefined {
  return (req as Request & { session?: CompanySwitchSession }).session;
}

export function hasCompanySwitchSessionAccess(req: Request, now = Date.now()): boolean {
  const expiresAt = getSwitchSession(req)?.companySwitchAuthorizedUntil;
  return typeof expiresAt === "number" && expiresAt > now;
}

export async function grantCompanySwitchSessionAccess(req: Request): Promise<void> {
  const session = getSwitchSession(req);
  if (!session?.save) throw new Error("A browser session is required to open the company manager.");
  session.companySwitchAuthorizedUntil = Date.now() + SWITCH_ACCESS_TTL_MS;
  await new Promise<void>((resolve, reject) => {
    session.save!(error => error ? reject(error) : resolve());
  });
}

export const companySwitchPasswordGuard = createCompanySwitchPasswordGuard();
export const companySwitchSessionGuard: RequestHandler = (req, res, next) => {
  if (hasCompanySwitchSessionAccess(req)) {
    next();
    return;
  }
  res.status(401).json({ error: "Enter the company-switch password to continue." });
};

export const companySwitchSessionOrPasswordGuard: RequestHandler = (req, res, next) => {
  if (hasCompanySwitchSessionAccess(req)) {
    next();
    return;
  }
  companySwitchPasswordGuard(req, res, next);
};
