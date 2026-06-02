// A custom AI-SDK LanguageModelV3 that runs every generation through the local
// `claude` CLI (your Pro/Max subscription) instead of a paid API. It is selected
// by getModel() in ./aiModels when AI_PROVIDER=cli, so flipping that one env var
// routes ALL tenant AI (generateObject / generateText / streamObject /
// streamText) onto the subscription with zero per-token API billing.
//
// Accepted tradeoffs:
//   - No token-by-token streaming: the full answer is buffered then emitted as a
//     single delta (the wire protocol the frontend expects is preserved).
//   - No app-defined tool calls: tools are ignored, so the chat degrades to a
//     single text answer.
// Object generation still works: the SDK passes the schema via the json
// responseFormat; we inject it into the prompt and return the model's JSON text
// for the SDK to parse + zod-validate.

import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3Content,
  LanguageModelV3FinishReason,
  LanguageModelV3StreamPart,
  LanguageModelV3Usage,
  SharedV3Warning,
} from '@ai-sdk/provider';
import { antChat, extractJson, type AntMessage } from './antAgent';

const EMPTY_USAGE: LanguageModelV3Usage = {
  inputTokens: { total: undefined, noCache: undefined, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: undefined, text: undefined, reasoning: undefined },
};

const STOP: LanguageModelV3FinishReason = { unified: 'stop', raw: undefined };
const ERROR: LanguageModelV3FinishReason = { unified: 'error', raw: undefined };

/** Map a gateway model id (claude-sonnet-4-5 / claude-haiku-4-5) to a CLI alias. */
export function cliModelAlias(modelId: string): string | undefined {
  const m = (modelId || '').toLowerCase();
  if (m.includes('haiku')) return 'haiku';
  if (m.includes('opus')) return 'opus';
  if (m.includes('sonnet')) return 'sonnet';
  return undefined; // let the CLI use its subscription default
}

/** Flatten the SDK's standardized prompt into single-string chat turns. */
export function toAntMessages(prompt: LanguageModelV3CallOptions['prompt']): AntMessage[] {
  const out: AntMessage[] = [];
  for (const msg of prompt) {
    if (msg.role === 'system') {
      out.push({ role: 'system', content: msg.content });
      continue;
    }
    if (msg.role === 'user') {
      const text = msg.content
        .map((p) => (p.type === 'text' ? p.text : `[${p.mediaType} file omitted]`))
        .join('');
      out.push({ role: 'user', content: text });
      continue;
    }
    if (msg.role === 'assistant') {
      const text = msg.content
        .map((p) => {
          if (p.type === 'text') return p.text;
          if (p.type === 'tool-call') return `[called ${p.toolName}(${JSON.stringify(p.input)})]`;
          return '';
        })
        .join('');
      out.push({ role: 'assistant', content: text });
      continue;
    }
    if (msg.role === 'tool') {
      const text = msg.content
        .map((p) =>
          p.type === 'tool-result'
            ? `[result of ${p.toolName}: ${JSON.stringify((p.output as { value?: unknown })?.value ?? p.output)}]`
            : '',
        )
        .join('\n');
      out.push({ role: 'user', content: text });
    }
  }
  return out;
}

/** Append a JSON-schema instruction when the SDK asked for structured output. */
export function withJsonInstruction(
  messages: AntMessage[],
  options: LanguageModelV3CallOptions,
): { messages: AntMessage[]; json: boolean } {
  const rf = options.responseFormat;
  if (rf?.type !== 'json') return { messages, json: false };
  const schemaText = rf.schema ? JSON.stringify(rf.schema) : '';
  const instruction = schemaText
    ? `Respond with ONLY a single valid JSON value that strictly conforms to this JSON Schema. No prose, no explanation, and no markdown code fences.\n\nJSON Schema:\n${schemaText}`
    : 'Respond with ONLY a single valid JSON value. No prose, no markdown code fences.';
  return { messages: [...messages, { role: 'system', content: instruction }], json: true };
}

/** Best-effort: re-serialize extracted JSON so the SDK gets clean parseable text. */
export function coerceJsonText(text: string): string {
  try {
    return JSON.stringify(extractJson(text));
  } catch {
    return text.trim();
  }
}

async function generate(
  modelId: string,
  options: LanguageModelV3CallOptions,
): Promise<{
  content: LanguageModelV3Content[];
  finishReason: LanguageModelV3FinishReason;
  usage: LanguageModelV3Usage;
  warnings: SharedV3Warning[];
}> {
  const { messages, json } = withJsonInstruction(toAntMessages(options.prompt), options);
  const raw = await antChat(messages, {
    model: cliModelAlias(modelId),
    maxTokens: options.maxOutputTokens,
    temperature: options.temperature,
    json,
    signal: options.abortSignal,
  });
  const text = json ? coerceJsonText(raw) : raw;
  return {
    content: [{ type: 'text', text }],
    finishReason: STOP,
    usage: EMPTY_USAGE,
    warnings: [],
  };
}

export function createCliModel(modelId: string): LanguageModelV3 {
  return {
    specificationVersion: 'v3',
    provider: 'cli-claude',
    modelId: modelId || 'claude-cli',
    supportedUrls: {},
    doGenerate: (options) => generate(modelId, options),
    doStream: async (options) => {
      const stream = new ReadableStream<LanguageModelV3StreamPart>({
        async start(controller) {
          controller.enqueue({ type: 'stream-start', warnings: [] });
          try {
            const { content, finishReason, usage } = await generate(modelId, options);
            const text = content.map((c) => (c.type === 'text' ? c.text : '')).join('');
            controller.enqueue({ type: 'text-start', id: '0' });
            if (text) controller.enqueue({ type: 'text-delta', id: '0', delta: text });
            controller.enqueue({ type: 'text-end', id: '0' });
            controller.enqueue({ type: 'finish', finishReason, usage });
          } catch (error) {
            controller.enqueue({ type: 'error', error });
            controller.enqueue({ type: 'finish', finishReason: ERROR, usage: EMPTY_USAGE });
          }
          controller.close();
        },
      });
      return { stream };
    },
  };
}
