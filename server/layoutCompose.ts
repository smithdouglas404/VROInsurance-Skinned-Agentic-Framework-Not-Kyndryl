// Indirection layer for /api/agent/layout's model call so tests can stub it
// (see tests/agentLayoutComposeWiring.test.ts).

import { streamObject } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { layoutSpecSchema } from './agentTools';

export interface LayoutComposeRunInput {
  system: string;
  prompt: string;
}

// Only the surface the route actually uses; keeps stubs trivial.
export interface LayoutComposeRunResult {
  pipeTextStreamToResponse: (res: import('http').ServerResponse) => void;
}

function defaultLayoutComposeRun(input: LayoutComposeRunInput): LayoutComposeRunResult {
  const anthropic = createAnthropic({
    apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
    baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
  });
  const result = streamObject({
    model: anthropic('claude-sonnet-4-5'),
    schema: layoutSpecSchema,
    providerOptions: { anthropic: { structuredOutputMode: 'jsonTool' } },
    system: input.system,
    prompt: input.prompt,
  });
  return {
    pipeTextStreamToResponse: (res) => result.pipeTextStreamToResponse(res),
  };
}

export const layoutComposeRunner: {
  run: (input: LayoutComposeRunInput) => LayoutComposeRunResult;
} = {
  run: defaultLayoutComposeRun,
};
