import { AnimatePresence, motion } from "framer-motion";
import {
  Bot,
  ChevronLeft,
  Loader2,
  Menu,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { MessageParts } from "@/components/agent-first/MessageParts";
import { apiRequest, tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import {
  getMessageText,
  useAIChat,
  type AIChatMessage,
  type AIChatPageContext,
  type AgentCascadeIds,
} from "@/hooks/useAIChat";

type ConversationRow = { id: number; title: string; createdAt: string | null };

export interface FullScreenChatInterceptHelpers {
  setMessages: (
    updater: AIChatMessage[] | ((prev: AIChatMessage[]) => AIChatMessage[]),
  ) => void;
  sendText: (text: string) => Promise<unknown>;
  reset: () => void;
}

export interface FullScreenChatRenderHelpers extends FullScreenChatInterceptHelpers {
  isLoading: boolean;
}

export interface FullScreenChatProps {
  open: boolean;
  onClose: () => void;
  pageContext?: AIChatPageContext;
  /** Suggested-prompt cards for the empty state. Up to 4 are shown. */
  suggestions?: readonly { title: string; subtitle?: string; prompt: string }[];
  interceptSend?: (
    text: string,
    helpers: FullScreenChatInterceptHelpers,
  ) => boolean | Promise<boolean>;
  renderMessageExtras?: (
    message: AIChatMessage,
    helpers: FullScreenChatRenderHelpers,
  ) => ReactNode;
  onAgentCascade?: (cascade: AgentCascadeIds, conversationId: number | null) => void;
  /** Called when the user clicks a markdown link inside an assistant message. */
  onNavigate?: (path: string) => void;
  /** Optional descriptor under the hero greeting (e.g. dataset coverage hint). */
  heroSubtitle?: string;
  /** Optional name shown in the greeting ("Hello, {name}"). */
  heroName?: string;
}

const sidebarKey = ["/api/ai/chat/conversations"] as const;

function formatRelative(iso: string | null): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const diff = Date.now() - t;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}d ago`;
  return new Date(iso).toLocaleDateString();
}

const DEFAULT_SUGGESTIONS = [
  {
    title: "Portfolio health snapshot",
    subtitle: "Overall status, budget burn, top risks",
    prompt: "Give me a portfolio health snapshot — overall status, budget burn, and the top 3 risks.",
  },
  {
    title: "Which projects are at risk?",
    subtitle: "Red / amber projects with reasons",
    prompt: "Which projects are currently RED or AMBER, and what are the main reasons?",
  },
  {
    title: "OKR progress this quarter",
    subtitle: "Key results trending off-target",
    prompt: "Summarize OKR progress this quarter and call out any key results trending off-target.",
  },
  {
    title: "Cross-project dependencies",
    subtitle: "Where are projects blocking each other?",
    prompt: "Show me the most important cross-project dependencies and where projects are blocking each other.",
  },
] as const;

export function FullScreenChat(props: FullScreenChatProps) {
  const {
    open,
    onClose,
    pageContext,
    suggestions,
    interceptSend,
    renderMessageExtras,
    onAgentCascade,
    onNavigate,
    heroSubtitle,
    heroName,
  } = props;

  const qc = useQueryClient();
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const company = useCompanyConfig();
  const companyResolved = useCompanyConfigResolved();
  useEffect(() => setSelectedConvId(null), [company.id]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollAnchorRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  // Element to return focus to when the dialog closes (the launcher button
  // in AskPMChat). Captured at open time so we don't depend on consumer wiring.
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const {
    messages,
    sendText,
    setMessages,
    isLoading,
    conversationId,
    reset,
    stop,
    error,
  } = useAIChat({
    pageContext,
    loadConversationId: selectedConvId,
    loadHistory: false,
    onAgentCascade,
  });

  // Conversation list — refetched whenever the chat opens or after a new
  // conversation is created so the sidebar stays in sync.
  const convsQuery = useQuery<{ conversations: ConversationRow[] }>({
    queryKey: [...sidebarKey, company.id],
    queryFn: async () => {
      const response = await tenantFetch(sidebarKey[0], { headers: { 'x-config-id': company.id } });
      if (!response.ok) throw new Error('Saved conversations could not be loaded.');
      return response.json();
    },
    enabled: open && companyResolved,
    staleTime: 30_000,
  });
  const conversations = convsQuery.data?.conversations ?? [];

  // When the underlying hook learns about a new server-assigned id (the
  // first turn of a brand-new chat), surface it in the sidebar by
  // refetching the list.
  useEffect(() => {
    if (!open) return;
    if (typeof conversationId === "number" && conversationId !== selectedConvId) {
      void qc.invalidateQueries({ queryKey: sidebarKey });
    }
  }, [conversationId, selectedConvId, open, qc]);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isLoading]);

  // Autosize textarea based on content (max 7 rows).
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const max = 7 * 24 + 24;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
  }, [input]);

  // Focus management & body-scroll lock while the dialog is open. Capture
  // the previously-focused element on open and restore it on close so
  // keyboard users land back on the launcher button.
  useEffect(() => {
    if (!open) return;
    previouslyFocusedRef.current = (document.activeElement as HTMLElement) ?? null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Defer focus to next tick so the dialog has mounted.
    const id = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
    return () => {
      window.clearTimeout(id);
      document.body.style.overflow = prevOverflow;
      // Restore focus to the element that opened the dialog (if it
      // still exists in the DOM and is focusable).
      const prev = previouslyFocusedRef.current;
      if (prev && document.body.contains(prev)) {
        try { prev.focus(); } catch { /* noop */ }
      }
    };
  }, [open]);

  // Escape closes the dialog. We attach to document so it works even when
  // focus is inside a child input/textarea.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Simple focus trap — when Tab/Shift+Tab would leave the dialog, wrap
  // around to the other end. Skipped if the dialog has no focusable
  // children (shouldn't happen).
  const onDialogKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab") return;
    const root = dialogRef.current;
    if (!root) return;
    const focusables = Array.from(
      root.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }, []);

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/ai/chat/conversations/${id}`);
    },
    onSuccess: (_, id) => {
      void qc.invalidateQueries({ queryKey: sidebarKey });
      // If the deleted conversation was the one being viewed, reset to a
      // fresh chat so the user isn't stranded on a 404'd thread. Pass
      // rememberCleared:false so we don't poison localStorage for other
      // AIChat consumers.
      if (id === selectedConvId || id === conversationId) {
        setSelectedConvId(null);
        try { stop(); } catch { /* noop */ }
        reset({ rememberCleared: false });
      }
    },
  });

  const helpers: FullScreenChatRenderHelpers = useMemo(
    () => ({ setMessages, sendText, reset: () => reset({ rememberCleared: false }), isLoading }),
    [setMessages, sendText, reset, isLoading],
  );

  const submit = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || isLoading) return;
    setInput("");
    if (interceptSend) {
      const consumed = await interceptSend(text, helpers);
      if (consumed) return;
    }
    await sendText(text);
  };

  // Cancel the in-flight stream (if any) and clear the local view BEFORE
  // switching conversations. Without this, onFinish from the old request
  // could append a stale assistant turn to the new view OR persist to the
  // old conversation. We rely on the AI SDK's stop() to abort the fetch;
  // any late onFinish that still fires will be writing to the old
  // conversationId server-side, which is the correct (old) target row.
  const cancelInFlight = () => {
    if (isLoading) {
      try { stop(); } catch { /* noop */ }
    }
  };

  const startNewChat = () => {
    cancelInFlight();
    setSelectedConvId(null);
    reset({ rememberCleared: false });
    setInput("");
    setMobileSidebarOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const switchConversation = (id: number) => {
    if (id === selectedConvId) {
      setMobileSidebarOpen(false);
      return;
    }
    cancelInFlight();
    reset({ rememberCleared: false });
    setSelectedConvId(id);
    setMobileSidebarOpen(false);
  };

  const cards = (suggestions ?? DEFAULT_SUGGESTIONS).slice(0, 4);
  const showEmpty = messages.length === 0 && !isLoading;
  const greetingName = heroName?.trim();

  // Renders the conversation list — used twice (desktop sidebar + mobile drawer).
  const renderConversationList = () => (
    <>
      <div className="flex items-center justify-between px-3 py-3 border-b border-gray-200">
        <span className="text-sm font-semibold text-gray-700">Chats</span>
        <Button
          size="sm"
          variant="ghost"
          className="h-8 px-2 text-purple-700 hover:bg-purple-100"
          onClick={startNewChat}
          data-testid="button-new-chat"
        >
          <MessageSquarePlus className="h-4 w-4 mr-1" />
          New
        </Button>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {convsQuery.isLoading && (
            <div className="px-3 py-2 text-xs text-gray-500">Loading…</div>
          )}
          {!convsQuery.isLoading && conversations.length === 0 && (
            <div className="px-3 py-2 text-xs text-gray-500">No conversations yet.</div>
          )}
          {conversations.map((c) => {
            const isActive =
              c.id === selectedConvId ||
              (selectedConvId === null && c.id === conversationId);
            return (
              <div
                key={c.id}
                className={`group flex items-center gap-1 rounded-md transition-colors ${
                  isActive ? "bg-purple-100 text-purple-900" : "hover:bg-gray-100 text-gray-700"
                }`}
              >
                <button
                  type="button"
                  className="flex-1 min-w-0 text-left px-2 py-2 text-sm rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                  onClick={() => switchConversation(c.id)}
                  aria-current={isActive ? "true" : undefined}
                  data-testid={`conversation-item-${c.id}`}
                >
                  <div className="truncate font-medium">{c.title}</div>
                  <div className="text-[10px] text-gray-500">
                    {formatRelative(c.createdAt)}
                  </div>
                </button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 mr-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 hover:bg-red-100 hover:text-red-600"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (window.confirm(`Delete "${c.title}"?`)) {
                      deleteMutation.mutate(c.id);
                    }
                  }}
                  aria-label={`Delete conversation ${c.title}`}
                  data-testid={`button-delete-conversation-${c.id}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
      </ScrollArea>
      <div className="border-t border-gray-200 px-3 py-2 text-[10px] text-gray-500">
        Conversations are private to your account.
      </div>
    </>
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="fsc-root"
          ref={dialogRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[60] flex bg-white"
          role="dialog"
          aria-modal="true"
          aria-label="Ask the PM chat"
          onKeyDown={onDialogKeyDown}
          data-testid="fullscreen-chat-root"
        >
          {/* Desktop sidebar */}
          <AnimatePresence initial={false}>
            {sidebarOpen && (
              <motion.aside
                key="fsc-sidebar"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 280, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="hidden md:flex flex-col border-r border-gray-200 bg-gray-50 overflow-hidden"
                data-testid="fullscreen-chat-sidebar"
              >
                {renderConversationList()}
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Mobile sidebar drawer */}
          <AnimatePresence>
            {mobileSidebarOpen && (
              <>
                <motion.div
                  key="mobile-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="md:hidden fixed inset-0 bg-black/40 z-[5]"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-hidden="true"
                />
                <motion.aside
                  key="mobile-sidebar"
                  initial={{ x: -300 }}
                  animate={{ x: 0 }}
                  exit={{ x: -300 }}
                  transition={{ duration: 0.18 }}
                  className="md:hidden absolute left-0 top-0 bottom-0 w-72 bg-gray-50 border-r border-gray-200 flex flex-col z-10 shadow-xl"
                  data-testid="fullscreen-chat-mobile-sidebar"
                >
                  {renderConversationList()}
                </motion.aside>
              </>
            )}
          </AnimatePresence>

          {/* Main column */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Header */}
            <header className="flex items-center justify-between border-b border-gray-200 px-3 py-2 bg-white">
              <div className="flex items-center gap-2">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 hidden md:inline-flex"
                  onClick={() => setSidebarOpen((s) => !s)}
                  aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
                  data-testid="button-toggle-sidebar"
                >
                  {sidebarOpen ? (
                    <PanelLeftClose className="h-4 w-4" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 md:hidden"
                  onClick={() => setMobileSidebarOpen(true)}
                  aria-label="Show conversations"
                  data-testid="button-open-mobile-sidebar"
                >
                  <Menu className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="md:hidden h-8 px-2"
                  onClick={onClose}
                  data-testid="button-back-mobile"
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Back
                </Button>
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-8 w-8 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 flex items-center justify-center">
                    <Bot className="h-4 w-4 text-white" />
                  </div>
                  <div className="leading-tight min-w-0">
                    <div className="text-sm font-semibold text-gray-900 truncate">
                      Ask the PM
                    </div>
                    <div className="text-[10px] text-gray-500 truncate">
                      Grounded in your live portfolio data
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="hidden md:inline-flex h-8"
                  onClick={startNewChat}
                  data-testid="button-new-chat-header"
                >
                  <MessageSquarePlus className="h-4 w-4 mr-1" />
                  New chat
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={onClose}
                  aria-label="Close chat"
                  data-testid="button-close-fullscreen-chat"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </header>

            {/* Messages */}
            <div className="flex-1 overflow-hidden">
              <ScrollArea className="h-full">
                <div className="mx-auto w-full max-w-3xl px-4 md:px-6 py-6">
                  {showEmpty ? (
                    <div
                      className="py-10 md:py-16"
                      data-testid="fullscreen-chat-empty"
                    >
                      <div className="text-center mb-8">
                        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-br from-purple-100 to-indigo-100 mb-4">
                          <Sparkles className="h-7 w-7 text-purple-600" />
                        </div>
                        <h2 className="text-2xl md:text-3xl font-semibold text-gray-900">
                          {greetingName ? `Hello, ${greetingName}.` : "How can I help today?"}
                        </h2>
                        {heroSubtitle && (
                          <p className="mt-2 text-sm text-gray-500 max-w-md mx-auto">
                            {heroSubtitle}
                          </p>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {cards.map((c, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => void submit(c.prompt)}
                            disabled={isLoading}
                            className="text-left rounded-xl border border-gray-200 bg-white px-4 py-3 hover:border-purple-300 hover:bg-purple-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                            data-testid={`suggestion-card-${i}`}
                          >
                            <div className="text-sm font-medium text-gray-900">
                              {c.title}
                            </div>
                            {c.subtitle && (
                              <div className="text-xs text-gray-500 mt-1">
                                {c.subtitle}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {messages.map((message) => {
                        const text = getMessageText(message);
                        const isUser = message.role === "user";
                        return (
                          <motion.div
                            key={message.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex gap-3"
                            data-testid={`message-${message.id}`}
                          >
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                                isUser
                                  ? "bg-gray-200"
                                  : "bg-gradient-to-br from-purple-600 to-indigo-600"
                              }`}
                            >
                              {isUser ? (
                                <User className="h-4 w-4 text-gray-700" />
                              ) : (
                                <Bot className="h-4 w-4 text-white" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0 pt-0.5">
                              <div className="text-xs font-semibold text-gray-500 mb-1">
                                {isUser ? "You" : "Ask the PM"}
                              </div>
                              {isUser ? (
                                <p className="text-sm text-gray-900 whitespace-pre-wrap">
                                  {text}
                                </p>
                              ) : (
                                <div className="prose prose-sm max-w-none text-gray-800">
                                  {/* Render full UIMessage parts so tool calls,
                                      reasoning, and sources are visible — not just
                                      the final text. Falls back gracefully when
                                      `parts` is empty (e.g. hydrated history). */}
                                  {Array.isArray(message.parts) && message.parts.length > 0 ? (
                                    <MessageParts
                                      parts={message.parts}
                                      testIdPrefix={`message-${message.id}`}
                                      onNavigate={onNavigate}
                                    />
                                  ) : (
                                    <MarkdownRenderer
                                      content={text}
                                      onNavigate={onNavigate}
                                    />
                                  )}
                                </div>
                              )}
                              {renderMessageExtras?.(message, helpers)}
                            </div>
                          </motion.div>
                        );
                      })}
                      {isLoading && (
                        <div
                          className="flex gap-3"
                          data-testid="fullscreen-chat-typing"
                        >
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center">
                            <Loader2 className="h-4 w-4 text-white animate-spin" />
                          </div>
                          <div className="flex items-center gap-1 pt-2">
                            <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" />
                            <span
                              className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                              style={{ animationDelay: "0.15s" }}
                            />
                            <span
                              className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                              style={{ animationDelay: "0.3s" }}
                            />
                          </div>
                        </div>
                      )}
                      <div ref={scrollAnchorRef} />
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>

            {/* Composer */}
            <div className="border-t border-gray-200 bg-white">
              <div className="mx-auto w-full max-w-3xl px-4 md:px-6 py-3">
                {error && (
                  <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" data-testid="pm-chat-error">
                    {error.message} You can edit your question and send it again.
                  </div>
                )}
                <p className="mb-2 text-xs text-gray-500" data-testid="pm-chat-evidence-notice">
                  Answers use saved company records, not live external research. Numeric claims are checked before display.
                  Demo inquiries are read-only and are not saved. Proposals require sign-in and separate human approval.
                </p>
                <div className="flex items-end gap-2 rounded-2xl border border-gray-300 bg-white shadow-sm focus-within:border-purple-400 focus-within:ring-1 focus-within:ring-purple-200 p-2">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void submit();
                      }
                    }}
                    placeholder="Send a message…  (Shift + Enter for newline)"
                    disabled={isLoading}
                    aria-label="Message"
                    className="flex-1 resize-none border-0 bg-transparent px-2 py-1.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 disabled:opacity-50"
                    data-testid="fullscreen-chat-input"
                  />
                  {isLoading ? (
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-9 w-9 rounded-xl"
                      onClick={() => { try { stop(); } catch { /* noop */ } }}
                      aria-label="Stop generating"
                      data-testid="fullscreen-chat-stop"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button
                      size="icon"
                      className="h-9 w-9 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:bg-gray-300"
                      onClick={() => void submit()}
                      disabled={!input.trim()}
                      aria-label="Send message"
                      data-testid="fullscreen-chat-send"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <p className="text-[10px] text-gray-400 mt-2 text-center">
                  Answers are AI-generated from live portfolio data. Verify before acting.
                </p>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
