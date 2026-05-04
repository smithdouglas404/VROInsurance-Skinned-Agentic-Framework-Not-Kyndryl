import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Crown, ArrowRight, Target } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import {
  priorityToPillarIndex,
  priorityToOkrIds,
} from '@/lib/ceoPriorityLinks';

interface PillarInput {
  name: string;
  description?: string;
}

interface OkrRow {
  id: string;
  objective: string;
  businessUnitId?: string | null;
  status?: string | null;
  overallProgress?: string | number | null;
}

interface CEOPrioritiesPanelProps {
  ceo: string;
  ceoPriorities: string[];
  pillars: PillarInput[];
  /** Stable hue used to colour each pillar badge; defaults to a curated palette. */
  pillarColors?: string[];
}

const DEFAULT_PILLAR_COLORS = [
  '#0EA5E9', // sky
  '#22C55E', // emerald
  '#A855F7', // violet
  '#F59E0B', // amber
  '#EF4444', // red
  '#14B8A6', // teal
];

/**
 * CEOPrioritiesPanel — renders the CEO's stated agenda as a navigable strategic
 * framework. Each priority shows:
 *
 *   • the pillar it best maps to (keyword-overlap, see ceoPriorityLinks.ts)
 *   • the company Key Initiative OKRs that share keywords with the priority
 *
 * Both mappings are heuristic — the widget surfaces them as "links", never as
 * authoritative tags, so the executive can see the framework without us
 * forging a relationship the CEO never declared.
 */
export function CEOPrioritiesPanel({
  ceo,
  ceoPriorities,
  pillars,
  pillarColors = DEFAULT_PILLAR_COLORS,
}: CEOPrioritiesPanelProps) {
  // Uses the default tenant-aware queryFn from queryClient.ts, which attaches
  // the active x-config-id header so the OKR list is scoped to the same
  // white-label tenant as the rest of the dashboard.
  const { data: okrsResp } = useQuery<{ okrs: OkrRow[] }>({
    queryKey: ['/api/okrs'],
    staleTime: 30000,
  });

  // Restrict to enterprise/company-level OKRs (no businessUnitId) — those are
  // the "Key Initiatives" the priorities map onto. Division OKRs are out of
  // scope for this strategic framework view.
  const keyInitiatives = useMemo<OkrRow[]>(() => {
    const all = okrsResp?.okrs || [];
    return all.filter((o) => !o.businessUnitId);
  }, [okrsResp]);

  const rows = useMemo(() => {
    return ceoPriorities.map((priority) => {
      const pillarIdx = priorityToPillarIndex(priority, pillars);
      const okrIds = priorityToOkrIds(priority, keyInitiatives);
      const okrs = keyInitiatives.filter((o) => okrIds.includes(o.id));
      return { priority, pillarIdx, okrs };
    });
  }, [ceoPriorities, pillars, keyInitiatives]);

  if (!ceoPriorities.length) return null;

  const linkedToPillar = rows.filter((r) => r.pillarIdx >= 0).length;
  const linkedToInitiative = rows.filter((r) => r.okrs.length > 0).length;
  const totalLinks = rows.reduce((sum, r) => sum + r.okrs.length, 0);

  return (
    <AgentWidgetCard
      title="CEO Priorities"
      subtitle={`${ceo || 'CEO'}'s stated agenda — mapped to strategy pillars and Key Initiative OKRs`}
      icon={<Crown className="h-4 w-4 text-amber-600" />}
      testId="card-ceo-priorities"
      badges={
        <>
          <Badge variant="outline" className="text-[10px]">{ceoPriorities.length} priorities</Badge>
          <Badge variant="outline" className="text-[10px]">{linkedToPillar}/{ceoPriorities.length} pillar links</Badge>
          <Badge variant="outline" className="text-[10px]">{linkedToInitiative}/{ceoPriorities.length} OKR links</Badge>
        </>
      }
      commentary={{
        agentName: 'Strategy Agent',
        commentary: keyInitiatives.length === 0
          ? `The CEO has stated ${ceoPriorities.length} priorities but the Key Initiative OKR ladder is empty. Seed the company OKRs to expose the linkage.`
          : `${linkedToPillar} of ${ceoPriorities.length} priorities map to a strategy pillar and ${linkedToInitiative} of ${ceoPriorities.length} have at least one Key Initiative OKR carrying them. ${totalLinks} priority→initiative links surfaced in total — unlinked priorities are candidates for new OKRs at the next planning cycle.`,
        reasoning: 'Pillar and OKR linkage are inferred via keyword overlap between the priority text and (a) each pillar\'s name + description, (b) every enterprise-level OKR objective. Stop-words and short tokens are filtered before overlap. See client/src/lib/ceoPriorityLinks.ts and tests/ceoPriorityLinks.test.ts for the locked behaviour.',
        sources: [
          { label: 'strategic_plan.ceoPriorities', caption: `${ceoPriorities.length} priorities` },
          { label: 'Enterprise OKR ladder', caption: `${keyInitiatives.length} Key Initiatives` },
        ],
        confidence: 0.7,
        compact: true,
      }}
    >
      <div className="space-y-2" data-testid="ceo-priorities-list">
        {rows.map(({ priority, pillarIdx, okrs }, idx) => {
          const pillar = pillarIdx >= 0 ? pillars[pillarIdx] : null;
          const pillarColor = pillarIdx >= 0 ? pillarColors[pillarIdx % pillarColors.length] : '#94A3B8';
          return (
            <div
              key={`${priority}-${idx}`}
              className="border rounded-lg p-3 bg-gradient-to-br from-white to-slate-50 hover:shadow-sm transition-all"
              data-testid={`ceo-priority-${idx}`}
            >
              <div className="flex items-start gap-3">
                <div
                  className="mt-0.5 h-7 w-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0"
                  style={{ background: pillarColor }}
                >
                  {idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-sm text-gray-900" data-testid={`ceo-priority-name-${idx}`}>
                      {priority}
                    </p>
                    {pillar ? (
                      <Badge
                        variant="outline"
                        className="text-[10px] border-0 text-white"
                        style={{ background: pillarColor }}
                        data-testid={`ceo-priority-pillar-${idx}`}
                      >
                        Pillar · {pillar.name}
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="text-[10px] text-gray-500"
                        data-testid={`ceo-priority-pillar-${idx}`}
                      >
                        Cross-cutting
                      </Badge>
                    )}
                  </div>
                  {okrs.length > 0 ? (
                    <div className="mt-2 space-y-1" data-testid={`ceo-priority-okrs-${idx}`}>
                      {okrs.map((o) => (
                        <div
                          key={o.id}
                          className="flex items-start gap-1.5 text-[11px] text-gray-600"
                          data-testid={`ceo-priority-okr-${idx}-${o.id}`}
                        >
                          <ArrowRight className="h-3 w-3 mt-0.5 shrink-0 text-gray-400" />
                          <Target className="h-3 w-3 mt-0.5 shrink-0 text-orange-500" />
                          <span className="line-clamp-2">{o.objective}</span>
                          {o.status ? (
                            <Badge
                              variant="outline"
                              className={`text-[9px] shrink-0 ${
                                o.status === 'ahead'
                                  ? 'text-green-700 border-green-300'
                                  : o.status === 'at-risk'
                                  ? 'text-red-700 border-red-300'
                                  : 'text-blue-700 border-blue-300'
                              }`}
                            >
                              {o.status}
                            </Badge>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p
                      className="mt-1 text-[11px] italic text-gray-400"
                      data-testid={`ceo-priority-no-okrs-${idx}`}
                    >
                      No Key Initiative OKR carries this priority yet.
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </AgentWidgetCard>
  );
}
