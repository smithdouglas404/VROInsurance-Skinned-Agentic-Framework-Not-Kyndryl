// Auto-suggest pillar + Key-Initiative-OKR tags for CEO priorities.
//
// The CEO Priorities tagging editor opens with one row per priority and a
// pillar + OKR-multiselect for each. Asking the CEO to fill those by hand is
// slow; this module offers an LLM-backed (Anthropic) suggester with a
// keyword-overlap fallback so the editor can pre-fill plausible tags that the
// CEO can accept in one click or override per row.
//
// Behaviour contract:
//   • If the LLM call succeeds, we use its suggestions but post-validate
//     them against the supplied pillars / OKRs (drops hallucinated names /
//     ids).
//   • If the LLM call fails (no API key, rate-limit, malformed output), we
//     fall back to the keyword heuristic that already powers the read-side
//     of the widget. The editor still gets useful suggestions instead of
//     nothing.
//   • Output is always shape-stable: `{ suggestions: [{ priorityIndex,
//     pillarName | null, linkedOkrIds: string[], source: 'ai' | 'heuristic' }] }`.
//     Callers do not need to special-case missing fields.

import { generateObject } from 'ai';
import { getAnthropic } from './aiModels';
import { resolveAntAgentConfig } from './antAgent';
import { z } from 'zod';
import {
  priorityToOkrIds,
  priorityToPillarIndex,
  type PriorityOkr,
  type PriorityPillar,
} from '../client/src/lib/ceoPriorityLinks';

const DEFAULT_MODEL = 'claude-sonnet-4-5';

const aiSdkAnthropic = getAnthropic();

/**
 * True when an AI model is reachable. The local Claude CLI subscription
 * (AI_PROVIDER=cli) needs no API key, so it's always available; the paid
 * gateway path requires an Anthropic API key. Pure: pass any env-like object.
 */
export function hasAiModelAccess(env: NodeJS.ProcessEnv = process.env): boolean {
  if (resolveAntAgentConfig(env).provider === 'cli') return true;
  return !!(env.AI_INTEGRATIONS_ANTHROPIC_API_KEY || env.ANTHROPIC_API_KEY);
}

export interface SuggestInputPriority {
  /** Free text of the priority (e.g. "Digital Transformation"). */
  text: string;
}

export interface SuggestInput {
  priorities: SuggestInputPriority[];
  pillars: PriorityPillar[];
  okrs: PriorityOkr[];
}

export interface PrioritySuggestion {
  /** Index into the input `priorities` array (stable ordering). */
  priorityIndex: number;
  /** Suggested pillar name, or null when no pillar fits. */
  pillarName: string | null;
  /** Suggested OKR ids (filtered against the input list, dedup'd, ordered). */
  linkedOkrIds: string[];
  /** "ai" when produced by the LLM, "heuristic" when the keyword fallback ran. */
  source: 'ai' | 'heuristic';
  /** Short rationale for the suggestion (LLM only; empty for heuristic). */
  rationale?: string;
}

export interface SuggestOutput {
  suggestions: PrioritySuggestion[];
  /** Provider that produced the bulk of the suggestions. */
  provider: 'anthropic' | 'heuristic';
  /** Filled when the LLM was attempted but fell back to the heuristic. */
  fallbackReason?: string;
}

const llmSuggestionSchema = z.object({
  suggestions: z.array(
    z.object({
      priorityIndex: z.number().int().min(0),
      pillarName: z.string().nullable(),
      linkedOkrIds: z.array(z.string()),
      rationale: z.string().optional(),
    }),
  ),
});

/**
 * Keyword-overlap fallback that always returns a suggestion per priority.
 * Re-uses the same tokeniser as the read-side resolver so the suggestions
 * match what the widget would have inferred anyway.
 */
function heuristicSuggestions(input: SuggestInput): PrioritySuggestion[] {
  return input.priorities.map((p, idx) => {
    const pillarIdx = priorityToPillarIndex(p.text, input.pillars);
    const okrIds = priorityToOkrIds(p.text, input.okrs);
    return {
      priorityIndex: idx,
      pillarName: pillarIdx >= 0 ? input.pillars[pillarIdx]?.name ?? null : null,
      linkedOkrIds: okrIds,
      source: 'heuristic',
    };
  });
}

/**
 * Validate the raw LLM payload against the supplied pillars/OKRs and clamp
 * any out-of-range references. We never trust pillar names or OKR ids that
 * the model did not see in the prompt — those are silently dropped so the
 * editor only ever surfaces real selections.
 */
function sanitizeLlmSuggestions(
  raw: z.infer<typeof llmSuggestionSchema>['suggestions'],
  input: SuggestInput,
): PrioritySuggestion[] {
  const validPillarNames = new Set(input.pillars.map((p) => p.name));
  const validOkrIds = new Set(input.okrs.map((o) => o.id));
  const byIndex = new Map<number, PrioritySuggestion>();
  for (const s of raw) {
    if (s.priorityIndex < 0 || s.priorityIndex >= input.priorities.length) continue;
    const pillarName = s.pillarName && validPillarNames.has(s.pillarName) ? s.pillarName : null;
    const seen = new Set<string>();
    const linkedOkrIds: string[] = [];
    for (const id of s.linkedOkrIds || []) {
      if (validOkrIds.has(id) && !seen.has(id)) {
        seen.add(id);
        linkedOkrIds.push(id);
      }
    }
    byIndex.set(s.priorityIndex, {
      priorityIndex: s.priorityIndex,
      pillarName,
      linkedOkrIds,
      source: 'ai',
      rationale: s.rationale,
    });
  }
  // Make sure every input priority has a suggestion — backfill any holes
  // with the heuristic so the UI never has to special-case missing rows.
  const heuristic = heuristicSuggestions(input);
  return input.priorities.map((_, idx) => byIndex.get(idx) || heuristic[idx]);
}

export async function suggestCeoPriorityTags(input: SuggestInput): Promise<SuggestOutput> {
  if (!input.priorities.length) {
    return { suggestions: [], provider: 'heuristic' };
  }

  const aiAvailable = hasAiModelAccess();
  if (!aiAvailable || !input.pillars.length) {
    // No model access, or no pillars to choose from — heuristic only.
    return {
      suggestions: heuristicSuggestions(input),
      provider: 'heuristic',
      fallbackReason: !aiAvailable ? 'No Anthropic API key configured' : 'No pillars supplied',
    };
  }

  const systemPrompt = `You are a strategy analyst helping a CEO tag each of their stated priorities with the strategy pillar it sits under and the Key Initiative OKRs that carry it.

Rules:
- Pick AT MOST ONE pillar per priority. If no pillar fits, return null.
- Pick zero, one, or many Key Initiative OKRs per priority — only those whose objective text genuinely advances the priority.
- pillarName MUST exactly match one of the supplied pillar names (case-sensitive). Do not invent new names.
- linkedOkrIds MUST contain ids from the supplied OKR list. Do not invent ids.
- Return one suggestion object per priority, using its zero-based priorityIndex.
- Provide a one-sentence rationale per priority explaining the pillar choice.`;

  const pillarBlock = input.pillars
    .map((p, i) => `  ${i + 1}. ${p.name}${p.description ? ` — ${p.description}` : ''}`)
    .join('\n');
  const okrBlock = input.okrs.length
    ? input.okrs.map((o) => `  - ${o.id}: ${o.objective}`).join('\n')
    : '  (no Key Initiative OKRs available)';
  const priorityBlock = input.priorities
    .map((p, i) => `  ${i}. ${p.text}`)
    .join('\n');

  try {
    const { object } = await generateObject({
      model: aiSdkAnthropic(DEFAULT_MODEL),
      schema: llmSuggestionSchema,
      system: systemPrompt,
      prompt: `Strategy pillars (pick from these names verbatim):\n${pillarBlock}\n\nKey Initiative OKRs (pick from these ids):\n${okrBlock}\n\nCEO priorities to tag (use the leading number as priorityIndex):\n${priorityBlock}\n\nReturn one suggestion object per priority in the same order.`,
      maxOutputTokens: 1500,
      providerOptions: {
        anthropic: { structuredOutputMode: 'jsonTool' },
      },
    });
    const sanitized = sanitizeLlmSuggestions(object.suggestions, input);
    // If sanitization wiped every field (model hallucinated everything), the
    // backfilled rows will all be 'heuristic' — flip the provider flag so the
    // UI can label the result honestly.
    const aiCount = sanitized.filter((s) => s.source === 'ai').length;
    return {
      suggestions: sanitized,
      provider: aiCount > 0 ? 'anthropic' : 'heuristic',
      fallbackReason: aiCount === 0 ? 'AI returned no usable suggestions' : undefined,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      suggestions: heuristicSuggestions(input),
      provider: 'heuristic',
      fallbackReason: `AI call failed: ${message}`,
    };
  }
}
