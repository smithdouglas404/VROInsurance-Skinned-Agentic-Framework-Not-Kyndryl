import type { Request, RequestHandler } from "express";

type Window = { count: number; resetAt: number };

type IpRateLimitOptions = {
  limit: number;
  windowMs: number;
  message: string;
  now?: () => number;
};

function createIpRateLimiter({ limit, windowMs, message, now = Date.now }: IpRateLimitOptions): RequestHandler {
  const windows = new Map<string, Window>();
  let requests = 0;

  return (req, res, next) => {
    if (req.method === "OPTIONS") {
      next();
      return;
    }

    const currentTime = now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    let bucket = windows.get(key);
    if (!bucket || bucket.resetAt <= currentTime) {
      bucket = { count: 0, resetAt: currentTime + windowMs };
      windows.set(key, bucket);
    }

    if (bucket.count >= limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - currentTime) / 1000));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      res.status(429).json({ error: message, retryAfterSeconds });
      return;
    }

    bucket.count++;
    requests++;
    // Bound memory if many distinct source IPs hit the public endpoint.
    if (requests % 256 === 0 || windows.size > 20_000) {
      for (const [address, entry] of windows) {
        if (entry.resetAt <= currentTime) windows.delete(address);
        if (windows.size <= 15_000) break;
      }
    }
    next();
  };
}

function isBillableAiRequest(req: Request): boolean {
  if (req.method !== "POST") return false;
  const path = (req.originalUrl || req.path).split("?")[0].replace(/\/+$/, "").toLowerCase();
  // A document retry resumes an authenticated, immutable job snapshot; it is
  // not a new public research request and should not consume another AI-start slot.
  return /^\/api\/white-label\/(?:search-company|research|research-jobs|rerun-research|upload-documents)$/.test(path) ||
    /^\/api\/white-label\/extract-grounded\/[^/]+$/.test(path);
}

export function createPublicClientManagementRateLimiter(options: {
  now?: () => number;
  generalLimit?: number;
  generalWindowMs?: number;
  mutationLimit?: number;
  mutationWindowMs?: number;
  aiLimit?: number;
  aiWindowMs?: number;
} = {}): RequestHandler {
  const generalLimit = createIpRateLimiter({
    limit: options.generalLimit ?? 300,
    windowMs: options.generalWindowMs ?? 60_000,
    message: "Too many white-label requests. Try again shortly.",
    now: options.now,
  });
  const mutationLimit = createIpRateLimiter({
    limit: options.mutationLimit ?? 30,
    windowMs: options.mutationWindowMs ?? 60_000,
    message: "Too many dashboard changes from this network. Try again shortly.",
    now: options.now,
  });
  const aiLimit = createIpRateLimiter({
    limit: options.aiLimit ?? 5,
    windowMs: options.aiWindowMs ?? 60 * 60_000,
    message: "AI research limit reached for this network. Try again later.",
    now: options.now,
  });

  return (req, res, next) => {
    generalLimit(req, res, error => {
      if (error) return next(error);
      const isMutation = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
      const continueWithAiLimit = (mutationError?: unknown) => {
        if (mutationError) return next(mutationError);
        if (!isBillableAiRequest(req)) return next();
        aiLimit(req, res, next);
      };
      if (isMutation) mutationLimit(req, res, continueWithAiLimit);
      else continueWithAiLimit();
    });
  };
}

export const publicClientManagementRateLimit = createPublicClientManagementRateLimiter();