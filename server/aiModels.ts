// Single choke point for selecting the AI-SDK model used by server-side AI.
//
// There are two "surfaces":
//   - 'tenant'     (default) — everything that powers the LIVE multi-tenant
//     dashboard (executive insights, Ask-PM, business-case AIOps, copilot,
//     AI ingestion, policy parsing, etc.). This ALWAYS uses the paid Replit
//     AI-integrations Anthropic gateway so it is reliable: the CLI buffers
//     streaming into a single chunk and drops app-defined tool calls, which
//     makes live dashboard agents flaky.
//   - 'whitelabel' — the white-label onboarding pipeline (wizard extraction,
//     document grounding, project generation). This honors AI_PROVIDER so it
//     can run through the local `claude` subscription (zero API cost) when
//     AI_PROVIDER=cli, since onboarding is the expensive, bulk AI consumer.
//
// White-label enrichment passes that call antChat() directly (value-stream
// naming, observability generation, realism) are unaffected here — they always
// use the CLI subscription via resolveAntAgentConfig().

import type { LanguageModelV3 } from '@ai-sdk/provider';
import { createAnthropic } from '@ai-sdk/anthropic';
import { resolveAntAgentConfig } from './antAgent';
import { createCliModel } from './cliModel';

/** Which AI surface a call belongs to. Defaults to the live tenant dashboard. */
export type AiSurface = 'tenant' | 'whitelabel';

let _gateway: ReturnType<typeof createAnthropic> | null = null;
function gateway() {
  if (!_gateway) {
    _gateway = createAnthropic({
      apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
      baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
    });
  }
  return _gateway;
}

/**
 * The local `claude` CLI subscription is only ever used for the white-label
 * onboarding surface. Tenant-facing AI always uses the paid gateway, even when
 * AI_PROVIDER=cli, so the live dashboard stays reliable.
 */
function useCli(surface: AiSurface): boolean {
  if (surface !== 'whitelabel') return false;
  return resolveAntAgentConfig().provider === 'cli';
}

/** Resolve the AI-SDK model for a logical model id and surface. */
export function getModel(modelId: string, surface: AiSurface = 'tenant'): LanguageModelV3 {
  if (useCli(surface)) {
    return createCliModel(modelId);
  }
  return gateway()(modelId);
}

/** Drop-in for `createAnthropic({...})`: returns a (modelId) => model factory. */
export function getAnthropic(surface: AiSurface = 'tenant'): (modelId: string) => LanguageModelV3 {
  return (modelId: string) => getModel(modelId, surface);
}
