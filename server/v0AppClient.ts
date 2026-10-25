import { z } from "zod";

const id = z.string().min(1).max(200);
const previewSchema = z.object({ url: z.string().url(), token: z.string().min(1), expiresAt: z.string() }).nullable();
export class V0AppError extends Error {
  constructor(message: string, public readonly status: number, public readonly uncertain = false) { super(message); }
}

export function createV0AppClient(apiKey: () => string | undefined, transport: typeof fetch = fetch) {
  async function request(path: string, body?: unknown) {
    const key = apiKey();
    if (!key) throw new V0AppError("Configure the server-side v0 API key before generating an application.", 503);
    let response: Response;
    try {
      response = await transport(`https://api.v0.dev/v2${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(45_000),
        redirect: "error",
      });
    } catch {
      throw new V0AppError("v0 could not confirm the request. Check its workspace before retrying; a generation may already exist.", 502, body !== undefined);
    }
    if (!response.ok) {
      const message = response.status === 401 || response.status === 403 ? "v0 rejected the API key or its permissions."
        : response.status === 402 ? "v0 requires available credits or an eligible plan."
        : response.status === 429 ? "v0 is rate-limited. Wait before deliberately retrying."
        : response.status === 422 ? "v0 declined the generation request. Review the requirements before trying again."
        : "v0 could not complete this request.";
      throw new V0AppError(message, response.status, body !== undefined && response.status >= 500);
    }
    try { return await response.json(); }
    catch { throw new V0AppError("v0 returned an unreadable response. Reconcile the existing request before retrying.", 502, body !== undefined); }
  }
  return {
    configured: () => Boolean(apiKey()),
    async create(message: string, metadata: Record<string, string>, title: string) {
      const raw = await request("/chats/async", {
        message, title, metadata, privacy: "private", mcpServerIds: [],
        credentialAccess: { sharedNpm: false, vercel: false, github: false },
      });
      const result = z.object({ chatId: id, messageId: id }).safeParse(raw);
      if (!result.success) throw new V0AppError("v0 did not return generation identifiers. Reconcile the request before retrying.", 502, true);
      return result.data;
    },
    async update(chatId: string, message: string) {
      const raw = await request(`/chats/${encodeURIComponent(chatId)}/messages/async`, { message, mcpServerIds: [] });
      const result = z.object({ messageId: id }).safeParse(raw);
      if (!result.success) throw new V0AppError("v0 did not return a message identifier. Reconcile the request before retrying.", 502, true);
      return { chatId, messageId: result.data.messageId };
    },
    async status(chatId: string, messageId: string) {
      const raw = await request(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`);
      const result = z.object({
        id, chatId: id, finishReason: z.enum(["stop", "length", "content-filter", "tool-calls", "error", "other"]).nullable(),
      }).parse(raw);
      if (result.chatId !== chatId || result.id !== messageId) throw new V0AppError("v0 returned a different generation record.", 502);
      return result;
    },
    async preview(chatId: string) {
      let raw: unknown;
      try { raw = await request(`/chats/${encodeURIComponent(chatId)}/preview`); }
      catch (error) {
        // The live API can briefly return 404 while starting an otherwise completed app.
        if (error instanceof V0AppError && error.status === 404) return null;
        throw error;
      }
      const result = previewSchema.parse(raw);
      if (result) {
        const url = new URL(result.url);
        if (url.protocol !== "https:" || url.username || url.password || url.port)
          throw new V0AppError("v0 returned an unsafe preview URL.", 502);
      }
      return result;
    },
  };
}

export const v0AppClient = createV0AppClient(() => process.env.V0_API_KEY);
