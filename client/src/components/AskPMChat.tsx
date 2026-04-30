import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import {
  MessageCircle,
  Bot,
  Sparkles,
  X,
  Maximize2,
  Minimize2,
  CheckCircle,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useEnrichedProjects } from "@/hooks/useProjects";
import { useLocation } from "wouter";
import { usePageContext, getSuggestedQuestions } from "@/contexts/PageContext";
import {
  parseActionIntent,
  buildScenario,
  dispatchAgentCascade,
  type ActionScenario,
} from "@/lib/agentCascade";
import { interventionEvents } from "@/lib/interventionEvents";
import { useFloatingPanels } from "@/contexts/FloatingPanelContext";
import {
  AIChat,
  type AIChatHandle,
  type AIChatInterceptHelpers,
  type AIChatRenderHelpers,
} from "@/components/AIChat";
import type { AIChatPageContext, AIChatMessage } from "@/hooks/useAIChat";

const ALLOWED_CHAT_PAGE_TYPES: ReadonlyArray<NonNullable<AIChatPageContext["pageType"]>> = [
  "dashboard",
  "division",
  "project",
  "portfolio",
  "segment",
  "other",
];
function toChatPageType(raw?: string): AIChatPageContext["pageType"] {
  if (!raw) return undefined;
  return (ALLOWED_CHAT_PAGE_TYPES as ReadonlyArray<string>).includes(raw)
    ? (raw as AIChatPageContext["pageType"])
    : "other";
}

function makeLocalMessage(role: "user" | "assistant", text: string, idHint?: string): AIChatMessage {
  return {
    id: idHint ?? `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    parts: [{ type: "text", text }],
  };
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
  const [pendingAction, setPendingAction] = useState<{ id: string; scenario: ActionScenario; originalText: string } | null>(null);
  const [chatState, setChatState] = useState({ messageCount: 0, isLoading: false });
  const chatRef = useRef<AIChatHandle>(null);
  // Captures the scenario from the most recent confirm so that when the
  // server's UIMessage metadata returns its agentCascade ids, we can run the
  // existing visual cascade (toasts + simulation events + intervention
  // refresh event) without re-creating any DB rows.
  const lastConfirmedScenarioRef = useRef<ActionScenario | null>(null);

  const suggestedQuestions = getSuggestedQuestions(context);

  const pageContext: AIChatPageContext = {
    pageType: toChatPageType(context.pageType),
    entityId: context.entityId,
    entityName: context.entityName,
    businessUnit: context.businessUnit,
  };

  const handleNavigate = (path: string) => {
    setLocation(path);
    setIsOpen(false);
  };

  const handleConfirmAction = async (helpers: AIChatRenderHelpers) => {
    if (!pendingAction) return;
    const { originalText, scenario } = pendingAction;
    // Stash the scenario so onAgentCascade (fired from the server's UIMessage
    // metadata once intervention + discussion exist) can run the same toast
    // / simulation flow we used to dispatch locally — without re-creating any
    // DB rows on the client.
    lastConfirmedScenarioRef.current = scenario;
    setPendingAction(null);
    // Forward the original action text to the streaming endpoint. The server
    // performs the keyword scan, creates BOTH the intervention and the
    // discussion (with seed messages), persists the user + assistant turns,
    // and ships the cascade ids back via UIMessage metadata.
    await helpers.sendText(`Confirmed. Please proceed with: ${originalText}`);
  };

  const handleAgentCascade = (cascade: { interventionId: string; discussionId: string }) => {
    // Immediate notification refresh for any open Command Center surface —
    // event-only, no extra DB row.
    interventionEvents.emitCreated(cascade.interventionId, {
      title: `PM Chat Action: ${context.entityName ?? "Portfolio"}`,
      status: "pending",
      agentSource: "PM Chat Assistant",
      projectName: context.entityName,
    });
    // Replay the staged toast + simulation cascade so the user sees the same
    // notification stream as before. dispatchAgentCascade does not touch the
    // database — it only fires sonner toasts and simulation events.
    const scenario = lastConfirmedScenarioRef.current;
    lastConfirmedScenarioRef.current = null;
    if (scenario) {
      void dispatchAgentCascade(scenario);
    }
  };

  const handleCancelAction = (helpers: AIChatRenderHelpers) => {
    if (!pendingAction) return;
    helpers.setMessages((prev) => [
      ...prev,
      makeLocalMessage("user", "Cancel"),
      makeLocalMessage("assistant", "Action cancelled. No changes were made."),
    ]);
    setPendingAction(null);
  };

  const interceptSend = (text: string, helpers: AIChatInterceptHelpers): boolean => {
    const actionIntent = parseActionIntent(text, {
      entityName: context.entityName,
      entityId: context.entityId,
    });
    if (!actionIntent) return false;
    const scenario = buildScenario(actionIntent.scenarioType, actionIntent.params);
    if (!scenario) return false;

    const promptId = `assistant-action-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    helpers.setMessages((prev) => [
      ...prev,
      makeLocalMessage("user", text),
      makeLocalMessage(
        "assistant",
        `**Action Detected:** ${scenario.trigger}\n\n${scenario.confirmMessage}\n\n**This will trigger the following agent actions:**\n${scenario.actions.map((a) => `• ${a.icon} ${a.agentName}: ${a.action}`).join("\n")}\n\nWould you like me to proceed?`,
        promptId,
      ),
    ]);
    setPendingAction({ id: promptId, scenario, originalText: text });
    return true;
  };

  const renderMessageExtras = (message: AIChatMessage, helpers: AIChatRenderHelpers) => {
    if (!pendingAction || message.id !== pendingAction.id) return null;
    return (
      <div className="flex gap-2 mt-3 pt-3 border-t border-amber-200">
        <Button
          size="sm"
          className="bg-green-600 hover:bg-green-700 text-white"
          onClick={() => handleConfirmAction(helpers)}
          data-testid="button-confirm-action"
        >
          <CheckCircle className="h-4 w-4 mr-1" />
          Yes, Proceed
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="border-red-300 text-red-600 hover:bg-red-50"
          onClick={() => handleCancelAction(helpers)}
          data-testid="button-cancel-action"
        >
          <AlertCircle className="h-4 w-4 mr-1" />
          Cancel
        </Button>
      </div>
    );
  };

  const handleClear = () => {
    chatRef.current?.reset();
    setPendingAction(null);
  };

  if (!isOpen) {
    return (
      <motion.button
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        whileHover={{ scale: 1.05 }}
        className={`fixed bottom-20 right-4 z-[45] bg-gradient-to-r from-purple-600 to-indigo-600 text-white p-4 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 ${notificationPanelOpen ? "max-md:right-auto max-md:left-4" : ""}`}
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
          ? "inset-4"
          : `bottom-20 right-4 w-[calc(100vw-2rem)] max-w-[420px] h-[min(600px,calc(100vh-6rem))] ${notificationPanelOpen ? "max-md:right-auto max-md:left-4" : ""}`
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
              {chatState.messageCount > 0 && (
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
          <AIChat
            ref={chatRef}
            pageContext={pageContext}
            loadHistory={isOpen}
            interceptSend={interceptSend}
            onAgentCascade={handleAgentCascade}
            renderMessageExtras={renderMessageExtras}
            renderAssistantContent={(text) => (
              <MarkdownRenderer content={text} onNavigate={handleNavigate} />
            )}
            onStateChange={setChatState}
            suggestedQuestions={suggestedQuestions}
            emptyState={(
              <div className="text-center py-6">
                <Sparkles className="h-12 w-12 text-purple-400 mx-auto mb-3" />
                <h3 className="font-semibold text-gray-800 mb-2">Welcome to Ask the PM</h3>
                <p className="text-sm text-gray-600">
                  I have access to all {projects.length} projects in your portfolio. Ask me about
                  dependencies, status, risks, or anything else!
                </p>
              </div>
            )}
            placeholder="Ask about projects, dependencies, risks..."
            className="flex-1 flex flex-col overflow-hidden"
            messageListClassName="flex-1 p-4"
            inputClassName="p-3 border-t bg-gray-50 flex gap-2"
            testIdPrefix="ask-pm"
          />
        </CardContent>
      </Card>
    </motion.div>
  );
}
