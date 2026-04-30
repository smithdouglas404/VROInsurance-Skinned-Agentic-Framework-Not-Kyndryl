import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import {
  MessageCircle,
  Send,
  Bot,
  User,
  Loader2,
  Sparkles,
  X,
  Maximize2,
  Minimize2,
  CheckCircle,
  AlertCircle,
  RotateCcw
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useEnrichedProjects } from "@/hooks/useProjects";
import { useLocation } from "wouter";
import { usePageContext, getSuggestedQuestions } from "@/contexts/PageContext";
import { parseActionIntent, buildScenario, dispatchAgentCascade, type ActionScenario } from "@/lib/agentCascade";
import { emitAgentIntervention } from "@/lib/commandCenterBridge";
import { useFloatingPanels } from "@/contexts/FloatingPanelContext";
import { useAIChat, getMessageText, type AIChatPageContext } from "@/hooks/useAIChat";
import type { UIMessage } from "ai";

// PageContext from the app may carry pageType values our chat endpoint
// doesn't model (e.g. 'overview', 'tool', 'framework'). Coerce them to
// 'other' so the server-side Zod schema accepts the request.
const ALLOWED_CHAT_PAGE_TYPES: ReadonlyArray<NonNullable<AIChatPageContext['pageType']>> =
  ['dashboard', 'division', 'project', 'portfolio', 'segment', 'other'];
function toChatPageType(raw?: string): AIChatPageContext['pageType'] {
  if (!raw) return undefined;
  return (ALLOWED_CHAT_PAGE_TYPES as ReadonlyArray<string>).includes(raw)
    ? (raw as AIChatPageContext['pageType'])
    : 'other';
}

// We tag client-only confirmation messages with a metadata flag so the
// renderer can show the Yes/Cancel buttons. These messages are appended
// directly to the useChat state and never hit the streaming endpoint.
interface ActionMetadata {
  actionScenario?: ActionScenario;
}

export function AskPMChat() {
  const [, setLocation] = useLocation();
  const { context } = usePageContext();
  const { data: projects = [] } = useEnrichedProjects();
  const { notificationPanelOpen, chatOpen: chatOpenCtx, setChatOpen } = useFloatingPanels();
  const [isOpen, setIsOpenLocal] = useState(false);
  const setIsOpen = (open: boolean) => {
    setIsOpenLocal(open);
    setChatOpen(open);
  };

  useEffect(() => {
    if (!chatOpenCtx && isOpen) {
      setIsOpenLocal(false);
    }
  }, [chatOpenCtx]);

  const [isExpanded, setIsExpanded] = useState(false);
  const [pendingAction, setPendingAction] = useState<ActionScenario | null>(null);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const suggestedQuestions = getSuggestedQuestions(context);

  const { messages, sendText, setMessages, isLoading, reset } = useAIChat({
    pageContext: {
      pageType: toChatPageType(context.pageType),
      entityId: context.entityId,
      entityName: context.entityName,
      businessUnit: context.businessUnit,
    },
    loadHistory: isOpen,
  });

  const appendLocalMessage = (role: 'user' | 'assistant', text: string, metadata?: ActionMetadata) => {
    const msg: UIMessage = {
      id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      role,
      parts: [{ type: 'text', text }],
      ...(metadata ? { metadata: metadata as any } : {}),
    };
    setMessages(prev => [...prev, msg]);
  };

  const handleNavigate = (path: string) => {
    setLocation(path);
    setIsOpen(false);
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    appendLocalMessage('user', 'Yes, confirm');
    appendLocalMessage(
      'assistant',
      `Executing: ${pendingAction.trigger}...\n\nWatch the notifications as agents coordinate the changes.`
    );

    await emitAgentIntervention({
      type: 'resource',
      severity: 'medium',
      title: `PM Chat Action: ${pendingAction.trigger}`,
      description: `User confirmed action via PM Chat: "${pendingAction.trigger}". Agent cascade initiated.`,
      projectId: context.entityId || 'portfolio-wide',
      projectName: context.entityName || 'Portfolio',
      confidence: 100,
      suggestedAction: pendingAction.confirmMessage,
      impact: 'Action confirmed and executed via PM Chat interface.',
      agentSource: 'PM Chat'
    });

    await dispatchAgentCascade(pendingAction);

    appendLocalMessage(
      'assistant',
      `All agent actions completed successfully. The changes have been applied and all stakeholders have been notified.`
    );
    setPendingAction(null);
  };

  const handleCancelAction = () => {
    if (!pendingAction) return;
    appendLocalMessage('user', 'Cancel');
    appendLocalMessage('assistant', 'Action cancelled. No changes were made.');
    setPendingAction(null);
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  const handleSend = async (question?: string) => {
    const messageText = question || input.trim();
    if (!messageText || isLoading) return;

    const actionIntent = parseActionIntent(messageText, { entityName: context.entityName, entityId: context.entityId });
    if (actionIntent) {
      const scenario = buildScenario(actionIntent.scenarioType, actionIntent.params);
      if (scenario) {
        appendLocalMessage('user', messageText);
        appendLocalMessage(
          'assistant',
          `**Action Detected:** ${scenario.trigger}\n\n${scenario.confirmMessage}\n\n**This will trigger the following agent actions:**\n${scenario.actions.map(a => `• ${a.icon} ${a.agentName}: ${a.action}`).join('\n')}\n\nWould you like me to proceed?`,
          { actionScenario: scenario }
        );
        setPendingAction(scenario);
        setInput("");
        return;
      }
    }

    setInput("");
    sendText(messageText);
  };

  const handleClear = () => {
    reset();
    setPendingAction(null);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!isOpen) {
    return (
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        whileHover={{ scale: 1.05 }}
        className={`fixed bottom-20 right-4 z-[45] bg-gradient-to-r from-purple-600 to-indigo-600 text-white p-4 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 ${notificationPanelOpen ? 'max-md:right-auto max-md:left-4' : ''}`}
        onClick={() => setIsOpen(true)}
        data-testid="button-open-ask-pm"
      >
        <MessageCircle className="h-6 w-6" />
        <span className="absolute -top-1 -right-1 bg-green-500 text-white text-xs px-1.5 py-0.5 rounded-full">
          AI
        </span>
      </motion.button>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className={`fixed z-50 ${
        isExpanded
          ? 'inset-4'
          : `bottom-20 right-4 w-[calc(100vw-2rem)] max-w-[420px] h-[min(600px,calc(100vh-6rem))] ${notificationPanelOpen ? 'max-md:right-auto max-md:left-4' : ''}`
      } transition-all duration-300`}
    >
      <Card className="h-full flex flex-col shadow-2xl border-purple-200">
        <CardHeader className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-t-lg py-3 px-4">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Bot className="h-5 w-5" />
              Ask the PM
              <Badge variant="secondary" className="bg-white/20 text-white text-xs">
                AI Powered
              </Badge>
            </CardTitle>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-white hover:bg-white/20"
                  onClick={handleClear}
                  title="Clear conversation"
                  data-testid="button-clear-ask-pm"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-white hover:bg-white/20"
                onClick={() => setIsExpanded(!isExpanded)}
                data-testid="button-toggle-expand"
                aria-label={isExpanded ? "Minimize chat" : "Maximize chat"}
              >
                {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-white hover:bg-white/20"
                onClick={() => setIsOpen(false)}
                data-testid="button-close-ask-pm"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
          <ScrollArea className="flex-1 p-4" ref={scrollRef}>
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="text-center py-6">
                  <Sparkles className="h-12 w-12 text-purple-400 mx-auto mb-3" />
                  <h3 className="font-semibold text-gray-800 mb-2">Welcome to Ask the PM</h3>
                  <p className="text-sm text-gray-600">
                    I have access to all {projects.length} projects in your portfolio.
                    Ask me about dependencies, status, risks, or anything else!
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-gray-500 uppercase">Suggested Questions</p>
                  {suggestedQuestions.map((q, idx) => (
                    <button
                      key={idx}
                      className="w-full text-left p-3 text-sm bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors border border-purple-200"
                      onClick={() => handleSend(q)}
                      data-testid={`suggested-question-${idx}`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map(message => {
                  const text = getMessageText(message);
                  const meta = (message as any).metadata as ActionMetadata | undefined;
                  const actionScenario = meta?.actionScenario;
                  return (
                    <motion.div
                      key={message.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex gap-3 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
                      data-testid={`message-${message.role}-${message.id}`}
                    >
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                        message.role === 'user'
                          ? 'bg-blue-600'
                          : 'bg-gradient-to-r from-purple-600 to-indigo-600'
                      }`}>
                        {message.role === 'user'
                          ? <User className="h-4 w-4 text-white" />
                          : <Bot className="h-4 w-4 text-white" />
                        }
                      </div>
                      <div className={`flex-1 p-3 rounded-lg ${
                        message.role === 'user'
                          ? 'bg-blue-600 text-white'
                          : actionScenario
                            ? 'bg-amber-50 border-2 border-amber-300 text-gray-800 shadow-sm'
                            : 'bg-white border border-gray-200 text-gray-800 shadow-sm'
                      }`}>
                        {message.role === 'assistant' ? (
                          <MarkdownRenderer content={text} onNavigate={handleNavigate} />
                        ) : (
                          <div className="text-sm">{text}</div>
                        )}
                        {actionScenario && pendingAction && (
                          <div className="flex gap-2 mt-3 pt-3 border-t border-amber-200">
                            <Button
                              size="sm"
                              className="bg-green-600 hover:bg-green-700 text-white"
                              onClick={handleConfirmAction}
                              data-testid="button-confirm-action"
                            >
                              <CheckCircle className="h-4 w-4 mr-1" />
                              Yes, Proceed
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-red-300 text-red-600 hover:bg-red-50"
                              onClick={handleCancelAction}
                              data-testid="button-cancel-action"
                            >
                              <AlertCircle className="h-4 w-4 mr-1" />
                              Cancel
                            </Button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
                {isLoading && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex gap-3"
                    data-testid="ask-pm-loading"
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 flex items-center justify-center">
                      <Loader2 className="h-4 w-4 text-white animate-spin" />
                    </div>
                    <div className="flex-1 p-3 rounded-lg bg-gray-100">
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analyzing portfolio data...
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>
            )}
          </ScrollArea>

          <div className="p-4 border-t bg-gray-50">
            {messages.length > 0 && !isLoading && (
              <Button
                variant="outline"
                size="sm"
                className="w-full mb-2 text-purple-600 border-purple-200 hover:bg-purple-50"
                onClick={handleClear}
                data-testid="button-new-chat"
              >
                <RotateCcw className="h-3 w-3 mr-2" />
                New Chat
              </Button>
            )}
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Ask about projects, dependencies, risks..."
                className="flex-1"
                disabled={isLoading}
                data-testid="input-ask-pm"
              />
              <Button
                onClick={() => handleSend()}
                disabled={!input.trim() || isLoading}
                className="bg-purple-600 hover:bg-purple-700"
                data-testid="button-send-ask-pm"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
