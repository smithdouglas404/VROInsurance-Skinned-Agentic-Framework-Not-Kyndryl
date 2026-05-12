import { generateText, generateObject } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { z } from 'zod';

const a = createAnthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

async function run() {
  const t0 = Date.now();
  console.log('test 1: plain text call');
  const r1 = await generateText({ model: a('claude-sonnet-4-5'), prompt: 'Say hi in 5 words.', maxOutputTokens: 30 });
  console.log(`  -> ${Date.now() - t0}ms: "${r1.text}"`);

  const t1 = Date.now();
  console.log('test 2: tiny structured object');
  const r2 = await generateObject({
    model: a('claude-sonnet-4-5'),
    schema: z.object({ name: z.string(), score: z.number() }),
    prompt: 'Return name=alice score=42 as JSON.',
    maxOutputTokens: 100,
    providerOptions: { anthropic: { structuredOutputMode: 'jsonTool' } },
  });
  console.log(`  -> ${Date.now() - t1}ms:`, r2.object);
}

run().then(() => process.exit(0)).catch((e) => { console.error('ERR', e?.message ?? e); process.exit(1); });
