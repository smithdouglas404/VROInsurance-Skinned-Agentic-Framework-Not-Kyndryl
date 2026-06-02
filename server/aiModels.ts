// Single choke point for selecting the AI-SDK model used by tenant-facing AI.
//
// When AI_PROVIDER=cli the call runs through the local `claude` subscription
// (zero API cost — see ./cliModel); otherwise it uses the Replit AI-integrations
// Anthropic gateway exactly as before. Tenant call sites construct their model
// via getAnthropic() (a drop-in for createAnthropic) so a single env var flips
// every feature between the paid gateway and the subscription.

import type { LanguageModelV3 } from '@ai-sdk/provider';
import { createAnthropic } from '@ai-sdk/anthropic';
import { resolveAntAgentConfig } from './antAgent';
import { createCliModel } from './cliModel';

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

/** Resolve the AI-SDK model for a logical model id, honoring AI_PROVIDER. */
export function getModel(modelId: string): LanguageModelV3 {
  if (resolveAntAgentConfig().provider === 'cli') {
    return createCliModel(modelId);
  }
  return gateway()(modelId);
}

/** Drop-in for `createAnthropic({...})`: returns a (modelId) => model factory. */
export function getAnthropic(): (modelId: string) => LanguageModelV3 {
  return (modelId: string) => getModel(modelId);
}
