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
//     document grounding, project generation). WHITELABEL_AI_PROVIDER can opt
//     into direct Anthropic without changing the live tenant surface. Without
//     that override, AI_PROVIDER=cli selects the local subscription; other
//     configurations retain the managed gateway.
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
let _directAnthropic: ReturnType<typeof createAnthropic> | null = null;
let reportedWhiteLabelProvider: string | undefined;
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
export function resolveWhiteLabelProvider(env: Record<string, string | undefined> = process.env): 'cli' | 'anthropic' | 'replit' {
  const explicit = env.WHITELABEL_AI_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (explicit === 'cli' || explicit === 'anthropic' || explicit === 'replit') return explicit;
    throw new Error('WHITELABEL_AI_PROVIDER must be cli, anthropic, or replit.');
  }
  return resolveAntAgentConfig(env).provider === 'cli' ? 'cli' : 'replit';
}

function directAnthropic() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('Direct Anthropic onboarding requires ANTHROPIC_API_KEY; refusing a silent gateway fallback.');
  }
  if (!_directAnthropic) _directAnthropic = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return _directAnthropic;
}

/** Resolve the AI-SDK model for a logical model id and surface. */
export function getModel(modelId: string, surface: AiSurface = 'tenant'): LanguageModelV3 {
  if (surface === 'whitelabel') {
    const provider = resolveWhiteLabelProvider();
    if (reportedWhiteLabelProvider !== provider) {
      console.info(`[AI routing] onboarding provider: ${provider}; live tenant provider remains replit`);
      reportedWhiteLabelProvider = provider;
    }
    if (provider === 'cli') return createCliModel(modelId);
    if (provider === 'anthropic') return directAnthropic()(modelId);
    // The managed gateway no longer serves Sonnet 4.5 (HTTP 404).
    // Keep this compatibility mapping limited to onboarding on that gateway:
    // direct-account/CLI choices and existing tenant routing stay unchanged.
    const onboardingModelId = modelId === 'claude-sonnet-4-5'
      ? 'claude-sonnet-4-6'
      : modelId;
    return gateway()(onboardingModelId);
  }
  return gateway()(modelId);
}

/** Drop-in for `createAnthropic({...})`: returns a (modelId) => model factory. */
export function getAnthropic(surface: AiSurface = 'tenant'): (modelId: string) => LanguageModelV3 {
  return (modelId: string) => getModel(modelId, surface);
}
