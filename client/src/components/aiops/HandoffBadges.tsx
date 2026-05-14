// Task #29 / #31 — Per-signal handoff badges. Each AIOps signal carries
// `triggeredAgentActions` with pre-computed deep-links to the specific
// recommendation queued in the named agent's backlog. Click jumps straight
// to the action, not the agent landing page.
//
// Extracted to a shared component so the AIOps page, FinOps embedded card,
// and Planning embedded card all render the exact same badges.

import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import type { AiopsTriggeredAgentAction } from "@shared/schema";

type SpecializedAgent = { id: string; label: string; href: string };

export const AGENT_REGISTRY: Record<string, SpecializedAgent> = {
  pmo:      { id: 'pmo',      label: 'PMO Agent',                href: '/dashboard/pmo' },
  tmo:      { id: 'tmo',      label: 'TMO Agent',                href: '/dashboard/tmo' },
  finops:   { id: 'finops',   label: 'FinOps Agent',             href: '/dashboard/finops' },
  okr:      { id: 'okr',      label: 'OKR Agent',                href: '/dashboard/okr' },
  vro:      { id: 'vro',      label: 'VRO Agent',                href: '/vro-framework' },
  ocm:      { id: 'ocm',      label: 'OCM Agent',                href: '/dashboard/ocm' },
  gov:      { id: 'gov',      label: 'Governance Agent',         href: '/dashboard/governance' },
  planning: { id: 'planning', label: 'Strategic Planning Agent', href: '/dashboard/planning' },
  risk:     { id: 'risk',     label: 'Risk Agent',               href: '/dashboard/risk' },
};

export function HandoffBadges({ actions }: { actions: AiopsTriggeredAgentAction[] | undefined }) {
  if (!actions || actions.length === 0) return null;
  return (
    <TooltipProvider>
      <div className="flex flex-wrap items-center gap-1 mt-1.5" data-testid="handoff-badges">
        <span className="text-[9px] uppercase tracking-wide text-slate-400">Handoffs:</span>
        {actions.map(a => {
          const agent = AGENT_REGISTRY[a.agentId];
          if (!agent) return null;
          return (
            <Tooltip key={a.actionId}>
              <TooltipTrigger asChild>
                <Link
                  href={a.href}
                  onClick={(e) => e.stopPropagation()}
                  className="text-[9px] px-1.5 py-0.5 rounded border border-[var(--color-brand-primary)]/30 bg-[var(--color-brand-primary)]/5 hover:bg-[var(--color-brand-primary)] hover:text-white text-[var(--color-brand-primary)] font-medium inline-flex items-center gap-0.5"
                  data-testid={`handoff-${a.agentId}-${a.actionId}`}
                >
                  {agent.label.replace(' Agent', '')} <ArrowUpRight className="h-2.5 w-2.5" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs">{a.label}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </TooltipProvider>
  );
}
