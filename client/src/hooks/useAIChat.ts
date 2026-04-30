import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { useEffect, useRef, useState, useCallback } from 'react';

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

export interface UseAIChatOptions {
  pageContext?: AIChatPageContext;
  /** Hydrate the most recent legacy chat session from /api/chat/sessions on first mount. */
  loadHistory?: boolean;
  /** Fired when the server attaches an agentCascade to the assistant message metadata. */
  onAgentCascade?: (cascade: AgentCascadeIds, sessionId: string) => void;
}

interface AssistantMetadata {
  sessionId?: string;
  agentCascade?: AgentCascadeIds | null;
}

export function getMessageText(message: UIMessage): string {
  if (!message?.parts) return '';
  return message.parts
    .filter((p: any) => p && p.type === 'text' && typeof p.text === 'string')
    .map((p: any) => p.text)
    .join('');
}

export function useAIChat(opts: UseAIChatOptions = {}) {
  const [sessionId, setSessionId] = useState<string>(() => `session-${Date.now()}`);
  // Always start unloaded so consumers that mount with loadHistory=false and
  // later flip it to true (e.g. a popover opening) still trigger hydration.
  const [historyLoaded, setHistoryLoaded] = useState<boolean>(false);

  // Refs so the stable transport / chat callbacks always see the latest values.
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;
  const pageContextRef = useRef(opts.pageContext);
  pageContextRef.current = opts.pageContext;
  const onCascadeRef = useRef(opts.onAgentCascade);
  onCascadeRef.current = opts.onAgentCascade;

  const [transport] = useState(() => new DefaultChatTransport({
    api: '/api/ai/chat',
    prepareSendMessagesRequest: ({ messages, body }) => ({
      body: {
        messages,
        sessionId: sessionIdRef.current,
        pageContext: pageContextRef.current,
        ...(body || {}),
      },
    }),
  }));

  const { messages, sendMessage, status, setMessages, error, stop, clearError } = useChat({
    transport,
    onFinish: ({ message }) => {
      const meta = (message as any).metadata as AssistantMetadata | undefined;
      if (meta?.sessionId && meta.sessionId !== sessionIdRef.current) {
        setSessionId(meta.sessionId);
      }
      if (meta?.agentCascade) {
        onCascadeRef.current?.(meta.agentCascade, meta.sessionId ?? sessionIdRef.current);
      }
    },
  });

  // Lazy-hydrate the most recent prior session so users see past conversations.
  // We re-use the legacy chat_messages endpoints since the new streaming endpoint
  // also writes to that table.
  useEffect(() => {
    if (historyLoaded || !opts.loadHistory) return;
    let cancelled = false;
    (async () => {
      try {
        const sessRes = await fetch('/api/chat/sessions?limit=1');
        if (!sessRes.ok) return;
        const sessions = await sessRes.json();
        if (cancelled || !Array.isArray(sessions) || sessions.length === 0) return;
        const prevSid = sessions[0].sessionId as string;
        const msgRes = await fetch(`/api/chat/messages/${prevSid}?limit=50`);
        if (!msgRes.ok || cancelled) return;
        const dbMessages = await msgRes.json();
        if (!Array.isArray(dbMessages) || dbMessages.length === 0) return;
        const restored: UIMessage[] = dbMessages.map((m: any) => ({
          id: m.id,
          role: m.role as 'user' | 'assistant' | 'system',
          parts: [{ type: 'text', text: m.content }],
        }));
        setSessionId(prevSid);
        setMessages(restored);
      } catch (err) {
        console.warn('[useAIChat] Failed to load chat history:', err);
      } finally {
        if (!cancelled) setHistoryLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [opts.loadHistory, historyLoaded, setMessages]);

  const sendText = useCallback((text: string) => {
    return sendMessage({ text });
  }, [sendMessage]);

  const reset = useCallback(() => {
    setMessages([]);
    setSessionId(`session-${Date.now()}`);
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
    sessionId,
    historyLoaded,
    error,
    setMessages,
  };
}
