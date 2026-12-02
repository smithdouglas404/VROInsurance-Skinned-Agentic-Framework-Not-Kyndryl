/** Shared recovery policy for every category within one report extraction job. */
export function isGroundingRateLimit(error: any): boolean {
  const status = error?.statusCode ?? error?.status ?? error?.response?.status;
  return status === 429 || /429|too many requests|rate.?limit/i.test(error?.message || "");
}

export function shouldSplitGroundingWindow(error: any): boolean {
  return error?.name === "ZodError"
    || /no object generated|response did not match schema|schema.{0,30}(too complex|match|validat)|operation was aborted|aborterror|timed? ?out|timeout/i.test(error?.message || "")
    || error?.name === "AbortError";
}

export function groundingRetryDelayMs(error: any, attempt = 1, now = Date.now()): number {
  const retryAfter = error?.responseHeaders?.get?.("retry-after")
    ?? error?.responseHeaders?.["retry-after"]
    ?? error?.response?.headers?.get?.("retry-after");
  const seconds = retryAfter == null || retryAfter === "" ? NaN : Number(retryAfter);
  const retryAt = Date.parse(String(retryAfter || ""));
  const requestedDelay = Number.isFinite(seconds)
    ? seconds * 1000
    : Number.isFinite(retryAt) ? retryAt - now : 0;
  return Math.min(300000, Math.max(15000 * attempt, requestedDelay));
}

export function createGroundingProviderQueue(options: {
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  maxConcurrentRequests?: number;
} = {}) {
  const now = options.now || Date.now;
  const sleep = options.sleep || (milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)));
  const maxConcurrentRequests = Number.isInteger(options.maxConcurrentRequests)
    ? Math.max(1, options.maxConcurrentRequests!)
    : 1;
  let activeRequests = 0;
  const waitingRequests: Array<() => void> = [];
  let cooldownUntil = 0;
  let consecutiveRateLimits = 0;
  async function acquire(): Promise<void> {
    if (activeRequests < maxConcurrentRequests && waitingRequests.length === 0) {
      activeRequests++;
      return;
    }
    await new Promise<void>(resolve => waitingRequests.push(resolve));
  }
  function release(): void {
    const next = waitingRequests.shift();
    if (next) next();
    else activeRequests--;
  }
  return async function serialized<T>(call: () => Promise<T>): Promise<T> {
    while (true) {
      const delay = cooldownUntil - now();
      if (delay > 0) await sleep(delay);
      await acquire();
      // An in-flight call may have triggered a shared cooldown while this
      // request waited for a concurrency slot.
      const remainingCooldown = cooldownUntil - now();
      if (remainingCooldown > 0) {
        release();
        await sleep(remainingCooldown);
        continue;
      }
      break;
    }
    try {
      const result = await call();
      consecutiveRateLimits = 0;
      return result;
    } catch (error) {
      if (isGroundingRateLimit(error)) {
        consecutiveRateLimits++;
        cooldownUntil = now() + groundingRetryDelayMs(error, Math.min(4, consecutiveRateLimits), now());
      }
      throw error;
    } finally {
      release();
    }
  };
}
/**
 * Permanent provider failures (unknown model, bad credentials, forbidden) will
 * fail identically on every retry or smaller window. Stop immediately so the
 * job fails fast with saved checkpoints instead of paying for repeated calls.
 */
export function isPermanentProviderError(error: any): boolean {
  const status = error?.statusCode ?? error?.status ?? error?.response?.status;
  if (status === 401 || status === 403 || status === 404) return true;
  return /not_found_error|model[^.]{0,60}(not (found|available|supported)|does not exist|unavailable)|invalid (x-)?api.?key|authentication_error|permission_error/i
    .test(error?.message || "");
}

/** User-facing summary of a permanent provider failure (no secrets/content). */
export function describePermanentProviderError(error: any): string {
  const status = error?.statusCode ?? error?.status ?? error?.response?.status;
  if (status === 401 || /invalid (x-)?api.?key|authentication_error/i.test(error?.message || "")) {
    return "The AI provider rejected the onboarding credentials. Saved documents and completed report sections were kept; fix the provider connection, then retry.";
  }
  if (status === 403 || /permission_error/i.test(error?.message || "")) {
    return "The AI provider refused access for report analysis. Saved documents and completed report sections were kept; check provider access, then retry.";
  }
  return "The selected AI model is not available from the configured provider. Saved documents and completed report sections were kept; update the onboarding model, then retry.";
}

/**
 * Only a truncated response or a timeout means the window was too large.
 * A complete response that merely deviates from the schema is a formatting
 * problem: recover it locally instead of paying for smaller windows.
 */
export function isOversizedWindowFailure(error: any): boolean {
  if (error?.finishReason === "length") return true;
  return error?.name === "AbortError"
    || /operation was aborted|aborterror|timed? ?out|timeout|schema.{0,30}too complex/i.test(error?.message || "");
}
