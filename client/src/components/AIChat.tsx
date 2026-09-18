import { motion } from "framer-motion";
import { Bot, Loader2, Send, User } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { MessageParts } from "@/components/agent-first/MessageParts";
import {
  useAIChat,
  getMessageText,
  type AIChatMessage,
  type AIChatPageContext,
  type AgentCascadeIds,
  type UseAIChatOptions,
} from "@/hooks/useAIChat";

export interface AIChatInterceptHelpers {
  setMessages: (updater: AIChatMessage[] | ((prev: AIChatMessage[]) => AIChatMessage[])) => void;
  sendText: (text: string) => Promise<unknown>;
  reset: () => void;
}

export interface AIChatRenderHelpers extends AIChatInterceptHelpers {
  isLoading: boolean;
}

export interface AIChatProps {
  pageContext?: AIChatPageContext;
  loadHistory?: boolean;
  suggestedQuestions?: readonly string[];
  emptyState?: ReactNode;
  placeholder?: string;
  className?: string;
  messageListClassName?: string;
  inputClassName?: string;
  testIdPrefix?: string;
  /**
   * Intercept a message before it's sent to the streaming endpoint.
   * Return true to suppress the network call (the caller is responsible
   * for any local message bookkeeping, e.g. confirmation prompts).
   */
  interceptSend?: (text: string, helpers: AIChatInterceptHelpers) => boolean | Promise<boolean>;
  /**
   * Render extra inline content beneath each assistant message — used for
   * action-confirmation Yes/Cancel buttons in the floating PM chat.
   */
  renderMessageExtras?: (message: AIChatMessage, helpers: AIChatRenderHelpers) => ReactNode;
  onAgentCascade?: UseAIChatOptions["onAgentCascade"];
  /** Optional renderer override for the assistant message body. */
  renderAssistantContent?: (text: string, message: AIChatMessage) => ReactNode;
  /** Notified whenever the message count or loading state changes. */
  onStateChange?: (state: { messageCount: number; isLoading: boolean }) => void;
}

export interface AIChatHandle {
  reset: () => void;
  setMessages: AIChatRenderHelpers["setMessages"];
  sendText: AIChatRenderHelpers["sendText"];
}

/**
 * Shared chat surface backed by the Vercel AI SDK + the `useAIChat` hook.
 * Owns the messages list, typing indicator, suggested-question shortcuts,
 * and input row. Each consumer (floating PM chat, Agent Command Center
 * tabs) provides its own surrounding chrome.
 */
export const AIChat = forwardRef<AIChatHandle, AIChatProps>(function AIChat(props, ref) {
  const {
    pageContext,
    loadHistory,
    suggestedQuestions,
    emptyState,
    placeholder = "Ask a question…",
    className,
    messageListClassName,
    inputClassName,
    testIdPrefix = "ai-chat",
    interceptSend,
    renderMessageExtras,
    onAgentCascade,
    renderAssistantContent,
    onStateChange,
  } = props;

  const {
    messages,
    sendText,
    setMessages,
    isLoading,
    reset,
    error,
  } = useAIChat({ pageContext, loadHistory, onAgentCascade });

  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollAnchorRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({ reset, setMessages, sendText }), [reset, setMessages, sendText]);

  useEffect(() => {
    onStateChange?.({ messageCount: messages.length, isLoading });
  }, [messages.length, isLoading, onStateChange]);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isLoading]);

  const helpers: AIChatRenderHelpers = { setMessages, sendText, reset, isLoading };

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

  const showEmpty = messages.length === 0 && !isLoading;

  return (
    <div className={className} data-testid={`${testIdPrefix}-root`}>
      <ScrollArea className={messageListClassName ?? "flex-1 p-4"}>
        {showEmpty ? (
          <div className="space-y-3" data-testid={`${testIdPrefix}-empty`}>
            {emptyState}
            {suggestedQuestions && suggestedQuestions.length > 0 && (
              <div className="space-y-2">
                {suggestedQuestions.map((q, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => submit(q)}
                    className="w-full text-left p-3 text-sm bg-purple-50 hover:bg-purple-100 rounded-lg border border-purple-200 transition-colors"
                    data-testid={`${testIdPrefix}-suggested-${i}`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((message) => {
              const text = getMessageText(message);
              const isUser = message.role === "user";
              return (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}
                  data-testid={`${testIdPrefix}-message-${message.id}`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
                      isUser ? "bg-blue-600" : "bg-gradient-to-r from-purple-600 to-indigo-600"
                    }`}
                  >
                    {isUser ? (
                      <User className="h-4 w-4 text-white" />
                    ) : (
                      <Bot className="h-4 w-4 text-white" />
                    )}
                  </div>
                  <div
                    className={`flex-1 p-3 rounded-xl max-w-[80%] ${
                      isUser
                        ? "bg-blue-600 text-white"
                        : "bg-white border border-gray-200 text-gray-800 shadow-sm"
                    }`}
                  >
                    {isUser ? (
                      <p className="text-sm whitespace-pre-wrap">{text}</p>
                    ) : renderAssistantContent ? (
                      renderAssistantContent(text, message)
                    ) : Array.isArray(message.parts) && message.parts.length > 0 ? (
                      // Render full UIMessage parts (text + tool calls + reasoning
                      // + sources) instead of just the final text. Falls back to
                      // MarkdownRenderer when parts are absent (e.g. hydrated
                      // history rows that only carry plain text).
                      <MessageParts
                        parts={message.parts}
                        testIdPrefix={`${testIdPrefix}-message-${message.id}`}
                      />
                    ) : (
                      <MarkdownRenderer content={text} />
                    )}
                    {renderMessageExtras?.(message, helpers)}
                  </div>
                </motion.div>
              );
            })}
            {isLoading && (
              <div className="flex gap-3" data-testid={`${testIdPrefix}-typing`}>
                <div className="w-9 h-9 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 flex items-center justify-center">
                  <Loader2 className="h-4 w-4 text-white animate-spin" />
                </div>
                <div className="flex items-center gap-1 p-3 rounded-xl bg-white border border-gray-200">
                  <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" />
                  <span
                    className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                    style={{ animationDelay: "0.15s" }}
                  />
                  <span
                    className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                    style={{ animationDelay: "0.3s" }}
                  />
                </div>
              </div>
            )}
            <div ref={scrollAnchorRef} />
          </div>
        )}
      </ScrollArea>
      {error && <div role="alert" className="px-3 py-2 text-sm text-red-700" data-testid={`${testIdPrefix}-error`}>{error.message}</div>}
      <div className={inputClassName ?? "p-3 border-t bg-white flex gap-2"}>
        <Input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={placeholder}
          disabled={isLoading}
          className="flex-1"
          data-testid={`${testIdPrefix}-input`}
        />
        <Button
          onClick={() => void submit()}
          disabled={!input.trim() || isLoading}
          className="bg-purple-600 hover:bg-purple-700"
          data-testid={`${testIdPrefix}-send`}
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
});

export type { AgentCascadeIds, AIChatMessage, AIChatPageContext };
