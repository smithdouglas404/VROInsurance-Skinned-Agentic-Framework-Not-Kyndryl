import { createAnthropic } from "@ai-sdk/anthropic";
import { generateText } from "ai";
import { hasManagedOpenAI, searchWithManagedOpenAI, type ManagedOpenAIEnvironment } from "./openaiWebSearch";

export function managedWebSearchProvider(env: ManagedOpenAIEnvironment = process.env): "openai" | "anthropic" | null {
  if (hasManagedOpenAI(env)) return "openai";
  if (env.AI_INTEGRATIONS_ANTHROPIC_API_KEY?.trim() && env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL?.trim()) return "anthropic";
  return null;
}

export const hasManagedWebSearch = (env: ManagedOpenAIEnvironment = process.env) => managedWebSearchProvider(env) !== null;

export class ManagedWebSearchNotConfiguredError extends Error {
  constructor() {
    super("Replit-managed web search is not configured for this environment.");
    this.name = "ManagedWebSearchNotConfiguredError";
  }
}

/** Only tool-returned URLs and citation objects qualify, never URLs in generated text. */
export function anthropicSearchCitations(body: unknown): string[] {
  const urls = new Set<string>();
  function visit(value: unknown) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const item = value as Record<string, unknown>;
    if ((item.type === "web_search_result" || item.type === "web_search_result_location") && typeof item.url === "string") {
      try {
        const url = new URL(item.url);
        if (url.protocol === "https:" || url.protocol === "http:") urls.add(item.url);
      } catch { /* Malformed source URLs cannot establish evidence. */ }
    }
    visit(item.content);
    visit(item.citations);
  }
  visit(body);
  return [...urls];
}

export async function searchWithManagedWebSearch(
  input: string,
  instructions: string,
  env: ManagedOpenAIEnvironment = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ content: string; citations: string[] }> {
  const provider = managedWebSearchProvider(env);
  if (!provider) throw new ManagedWebSearchNotConfiguredError();
  if (provider === "openai") return searchWithManagedOpenAI(input, instructions, env, fetchImpl);

  // Deliberately use managed credentials only; no personal key or retry on a
  // different provider if the selected service rejects the request.
  const anthropic = createAnthropic({
    apiKey: env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
    baseURL: env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
    fetch: fetchImpl,
  });
  const result = await generateText({
    model: anthropic("claude-sonnet-4-5"),
    system: `${instructions}\nUse web_search to verify current events before answering. Include exact supporting search-result URLs in the requested JSON.`,
    prompt: input,
    tools: { web_search: anthropic.tools.webSearch_20250305({ maxUses: 3 }) },
    maxOutputTokens: 4096,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(60_000),
  });
  const content = result.text.trim();
  const citations = anthropicSearchCitations(result.response.body);
  for (const source of result.sources) {
    if (source.sourceType === "url" && /^https?:\/\//.test(source.url) && !citations.includes(source.url)) citations.push(source.url);
  }
  if (!content || !citations.length) throw new Error("Replit-managed web search returned no cited research.");
  return { content, citations: citations.slice(0, 20) };
}
