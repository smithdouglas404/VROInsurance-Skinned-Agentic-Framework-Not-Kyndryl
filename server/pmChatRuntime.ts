import type { TextStreamPart, ToolSet } from 'ai';
import { groundNarrativeText, toolEvidenceText } from './narrativeGrounding';

export function realChatIdentity(candidate: string | null | undefined): string | null {
  if (!candidate || /^(?:anonymous|anon(?:_|$)|demo(?:[-_]|$))/i.test(candidate)) return null;
  return candidate;
}

/** Only a direct request to create a proposal permits the proposal tool. */
export function isExplicitProposalRequest(text: string): boolean {
  return /^(?:please\s+)?(?:create|draft|submit|queue)\s+(?:an?\s+)?(?:intervention|proposal)\b/i.test(text.trim())
    && !/\b(?:don't|do not|without|hypothetically|what if)\b/i.test(text);
}

export function providerFailureMessage(error: unknown): string {
  const status = (error as { statusCode?: number; status?: number })?.statusCode
    ?? (error as { status?: number })?.status;
  if (status === 401 || status === 403) return 'AI provider authentication was rejected. No answer was generated; contact your administrator.';
  if (status === 429) return 'AI provider quota or rate limit reached. Please retry later.';
  const message = error instanceof Error ? error.message : '';
  if (/answer could not be saved/i.test(message)) return 'The answer was generated but could not be saved to history. Copy it before leaving this chat.';
  if (/timeout|timed out/i.test(message)) return 'AI provider timed out. Please retry; no completed answer was saved.';
  if (/api.?key|credential|not configured/i.test(message)) return 'AI provider credentials are unavailable. Contact your administrator.';
  return 'AI response failed. Please retry; no completed answer was saved.';
}

/**
 * One guard instance per request. Buffer each text block so split numeric
 * tokens cannot leak into live UI. Persist exactly the transformed output,
 * not the provider's unguarded onFinish text. Tool errors remain visible.
 */
export function createPMNarrativeGuard(initialEvidence: string, configId: string, asOf: string, onComplete?: (text: string) => Promise<void>) {
  let evidence = initialEvidence;
  let displayedText = '';
  let changed = false;
  let failed = false;
  const sources = new Set(['Saved portfolio, SAFe hierarchy, OKRs, KPIs and interventions']);
  const failures = new Set<string>();
  const blocks = new Map<string, string>();
  const metadata = () => ({
    configId, asOf, sources: [...sources], currentness: 'Saved application records; not live external research. Source reporting periods may be older than retrieval time.',
    numericClaimsRemoved: changed, toolFailures: [...failures],
  });
  const footer = () => `\n\n---\nEvidence: ${[...sources].join('; ')}. Retrieved ${asOf}. Saved application records, not live external research; retrieval time is not the source reporting period.${changed ? ' Unsupported numeric claims were withheld; no currency conversion was performed.' : ''}${failures.size ? `\nUnavailable evidence: ${[...failures].join('; ')}.` : ''}\nRecommendations are not executed changes. Any queued proposal requires separate human approval.`;
  const transform = <T extends ToolSet>() => new TransformStream<TextStreamPart<T>, TextStreamPart<T>>({
    async transform(chunk, controller) {
      if (chunk.type === 'tool-result') {
        const output = chunk.output as unknown;
        const err = output && typeof output === 'object' ? (output as { error?: unknown; ok?: boolean }) : null;
        if (err?.error || err?.ok === false) failures.add(`${chunk.toolName} failed; its result was not used`);
        else {
          // Proposal/decision outputs repeat model input, not factual evidence.
          if (!/propose|recommend/i.test(chunk.toolName)) {
            evidence += `\n${toolEvidenceText(output)}`;
            sources.add(`Tool ${chunk.toolName}`);
          }
        }
      }
      if (chunk.type === 'tool-error') failures.add(`${chunk.toolName} failed; its result was not used`);
      if (chunk.type === 'error' || chunk.type === 'abort') failed = true;
      if (chunk.type === 'finish' && (chunk.finishReason === 'error' || chunk.finishReason === 'content-filter' || chunk.finishReason === 'length')) {
        failed = true;
        controller.enqueue({ type: 'error', error: new Error('AI response ended before completion') } as TextStreamPart<T>);
      }
      if (chunk.type === 'finish' && failed) return;
      if (chunk.type === 'text-start') blocks.set(chunk.id, '');
      if (chunk.type === 'text-delta') {
        blocks.set(chunk.id, (blocks.get(chunk.id) ?? '') + chunk.text);
        return;
      }
      if (chunk.type === 'text-end') {
        const result = groundNarrativeText(blocks.get(chunk.id) ?? '', evidence);
        changed ||= result.changed;
        displayedText += result.text;
        controller.enqueue({ type: 'text-delta', id: chunk.id, text: result.text } as TextStreamPart<T>);
        blocks.delete(chunk.id);
      }
      if (chunk.type === 'finish' && !failed) {
        const text = footer();
        try {
          // Persistence is inside the stream pipeline so its failure reaches
          // the visible UI before finish (SDK onFinish failures do not).
          await onComplete?.(displayedText + text);
        } catch {
          failed = true;
          controller.enqueue({ type: 'error', error: new Error('Answer could not be saved') } as TextStreamPart<T>);
          return;
        }
        displayedText += text;
        controller.enqueue({ type: 'text-start', id: 'pm-evidence' } as TextStreamPart<T>);
        controller.enqueue({ type: 'text-delta', id: 'pm-evidence', text } as TextStreamPart<T>);
        controller.enqueue({ type: 'text-end', id: 'pm-evidence' } as TextStreamPart<T>);
      }
      controller.enqueue(chunk);
    },
  });
  return { transform, metadata, getText: () => displayedText, hasFailed: () => failed };
}