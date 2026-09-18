// Unit tests for `server/perplexityClient.ts`. The client now goes through the
// Vercel AI SDK with a pluggable `fetch`, so we can stub the HTTP transport at
// the global `fetch` boundary and lock in the contract between the AI SDK and
// our own wrapper code:
//
//   * citations come from `result.sources` (synthesised by the SDK from the
//     raw `citations` array on the Perplexity body), and we map them to the
//     `sources` field via `wrapResult`;
//   * `related_questions` is read from the raw HTTP body inside
//     `buildCaptureFetch` because the SDK does not expose it;
//   * 401 + `insufficient_quota` becomes `QuotaExhaustedError` AND flips the
//     module-level quota flag;
//   * any other API error returns `null` (no throw, no quota flag);
//   * `AbortError` / `TimeoutError` from the underlying fetch returns `null`.
//
// We exercise the unexported `callPerplexity` indirectly through
// `researchWithPerplexity` (Round 1), since that is the canonical entry point
// for the deep-research pipeline and it round-trips the wrapper logic
// (`wrapResult` label, citation extraction).

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  researchWithPerplexity,
  QuotaExhaustedError,
  isQuotaExhausted,
  resetQuotaFlag,
  askPerplexityDirect,
  PerplexityAuthenticationError,
} from '../server/perplexityClient.ts';

// ---------------------------------------------------------------------------
// Test harness
// ---------------------------------------------------------------------------

const originalFetch = globalThis.fetch;
const originalApiKey = process.env.PERPLEXITY_API_KEY;
const originalConsoleLog = console.log;
const originalConsoleError = console.error;

test('interactive scan exposes authentication failure without retries or quota confusion', async () => {
  let calls = 0;
  setFetch(async () => {
    calls++;
    return jsonResponse({ error: { message: "Invalid API key provided", type: "invalid_api_key", code: 401 } }, { status: 401 });
  });
  await assert.rejects(
    askPerplexityDirect("Test scan", "Return source-backed research", { timeoutMs: 12000, maxRetries: 0, reportAuthErrors: true }),
    PerplexityAuthenticationError,
  );
  assert.equal(calls, 1);
  assert.equal(isQuotaExhausted(), false);
});

type FetchImpl = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function setFetch(impl: FetchImpl): void {
  globalThis.fetch = impl as typeof fetch;
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

function makePerplexityHappyBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'test-completion-id',
    created: 1700000000,
    model: 'sonar-pro',
    choices: [
      {
        message: {
          role: 'assistant',
          content: 'Acme Insurance was founded in 1900 and is headquartered in Springfield.',
        },
        finish_reason: 'stop',
      },
    ],
    citations: [
      'https://example.com/about',
      'https://example.com/leadership',
    ],
    related_questions: [
      'Who is the CEO of Acme Insurance?',
      'What is the revenue of Acme Insurance?',
    ],
    usage: null,
    ...overrides,
  };
}

beforeEach(() => {
  process.env.PERPLEXITY_API_KEY = 'test-key';
  resetQuotaFlag();
  // Silence the client's diagnostic logging — we don't want test runs to be
  // noisy and we don't want a stray "API quota exhausted" log to confuse the
  // person reading test output.
  console.log = () => {};
  console.error = () => {};
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) {
    delete process.env.PERPLEXITY_API_KEY;
  } else {
    process.env.PERPLEXITY_API_KEY = originalApiKey;
  }
  resetQuotaFlag();
  console.log = originalConsoleLog;
  console.error = originalConsoleError;
});

// ---------------------------------------------------------------------------
// Happy path
// ---------------------------------------------------------------------------

test('researchWithPerplexity: happy path returns content, citations and labelled sources', async () => {
  const calls: Array<{ url: string; method?: string; bodyContains: (s: string) => boolean }> = [];

  setFetch(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const bodyText = typeof init?.body === 'string' ? init.body : '';
    calls.push({
      url,
      method: init?.method,
      bodyContains: (s: string) => bodyText.includes(s),
    });
    return jsonResponse(makePerplexityHappyBody());
  });

  const result = await researchWithPerplexity(
    'Acme Insurance',
    'https://acme.example',
    'Insurance',
    'US',
  );

  assert.ok(result, 'expected a non-null research result on the happy path');
  assert.equal(
    result.content,
    'Acme Insurance was founded in 1900 and is headquartered in Springfield.',
  );

  // Citations are taken from `result.sources` (which the AI SDK synthesises
  // from the raw `citations` array on the body).
  assert.deepEqual(result.citations, [
    'https://example.com/about',
    'https://example.com/leadership',
  ]);

  // Sources are the citations re-labelled with the round name in `wrapResult`.
  assert.deepEqual(result.sources, [
    'Perplexity Company Profile: https://example.com/about',
    'Perplexity Company Profile: https://example.com/leadership',
  ]);

  // The wrapper actually called the Perplexity chat endpoint with our prompt.
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/chat\/completions$/);
  assert.equal(calls[0].method, 'POST');
  assert.ok(
    calls[0].bodyContains('Acme Insurance'),
    'request body should include the company name from the prompt',
  );

  // Related questions are picked up from the raw body even though the AI SDK
  // does not expose them — this is the whole point of `buildCaptureFetch`.
  // We can't read them off the public result, but if the capture broke, the
  // happy path would still pass; the more explicit assertion is that the
  // quota flag stayed off.
  assert.equal(isQuotaExhausted(), false);
});

test('researchWithPerplexity: returns a result even when the API omits related_questions', async () => {
  // The capture path is deliberately best-effort. If the body has no
  // `related_questions` field at all, we should still get a clean result back
  // (this used to crash with "Cannot read properties of undefined" before the
  // try/catch was added).
  setFetch(async () =>
    jsonResponse(
      makePerplexityHappyBody({ related_questions: undefined }),
    ),
  );

  const result = await researchWithPerplexity('Acme Insurance');

  assert.ok(result);
  assert.equal(result.citations.length, 2);
});

// ---------------------------------------------------------------------------
// Quota-exhausted path
// ---------------------------------------------------------------------------

test('researchWithPerplexity: 401 with insufficient_quota throws QuotaExhaustedError and flips quota flag', async () => {
  setFetch(async () =>
    new Response(
      JSON.stringify({
        error: {
          code: 401,
          type: 'insufficient_quota',
          message: 'insufficient_quota: You have exceeded your current plan limit.',
        },
      }),
      { status: 401, headers: { 'content-type': 'application/json' } },
    ),
  );

  await assert.rejects(
    () => researchWithPerplexity('Acme Insurance'),
    (err: unknown) => {
      assert.ok(err instanceof QuotaExhaustedError, 'expected QuotaExhaustedError');
      return true;
    },
  );

  assert.equal(isQuotaExhausted(), true, 'quota flag should be set after a 401 quota error');
});

// ---------------------------------------------------------------------------
// Generic API-error path
// ---------------------------------------------------------------------------

test('researchWithPerplexity: a non-quota API error returns null (no throw, no quota flag)', async () => {
  // Use 403 so that:
  //   * `isQuotaError` returns false (statusCode !== 401), and
  //   * the AI SDK does not retry (403 is not in the retryable status set —
  //     only 408/409/429/>=500 are), keeping the test fast.
  setFetch(async () =>
    new Response(
      JSON.stringify({ error: { code: 403, type: 'forbidden', message: 'forbidden' } }),
      { status: 403, headers: { 'content-type': 'application/json' } },
    ),
  );

  const result = await researchWithPerplexity('Acme Insurance');

  assert.equal(result, null);
  assert.equal(isQuotaExhausted(), false, 'a 403 must NOT trigger the quota flag');
});

// ---------------------------------------------------------------------------
// Timeout / abort path
// ---------------------------------------------------------------------------

test('researchWithPerplexity: a TimeoutError from fetch returns null', async () => {
  // `AbortSignal.timeout(...)` raises a DOMException with name `TimeoutError`
  // when the deadline elapses. The AI SDK preserves abort/timeout errors
  // as-is (see handle-fetch-error.ts), so we can simulate the same shape
  // synchronously without waiting 60 seconds for the real timeout.
  setFetch(async () => {
    throw new DOMException('The operation timed out.', 'TimeoutError');
  });

  const result = await researchWithPerplexity('Acme Insurance');

  assert.equal(result, null);
  assert.equal(isQuotaExhausted(), false);
});

test('researchWithPerplexity: an AbortError from fetch returns null', async () => {
  setFetch(async () => {
    throw new DOMException('The operation was aborted.', 'AbortError');
  });

  const result = await researchWithPerplexity('Acme Insurance');

  assert.equal(result, null);
  assert.equal(isQuotaExhausted(), false);
});

// ---------------------------------------------------------------------------
// Missing API key
// ---------------------------------------------------------------------------

test('researchWithPerplexity: returns null and does not call fetch when PERPLEXITY_API_KEY is unset', async () => {
  delete process.env.PERPLEXITY_API_KEY;

  let fetchCalls = 0;
  setFetch(async () => {
    fetchCalls += 1;
    return jsonResponse(makePerplexityHappyBody());
  });

  const result = await researchWithPerplexity('Acme Insurance');

  assert.equal(result, null);
  assert.equal(fetchCalls, 0, 'we must short-circuit before hitting the network when no API key is configured');
});
