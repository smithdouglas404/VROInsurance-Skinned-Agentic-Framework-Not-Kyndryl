import OpenAI from "openai";

export type ManagedOpenAIEnvironment = Record<string, string | undefined>;

export class ManagedOpenAINotConfiguredError extends Error {
  constructor() {
    super("Replit-managed OpenAI is not configured for this environment.");
    this.name = "ManagedOpenAINotConfiguredError";
  }
}

export function hasManagedOpenAI(env: ManagedOpenAIEnvironment = process.env): boolean {
  return Boolean(
    env.AI_INTEGRATIONS_OPENAI_API_KEY?.trim()
    && env.AI_INTEGRATIONS_OPENAI_BASE_URL?.trim(),
  );
}

export function citedSourceUrls(sources: unknown, searchCitations: readonly string[]): string[] {
  const observed = new Set(searchCitations.filter(isHttpUrl));
  if (!Array.isArray(sources)) return [];

  return [...new Set(sources.filter(
    (source): source is string => typeof source === "string" && isHttpUrl(source) && observed.has(source),
  ))].slice(0, 4);
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function openAIWebSearchFailureKind(error: unknown): "authentication" | "quota-exhausted" | "unavailable" {
  if (!error || typeof error !== "object") return "unavailable";
  const apiError = error as { status?: unknown; statusCode?: unknown; code?: unknown };
  const status = apiError.status ?? apiError.statusCode;
  if (status === 401 || status === 403) return "authentication";
  if (status === 429 && typeof apiError.code === "string" && /quota|credit|billing_hard_limit/i.test(apiError.code)) {
    return "quota-exhausted";
  }
  return "unavailable";
}

export async function searchWithManagedOpenAI(
  input: string,
  instructions: string,
  env: ManagedOpenAIEnvironment = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{ content: string; citations: string[] }> {
  const apiKey = env.AI_INTEGRATIONS_OPENAI_API_KEY?.trim();
  const baseURL = env.AI_INTEGRATIONS_OPENAI_BASE_URL?.trim();
  if (!apiKey || !baseURL) throw new ManagedOpenAINotConfiguredError();

  const client = new OpenAI({
    apiKey,
    baseURL,
    timeout: 25_000,
    maxRetries: 0,
    fetch: fetchImpl,
  });
  const response = await client.responses.create({
    model: "gpt-4.1-mini",
    instructions,
    input,
    tools: [{ type: "web_search", search_context_size: "high" }],
    include: ["web_search_call.action.sources"],
    max_output_tokens: 4096,
    store: false,
  });

  const content = response.output_text?.trim() ?? "";
  if (!content) throw new Error("OpenAI returned no text for the web-search scan.");

  const citations = new Set<string>();
  for (const item of response.output) {
    if (item.type === "web_search_call" && item.status === "completed" && "sources" in item.action) {
      for (const source of item.action.sources ?? []) {
        if (isHttpUrl(source.url)) citations.add(source.url);
      }
    }
    if (item.type === "message") {
      for (const part of item.content) {
        if (part.type !== "output_text") continue;
        for (const annotation of part.annotations) {
          if (annotation.type === "url_citation" && isHttpUrl(annotation.url)) citations.add(annotation.url);
        }
      }
    }
  }

  if (!citations.size) throw new Error("OpenAI web search returned no verifiable source URLs.");
  return { content, citations: [...citations].slice(0, 20) };
}