import { Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { DashboardSurface } from '@/components/agent-first/DashboardShell';
import { InterventionDecisionCard } from '@/components/InterventionDecisionCard';
import { usePendingInterventions } from '@/hooks/usePendingInterventions';

interface HitlAccordionProps {
  /** Agent name as expected by `/api/interventions?agent=` (e.g. "FinOps"). */
  agent: string;
  /** Optional click handler to drill into a project from a decision card. */
  onNavigateToProject?: (projectId: string) => void;
  /** Max interventions to show. Default 8. */
  limit?: number;
}

/**
 * `<HitlAccordion>` — per-tab Human-in-the-Loop panel.
 *
 * Collapsed by default. Surfaces the SAME pending interventions as the
 * persistent `PendingInterventionsSidecar` for this agent domain, but tucked
 * into a collapsible section inside the page content so each tab has its
 * related HITL queue inline. Shares data + approve/dismiss via
 * `usePendingInterventions`.
 */
export function HitlAccordion({ agent, onNavigateToProject, limit = 8 }: HitlAccordionProps) {
  const { interventions, total, pendingId, approve, dismiss, isDefault } = usePendingInterventions(agent, limit);

  // Only for white-label tenants, not the default demo.
  if (isDefault) {
    return null;
  }

  const count = total;

  return (
    <DashboardSurface compact testId={`hitl-accordion-${agent.toLowerCase()}`}>
      <Accordion type="single" collapsible className="w-full">
        <AccordionItem value="hitl" className="border-b-0">
          <AccordionTrigger className="py-1 hover:no-underline" data-testid={`hitl-trigger-${agent.toLowerCase()}`}>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-amber-600" />
              <span className="text-sm font-semibold text-gray-900">Human in the Loop</span>
              <span className="text-xs text-gray-500">— {agent} decisions</span>
              <Badge
                variant="outline"
                className="text-[10px] border-0 bg-amber-100 text-amber-700"
                data-testid={`hitl-count-${agent.toLowerCase()}`}
              >
                {count} awaiting approval
              </Badge>
            </div>
          </AccordionTrigger>
          <AccordionContent>
            <div className="space-y-3 pt-2">
              {count === 0 && (
                <div className="text-xs text-gray-500 text-center py-4 border border-dashed rounded-md">
                  No actions awaiting your approval. {agent} will surface recommendations here when action is needed.
                </div>
              )}
              {interventions.map((iv) => (
                <InterventionDecisionCard
                  key={iv.id}
                  iv={iv}
                  agent={agent}
                  pendingId={pendingId}
                  onApprove={approve}
                  onDismiss={dismiss}
                  onNavigateToProject={onNavigateToProject}
                />
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </DashboardSurface>
  );
}

export default HitlAccordion;
