import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useEffect, useRef, useState, useCallback } from 'react';
import { tenantFetch } from '@/lib/queryClient';
import { useCompanyConfig, useCompanyConfigResolved } from '@/lib/company-config-context';

export interface AIChatPageContext {
  pageType?: 'dashboard' | 'division' | 'project' | 'portfolio' | 'segment' | 'other';
  entityId?: string;
  entityName?: string;
  businessUnit?: string;
}

export interface AgentCascadeIds {
  interventionId: string;
  discussionId: string;
}

// Metadata the server attaches to the assistant's finish part. Typed end-to-end
// so callers don't need `any` casts to read `agentCascade` / `conversationId`.
export interface AssistantMetadata {
  conversationId?: number;
  agentCascade?: AgentCascadeIds | null;
  stateless?: boolean;
  evidence?: {
    configId: string;
    asOf: string;
    sources: string[];
    currentness: string;
    numericClaimsRemoved: boolean;
    toolFailures: string[];
  };
}

export type AIChatMessage = UIMessage<AssistantMetadata>;

export interface UseAIChatOptions {
  pageContext?: AIChatPageContext;
  /** Hydrate the most recent prior conversation from /api/ai/chat/history. */
  loadHistory?: boolean;
  /**
   * Hydrate a SPECIFIC conversation by id (used by the full-screen chat's
   * sidebar to switch between past threads). Takes precedence over the
   * "most recent" lookup when provided.
   */
  loadConversationId?: number | null;
  /** Fired when the server attaches an agentCascade to the assistant message metadata. */
  onAgentCascade?: (cascade: AgentCascadeIds, conversationId: number | null) => void;
}

export function getMessageText(message: UIMessage): string {
  if (!message?.parts) return '';
  return message.parts
    .filter((p): p is Extract<UIMessage['parts'][number], { type: 'text' }> =>
      p?.type === 'text' && typeof (p as { text?: unknown }).text === 'string'
    )
    .map((p) => p.text)
    .join('');
}

interface HistoryRow { id: number; role: string; content: string }
interface HistoryResponse {
  conversation: { id: number; title: string } | null;
  messages: HistoryRow[];
}

// Tracks conversation ids the user has explicitly cleared from the UI, so we
// don't silently rehydrate a "cleared" conversation when the chat panel
// remounts (e.g. closing + reopening the floating Ask PM popover). The list
// is per-browser and capped to avoid unbounded growth.
const CLEARED_CONVERSATIONS_KEY = 'aiChat.clearedConversationIds';
const CLEARED_MAX = 50;
function readClearedConversationIds(): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLEARED_CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch { return []; }
}
function rememberClearedConversationId(id: number): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readClearedConversationIds();
    if (existing.includes(id)) return;
    const next = [...existing, id].slice(-CLEARED_MAX);
    window.localStorage.setItem(CLEARED_CONVERSATIONS_KEY, JSON.stringify(next));
  } catch { /* ignore quota / private-mode failures */ }
}

export function useAIChat(opts: UseAIChatOptions = {}) {
  const config = useCompanyConfig();
  const configResolved = useCompanyConfigResolved();
  // null = no conversation yet (will be created on first send by the server).
  const [conversationId, setConversationId] = useState<number | null>(null);
  // Always start unloaded so consumers that mount with loadHistory=false and
  // later flip it to true (e.g. a popover opening) still trigger hydration.
  const [historyLoaded, setHistoryLoaded] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<Error | undefined>();

  // Refs so the stable transport / chat callbacks always see the latest values.
  const conversationIdRef = useRef(conversationId);
  conversationIdRef.current = conversationId;
  const pageContextRef = useRef(opts.pageContext);
  pageContextRef.current = opts.pageContext;
  const onCascadeRef = useRef(opts.onAgentCascade);
  onCascadeRef.current = opts.onAgentCascade;
  const configIdRef = useRef(config.id);
  configIdRef.current = config.id;

  const [transport] = useState(() => new DefaultChatTransport<AIChatMessage>({
    api: '/api/ai/chat',
    fetch: tenantFetch,
    prepareSendMessagesRequest: ({ messages, body }) => ({
      headers: { 'x-config-id': configIdRef.current },
      body: {
        messages,
        conversationId: conversationIdRef.current ?? undefined,
        pageContext: pageContextRef.current,
        ...(body || {}),
      },
    }),
  }));

  const { messages, sendMessage, status, setMessages, error, stop, clearError } = useChat<AIChatMessage>({
    transport,
    onFinish: ({ message }) => {
      const meta = message.metadata;
      if (typeof meta?.conversationId === 'number' && meta.conversationId !== conversationIdRef.current) {
        setConversationId(meta.conversationId);
      }
      if (meta?.agentCascade) {
        onCascadeRef.current?.(meta.agentCascade, meta.conversationId ?? conversationIdRef.current);
      }
    },
  });

  // Lazy-hydrate either a SPECIFIC conversation (loadConversationId) or
  // the most recent prior one (loadHistory). When loadConversationId
  // changes (e.g. user clicks a thread in the sidebar), refetch and
  // replace the messages list — even if a previous load already
  // happened. The "cleared conversations" guard only applies to the
  // implicit "most recent" lookup.
  const requestedConvId = opts.loadConversationId;
  useEffect(() => {
    if (!configResolved) return;
    const wantsSpecific = typeof requestedConvId === 'number';
    const wantsRecent = !wantsSpecific && opts.loadHistory && !historyLoaded;
    if (!wantsSpecific && !wantsRecent) return;

    let cancelled = false;
    (async () => {
      try {
        const url = wantsSpecific
          ? `/api/ai/chat/history?conversationId=${requestedConvId}`
          : '/api/ai/chat/history';
        const r = await tenantFetch(url, { headers: { 'x-config-id': config.id } });
        if (cancelled) return;
        if (!r.ok) throw new Error('Saved conversation history could not be loaded.');
        const data = (await r.json()) as HistoryResponse;
        if (cancelled) return;
        if (!data.conversation || !Array.isArray(data.messages)) return;
        // Implicit-recent path honors the explicit user "clear" so we
        // don't silently rehydrate a conversation they wiped.
        if (!wantsSpecific && readClearedConversationIds().includes(data.conversation.id)) return;
        const restored: AIChatMessage[] = data.messages.map((m) => ({
          id: String(m.id),
          role: (m.role as 'user' | 'assistant' | 'system'),
          parts: [{ type: 'text' as const, text: m.content }],
        }));
        setConversationId(data.conversation.id);
        setMessages(restored);
      } catch (err) {
        if (!cancelled) setHistoryError(err instanceof Error ? err : new Error('History unavailable.'));
      } finally {
        if (!cancelled) setHistoryLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [opts.loadHistory, requestedConvId, historyLoaded, setMessages, configResolved, config.id]);

  // Never send a previous tenant's in-memory conversation to a new tenant.
  const tenantRef = useRef(config.id);
  useEffect(() => {
    if (tenantRef.current === config.id) return;
    tenantRef.current = config.id;
    void stop();
    setMessages([]);
    setConversationId(null);
    setHistoryLoaded(false);
    setHistoryError(undefined);
    clearError();
  }, [config.id, stop, setMessages, clearError]);

  const sendText = useCallback((text: string) => {
    setHistoryError(undefined);
    if (!configResolved) {
      setHistoryError(new Error('Company context is still loading. Please try again shortly.'));
      return Promise.resolve();
    }
    return sendMessage({ text });
  }, [sendMessage, configResolved]);

  /**
   * Reset the local chat state. By default we ALSO record the current
   * conversation id as "cleared" in localStorage so that
   * `loadHistory: true` consumers (the legacy AIChat surfaces) won't
   * silently re-hydrate the same thread on remount. Sidebar-driven
   * navigation in the full-screen chat passes `rememberCleared: false`
   * — switching threads is not a "clear" action and shouldn't suppress
   * future implicit loads elsewhere.
   */
  const reset = useCallback((opts?: { rememberCleared?: boolean }) => {
    const rememberCleared = opts?.rememberCleared ?? true;
    if (rememberCleared) {
      const currentId = conversationIdRef.current;
      if (typeof currentId === 'number') {
        rememberClearedConversationId(currentId);
      }
    }
    setMessages([]);
    setConversationId(null);
    // Also short-circuit hydration in the *currently mounted* hook instance.
    setHistoryLoaded(true);
    setHistoryError(undefined);
    clearError?.();
  }, [setMessages, clearError]);

  const isLoading = status === 'submitted' || status === 'streaming';

  return {
    messages,
    sendText,
    sendMessage,
    reset,
    stop,
    status,
    isLoading,
    conversationId,
    historyLoaded,
    error: error ?? historyError,
    setMessages,
  };
}
