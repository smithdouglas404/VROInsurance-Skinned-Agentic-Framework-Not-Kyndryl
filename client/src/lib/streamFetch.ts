import { tenantFetch } from './queryClient';

export interface StreamFetchOptions {
  url: string;
  body: unknown;
  signal?: AbortSignal;
  onChunk: (accumulated: string, chunk: string) => void;
  onFirstChunk?: () => void;
}

export async function streamTextResponse(opts: StreamFetchOptions): Promise<string> {
  const response = await tenantFetch(opts.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(opts.body),
    signal: opts.signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(`stream request failed: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let accumulated = '';
  let firstChunkSeen = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      if (!chunk) continue;
      if (!firstChunkSeen) {
        firstChunkSeen = true;
        opts.onFirstChunk?.();
      }
      accumulated += chunk;
      opts.onChunk(accumulated, chunk);
    }
    const tail = decoder.decode();
    if (tail) {
      accumulated += tail;
      opts.onChunk(accumulated, tail);
    }
  } finally {
    reader.releaseLock();
  }

  return accumulated;
}
