import { useQuery } from "@tanstack/react-query";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Activity, ShieldCheck, DollarSign, Cog, MessageSquare, type LucideIcon } from "lucide-react";
import type { AgentMessage } from "@shared/schema";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";

interface AgentMeta { label: string; bg: string; text: string; ring: string; Icon: LucideIcon }

const AGENT_META: Record<string, AgentMeta> = {
  observability:        { label: "Observability", bg: "bg-cyan-500",     text: "text-cyan-50",   ring: "ring-cyan-200",   Icon: Activity },
  finops:               { label: "FinOps",        bg: "bg-blue-500",     text: "text-blue-50",   ring: "ring-blue-200",   Icon: DollarSign },
  governance:           { label: "Governance",    bg: "bg-purple-500",   text: "text-purple-50", ring: "ring-purple-200", Icon: ShieldCheck },
  planning:             { label: "Planning",      bg: "bg-emerald-500",  text: "text-emerald-50", ring: "ring-emerald-200", Icon: Cog },
};

const INTENT_LABEL: Record<string, string> = {
  observe: "observed", propose: "proposed", ack: "acknowledged",
  decline: "declined", escalate: "escalated", resolve: "resolving",
};

const STANCE_STYLE: Record<string, string> = {
  support:   "bg-emerald-50 text-emerald-700 border-emerald-200",
  object:    "bg-rose-50 text-rose-700 border-rose-200",
  escalate:  "bg-amber-50 text-amber-800 border-amber-200",
  neutral:   "bg-slate-50 text-slate-600 border-slate-200",
};

function meta(agent: string): AgentMeta {
  return AGENT_META[agent] || { label: agent, bg: "bg-slate-500", text: "text-white", ring: "ring-slate-200", Icon: MessageSquare };
}

export function AgentDialoguePanel({ channel, emptyHint }: { channel: string; emptyHint?: string }) {
  const config = useCompanyConfig();
  const configResolved = useCompanyConfigResolved();
  const { data, isLoading } = useQuery<{ messages: AgentMessage[] }>({
    queryKey: ["/api/observability/agent-messages", config.id, channel],
    enabled: configResolved,
    queryFn: async () => {
      const r = await tenantFetch(`/api/observability/agent-messages?channel=${encodeURIComponent(channel)}`, {
        headers: { "x-config-id": config.id },
      });
      if (!r.ok) return { messages: [] };
      return r.json();
    },
    refetchInterval: 4000,
  });

  const messages = data?.messages ?? [];

  return (
    <div className="flex flex-col h-full" data-testid={`agent-dialogue-${channel}`}>
      <div className="px-4 py-2 border-b bg-slate-50 flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-slate-500" />
        <span className="text-sm font-medium text-slate-700">Agent dialogue</span>
        <Badge variant="outline" className="text-[10px] ml-auto">{messages.length} turns</Badge>
      </div>
      <ScrollArea className="flex-1 p-4">
        {isLoading && messages.length === 0 ? (
          <div className="text-sm text-slate-400 italic">Loading…</div>
        ) : messages.length === 0 ? (
          <div className="text-sm text-slate-400 italic" data-testid="dialogue-empty">{emptyHint || "No agent activity on this channel yet."}</div>
        ) : (
          <ul className="space-y-3">
            {messages.map((m) => {
              const fromM = meta(m.fromAgent);
              const toM = m.toAgent ? meta(m.toAgent) : null;
              const FromIcon = fromM.Icon;
              return (
                <li key={m.id} className="flex gap-3" data-testid={`dialogue-msg-${m.id}`}>
                  <div className={`h-8 w-8 rounded-full ${fromM.bg} ring-2 ${fromM.ring} flex items-center justify-center flex-shrink-0`}>
                    <FromIcon className="h-4 w-4 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1 flex-wrap">
                      <span className="font-medium text-slate-700">{fromM.label}</span>
                      <span className="italic">{INTENT_LABEL[m.intent] || m.intent}</span>
                      {toM && (<>
                        <ArrowRight className="h-3 w-3" />
                        <span className="font-medium text-slate-700">{toM.label}</span>
                      </>)}
                      {m.stance && (
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${STANCE_STYLE[m.stance] || STANCE_STYLE.neutral}`}
                          data-testid={`dialogue-stance-${m.id}`}
                        >
                          {m.stance}
                        </span>
                      )}
                      {typeof m.confidence === 'number' && (
                        <span
                          className="text-[10px] text-slate-500 tabular-nums"
                          title="Agent confidence"
                          data-testid={`dialogue-confidence-${m.id}`}
                        >
                          {m.confidence}% conf.
                        </span>
                      )}
                      <span className="text-slate-300">·</span>
                      <span>{m.createdAt ? new Date(m.createdAt as unknown as string).toLocaleTimeString() : ""}</span>
                    </div>
                    <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {renderInline(m.content)}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </ScrollArea>
    </div>
  );
}

function renderInline(text: string) {
  // Simple **bold** rendering, no full markdown.
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => p.startsWith("**") && p.endsWith("**")
    ? <strong key={i}>{p.slice(2, -2)}</strong>
    : <span key={i}>{p}</span>);
}
