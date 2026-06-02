import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { MessageCircle, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  FullScreenChat,
  type FullScreenChatInterceptHelpers,
  type FullScreenChatRenderHelpers,
} from "@/components/FullScreenChat";
import type { AIChatPageContext, AIChatMessage } from "@/hooks/useAIChat";
import { useCompanyConfig } from "@/lib/company-config-context";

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
  const { isDefault } = useCompanyConfig();
  const [pendingAction, setPendingAction] = useState<{
    id: string;
    scenario: ActionScenario;
    originalText: string;
  } | null>(null);
  // Captures the scenario from the most recent confirm so that when the
  // server's UIMessage metadata returns its agentCascade ids, we can run the
  // existing visual cascade (toasts + simulation events + intervention
  // refresh event) without re-creating any DB rows.
  const lastConfirmedScenarioRef = useRef<ActionScenario | null>(null);

  const setIsOpen = (open: boolean) => {
    setIsOpenLocal(open);
    setChatOpen(open);
  };

  // Honor external close (notification panel takes the foreground, etc).
  useEffect(() => {
    if (!chatOpenCtx && isOpen) {
      setIsOpenLocal(false);
    }
  }, [chatOpenCtx]);

  // Only show AskPM chat for white-label tenants, not default demo
  if (isDefault) {
    return null;
  }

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

  const handleConfirmAction = async (helpers: FullScreenChatRenderHelpers) => {
    if (!pendingAction) return;
    const { originalText, scenario } = pendingAction;
    lastConfirmedScenarioRef.current = scenario;
    setPendingAction(null);
    await helpers.sendText(`Confirmed. Please proceed with: ${originalText}`);
  };

  const handleAgentCascade = (cascade: { interventionId: string; discussionId: string }) => {
    interventionEvents.emitCreated(cascade.interventionId, {
      title: `PM Chat Action: ${context.entityName ?? "Portfolio"}`,
      status: "pending",
      agentSource: "PM Chat Assistant",
      projectName: context.entityName,
    });
    const scenario = lastConfirmedScenarioRef.current;
    lastConfirmedScenarioRef.current = null;
    if (scenario) {
      void dispatchAgentCascade(scenario);
    }
  };

  const handleCancelAction = (helpers: FullScreenChatRenderHelpers) => {
    if (!pendingAction) return;
    helpers.setMessages((prev) => [
      ...prev,
      makeLocalMessage("user", "Cancel"),
      makeLocalMessage("assistant", "Action cancelled. No changes were made."),
    ]);
    setPendingAction(null);
  };

  const interceptSend = (text: string, helpers: FullScreenChatInterceptHelpers): boolean => {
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

  const renderMessageExtras = (message: AIChatMessage, helpers: FullScreenChatRenderHelpers) => {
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

  // Map the PageContext-driven suggestion strings into card objects for the
  // full-screen empty state. Falls back to the component's defaults if the
  // page didn't provide any context-specific prompts.
  const suggestionCards = (suggestedQuestions ?? []).slice(0, 4).map((q) => ({
    title: q.length > 60 ? q.slice(0, 57) + "…" : q,
    prompt: q,
  }));

  const heroSubtitle = projects.length > 0
    ? `Ask anything about your ${projects.length} projects, OKRs, KPIs, ARTs and active interventions.`
    : "Ask anything about your portfolio, OKRs, KPIs and active interventions.";

  return (
    <>
      {!isOpen && (
        <motion.button
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          whileHover={{ scale: 1.05 }}
          className={`fixed bottom-20 right-4 z-[45] bg-gradient-to-r from-purple-600 to-indigo-600 text-white p-4 rounded-full shadow-lg hover:shadow-xl transition-all duration-200 ${notificationPanelOpen ? "max-md:right-auto max-md:left-4" : ""}`}
          onClick={() => setIsOpen(true)}
          data-testid="button-open-ask-pm"
          aria-label="Open Ask the PM chat"
        >
          <MessageCircle className="h-6 w-6" />
          <span className="absolute -top-1 -right-1 bg-green-500 text-white text-xs px-1.5 py-0.5 rounded-full">
            AI
          </span>
        </motion.button>
      )}

      <FullScreenChat
        open={isOpen}
        onClose={() => {
          setIsOpen(false);
          setPendingAction(null);
        }}
        pageContext={pageContext}
        suggestions={suggestionCards.length > 0 ? suggestionCards : undefined}
        interceptSend={interceptSend}
        renderMessageExtras={renderMessageExtras}
        onAgentCascade={handleAgentCascade}
        onNavigate={handleNavigate}
        heroSubtitle={heroSubtitle}
      />
    </>
  );
}
