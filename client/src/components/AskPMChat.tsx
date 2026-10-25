import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { MessageCircle } from "lucide-react";
import { useEnrichedProjects } from "@/hooks/useProjects";
import { useLocation, useSearch } from "wouter";
import { usePageContext, getSuggestedQuestions } from "@/contexts/PageContext";
import { useFloatingPanels } from "@/contexts/FloatingPanelContext";
import { FullScreenChat } from "@/components/FullScreenChat";
import type { AIChatPageContext } from "@/hooks/useAIChat";
import { useCompanyConfig } from "@/lib/company-config-context";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { valueOfficeContext } from "@/lib/valueOfficeContext";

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

export function AskPMChat() {
  const [pathname, setLocation] = useLocation();
  const search = useSearch();
  const { context } = usePageContext();
  const { data: projects = [] } = useEnrichedProjects();
  const { notificationPanelOpen, chatOpen: chatOpenCtx, setChatOpen } = useFloatingPanels();
  const [isOpen, setIsOpenLocal] = useState(false);
  const { isDefault, id: configId } = useCompanyConfig();
  const isValueOffice = configId === ALLIANZ_VRO_CONFIG_ID;
  const workspace = valueOfficeContext(pathname, search);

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

  const suggestedQuestions = isValueOffice ? workspace.questions : getSuggestedQuestions(context);

  const pageContext: AIChatPageContext = {
    pageType: toChatPageType(context.pageType),
    entityId: context.entityId,
    entityName: isValueOffice ? workspace.name : context.entityName,
    businessUnit: context.businessUnit,
  };

  const handleNavigate = (path: string) => {
    setLocation(path);
    setIsOpen(false);
  };

  // Map the PageContext-driven suggestion strings into card objects for the
  // full-screen empty state. Falls back to the component's defaults if the
  // page didn't provide any context-specific prompts.
  const suggestionCards = (suggestedQuestions ?? []).slice(0, 4).map((q) => ({
    title: q.length > 60 ? q.slice(0, 57) + "…" : q,
    prompt: q,
  }));

  const heroSubtitle = isValueOffice ? `${workspace.focus} Review recommendations against linked evidence; approvals remain human decisions.` : projects.length > 0
    ? `Ask anything about your ${projects.length} projects, OKRs, KPIs, ARTs and active interventions.`
    : "Ask anything about your portfolio, OKRs, KPIs and active interventions.";

  return (
    <>
      {!isOpen && (
        <motion.button
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          whileHover={{ scale: 1.05 }}
          className={`fixed bottom-20 right-4 z-[45] text-white shadow-lg hover:shadow-xl transition-all duration-200 ${isValueOffice ? "bg-[#1769d4] px-4 py-3 rounded-xl flex items-center gap-2" : "bg-gradient-to-r from-purple-600 to-indigo-600 p-4 rounded-full"} ${notificationPanelOpen ? "max-md:right-auto max-md:left-4" : ""}`}
          onClick={() => setIsOpen(true)}
          data-testid="button-open-ask-pm"
          aria-label={isValueOffice ? `Ask about ${workspace.name}` : "Open Ask the PM chat"}
        >
          <MessageCircle className="h-6 w-6" />
          {isValueOffice ? <span className="text-sm font-semibold">Ask {workspace.name}</span> : <span className="absolute -top-1 -right-1 bg-green-500 text-white text-xs px-1.5 py-0.5 rounded-full">
            AI
          </span>}
        </motion.button>
      )}

      <FullScreenChat
        open={isOpen}
        onClose={() => {
          setIsOpen(false);
        }}
        pageContext={pageContext}
        suggestions={suggestionCards.length > 0 ? suggestionCards : undefined}
        onNavigate={handleNavigate}
        heroSubtitle={heroSubtitle}
      />
    </>
  );
}
