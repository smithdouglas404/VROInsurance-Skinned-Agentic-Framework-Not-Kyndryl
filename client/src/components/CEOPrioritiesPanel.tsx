import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown, ArrowRight, Target, Pencil, Sparkles, X, Check, Wand2, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import {
  hasExplicitOkrLinks,
  hasExplicitPillar,
  normalizeCeoPriority,
  resolvePriorityOkrIds,
  resolvePriorityPillarIndex,
  type CeoPriority,
  type CeoPriorityTagged,
} from '@/lib/ceoPriorityLinks';
import { useCapabilities } from '@/hooks/use-capabilities';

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
  /** Accepts both legacy strings and tagged objects, mixed in the same array. */
  ceoPriorities: CeoPriority[];
  pillars: PillarInput[];
  /** White-label config id used when persisting tag edits. Required to enable the editor. */
  configId?: string;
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

const PILLAR_UNTAGGED_VALUE = '__untagged__';

/**
 * CEOPrioritiesPanel — renders the CEO's stated agenda as a navigable strategic
 * framework. Each priority shows:
 *
 *   • the pillar it best maps to (explicit tag if the CEO declared one,
 *     otherwise keyword-overlap heuristic — see ceoPriorityLinks.ts)
 *   • the company Key Initiative OKRs that carry it (explicit linkedOkrIds
 *     when set, otherwise keyword overlap)
 *
 * The widget surfaces every link with a small "Tagged" / "Inferred" indicator
 * so the executive can see which links the CEO declared vs which the system
 * guessed. An inline editor (Pencil button) lets a CEO/admin pick a pillar
 * and one or more OKRs per priority and persists the tags back to
 * `strategic_plan.ceoPriorities`.
 */
export function CEOPrioritiesPanel({
  ceo,
  ceoPriorities,
  pillars,
  configId,
  pillarColors = DEFAULT_PILLAR_COLORS,
}: CEOPrioritiesPanelProps) {
  const { canEdit } = useCapabilities();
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
      const normalized = normalizeCeoPriority(priority);
      const pillarLink = resolvePriorityPillarIndex(priority, pillars);
      const okrLink = resolvePriorityOkrIds(priority, keyInitiatives);
      const okrs = keyInitiatives.filter((o) => okrLink.ids.includes(o.id));
      return { priority, normalized, pillarLink, okrLink, okrs };
    });
  }, [ceoPriorities, pillars, keyInitiatives]);

  const [editorOpen, setEditorOpen] = useState(false);

  if (!ceoPriorities.length) return null;

  const linkedToPillar = rows.filter((r) => r.pillarLink.index >= 0).length;
  const linkedToInitiative = rows.filter((r) => r.okrs.length > 0).length;
  const totalLinks = rows.reduce((sum, r) => sum + r.okrs.length, 0);
  const taggedPriorities = rows.filter(
    (r) => hasExplicitPillar(r.priority) || hasExplicitOkrLinks(r.priority),
  ).length;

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
          {taggedPriorities > 0 && (
            <Badge
              variant="outline"
              className="text-[10px] border-emerald-300 text-emerald-700 bg-emerald-50"
              data-testid="badge-ceo-tagged-count"
            >
              {taggedPriorities} CEO-tagged
            </Badge>
          )}
        </>
      }
      actions={configId && canEdit ? (
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-2 text-[11px]"
          onClick={() => setEditorOpen(true)}
          data-testid="button-ceo-priorities-edit"
        >
          <Pencil className="h-3 w-3 mr-1" />
          Tag pillars & OKRs
        </Button>
      ) : undefined}
      commentary={{
        agentName: 'Strategy Agent',
        commentary: keyInitiatives.length === 0
          ? `The CEO has stated ${ceoPriorities.length} priorities but the Key Initiative OKR ladder is empty. Seed the company OKRs to expose the linkage.`
          : `${linkedToPillar} of ${ceoPriorities.length} priorities map to a strategy pillar and ${linkedToInitiative} of ${ceoPriorities.length} have at least one Key Initiative OKR carrying them. ${totalLinks} priority→initiative links surfaced in total — unlinked priorities are candidates for new OKRs at the next planning cycle.${taggedPriorities > 0 ? ` ${taggedPriorities} priorities carry CEO-declared tags (authoritative); the rest fall back to keyword inference.` : ''}`,
        reasoning: 'Pillar and OKR linkage prefers CEO-declared tags (strategic_plan.ceoPriorities[].pillarName / linkedOkrIds) when present, otherwise falls back to keyword overlap between the priority text and (a) each pillar\'s name + description, (b) every enterprise-level OKR objective. Stop-words and short tokens are filtered before overlap. See client/src/lib/ceoPriorityLinks.ts and tests/ceoPriorityLinks.test.ts for the locked behaviour.',
        sources: [
          { label: 'strategic_plan.ceoPriorities', caption: `${ceoPriorities.length} priorities (${taggedPriorities} tagged)` },
          { label: 'Enterprise OKR ladder', caption: `${keyInitiatives.length} Key Initiatives` },
        ],
        confidence: 0.7,
        compact: true,
      }}
    >
      <div className="space-y-2" data-testid="ceo-priorities-list">
        {rows.map(({ priority, normalized, pillarLink, okrLink, okrs }, idx) => {
          const pillar = pillarLink.index >= 0 ? pillars[pillarLink.index] : null;
          const pillarColor = pillarLink.index >= 0 ? pillarColors[pillarLink.index % pillarColors.length] : '#94A3B8';
          const explicitPillar = pillarLink.source === 'explicit';
          const explicitOkrs = okrLink.source === 'explicit';
          return (
            <div
              key={`${normalized.text}-${idx}`}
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
                      {normalized.text}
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
                    ) : explicitPillar ? (
                      <Badge
                        variant="outline"
                        className="text-[10px] text-amber-700 border-amber-300 bg-amber-50"
                        data-testid={`ceo-priority-pillar-${idx}`}
                        title={`CEO tagged pillar "${normalized.pillarName}" but no current pillar matches`}
                      >
                        Pillar · {normalized.pillarName} (missing)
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
                    {explicitPillar && pillar && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[9px] uppercase tracking-wide text-emerald-700"
                        title="CEO declared this pillar tag"
                        data-testid={`ceo-priority-pillar-source-${idx}`}
                      >
                        <Sparkles className="h-2.5 w-2.5" /> tagged
                      </span>
                    )}
                    {!explicitPillar && pillar && (
                      <span
                        className="text-[9px] uppercase tracking-wide text-gray-400"
                        title="Inferred from keyword overlap with the pillar description"
                        data-testid={`ceo-priority-pillar-source-${idx}`}
                      >
                        inferred
                      </span>
                    )}
                  </div>
                  {okrs.length > 0 ? (
                    <div className="mt-2 space-y-1" data-testid={`ceo-priority-okrs-${idx}`}>
                      <div className="text-[9px] uppercase tracking-wide text-gray-400 flex items-center gap-1">
                        {explicitOkrs ? (
                          <>
                            <Sparkles className="h-2.5 w-2.5 text-emerald-700" />
                            <span className="text-emerald-700">CEO-declared OKR links</span>
                          </>
                        ) : (
                          <span>inferred OKR links</span>
                        )}
                      </div>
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
                      {explicitOkrs
                        ? 'CEO-tagged OKRs no longer exist — re-tag to refresh.'
                        : 'No Key Initiative OKR carries this priority yet.'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {configId && canEdit && (
        <CEOPrioritiesEditor
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          configId={configId}
          ceoPriorities={ceoPriorities}
          pillars={pillars}
          okrs={keyInitiatives}
        />
      )}
    </AgentWidgetCard>
  );
}

// ─── Inline editor ────────────────────────────────────────────────────────
// Lets a CEO/admin tag each priority with an authoritative pillar and one or
// more Key Initiative OKRs. Saves to `strategic_plan.ceoPriorities` via the
// PATCH /api/white-label/config/:id endpoint and invalidates the active
// config + OKRs queries so the panel re-renders with the new tags.

/**
 * Subset of the strategic plan blob the editor needs to read/write. We keep
 * it as a `Record<string, unknown>` so we can preserve every other field
 * verbatim during a partial PATCH (name, period, pillars, financialTargets,
 * …) without locking the editor to a frozen contract.
 */
type StrategicPlanRecord = Record<string, unknown> & { ceoPriorities?: CeoPriority[] };

/**
 * Read the strategicPlan field from the active-config response and return a
 * safe object to spread into the next PATCH payload.
 *
 * **Fail-fast** behaviour: if the on-disk strategic plan exists but cannot
 * be parsed (corrupted JSON, wrong type), throw rather than defaulting to
 * `{}`. Defaulting to `{}` would silently wipe `name`, `period`, `pillars`,
 * `financialTargets` etc. on the very next PATCH — a destructive overwrite
 * disguised as a tag edit. Throwing surfaces the corruption to the toast
 * handler so the user knows their save was refused.
 */
export function readStrategicPlan(active: unknown): StrategicPlanRecord {
  if (!active || typeof active !== 'object') return {};
  const raw = (active as { strategicPlan?: unknown }).strategicPlan;
  if (raw === undefined || raw === null || raw === '') return {};
  if (typeof raw === 'string') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(
        'Existing strategic plan is corrupted (invalid JSON) — save refused to avoid overwriting other fields. Please re-run the white-label wizard or fix the config first.',
      );
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(
        'Existing strategic plan has an unexpected shape — save refused to avoid overwriting other fields.',
      );
    }
    return parsed as StrategicPlanRecord;
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as StrategicPlanRecord;
  }
  throw new Error(
    'Existing strategic plan has an unexpected shape — save refused to avoid overwriting other fields.',
  );
}

interface EditorProps {
  open: boolean;
  onClose: () => void;
  configId: string;
  ceoPriorities: CeoPriority[];
  pillars: PillarInput[];
  okrs: OkrRow[];
}

interface PrioritySuggestion {
  priorityIndex: number;
  pillarName: string | null;
  linkedOkrIds: string[];
  source: 'ai' | 'heuristic';
  rationale?: string;
}

interface SuggestResponse {
  suggestions: PrioritySuggestion[];
  provider: 'anthropic' | 'heuristic';
  fallbackReason?: string;
}

/**
 * Per-row marker that records what the auto-suggester proposed and which of
 * those proposals are still in effect (i.e. not yet overridden by the CEO).
 * The dialog uses this to render a "suggested" badge and to power the
 * "Accept all" / per-row Accept button.
 */
interface SuggestionState {
  pillarName: string | null;
  linkedOkrIds: string[];
  /** True until the user edits the pillar select for this row. */
  pillarPending: boolean;
  /** Subset of suggested OKR ids that haven't been toggled off yet. */
  okrPending: Set<string>;
  source: 'ai' | 'heuristic';
  /** One-line rationale from the LLM (empty for the heuristic). */
  rationale?: string;
}

function CEOPrioritiesEditor({ open, onClose, configId, ceoPriorities, pillars, okrs }: EditorProps) {
  const [draft, setDraft] = useState<CeoPriorityTagged[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionState[]>([]);
  const [suggestProvider, setSuggestProvider] = useState<'anthropic' | 'heuristic' | null>(null);
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Reset draft to current props every time the dialog opens — avoids the
  // editor showing stale local edits if the user closed without saving and
  // then re-opened.
  useEffect(() => {
    if (open) {
      setDraft(ceoPriorities.map((p) => normalizeCeoPriority(p)));
      setSuggestions([]);
      setSuggestProvider(null);
      setSuggestError(null);
    }
  }, [open, ceoPriorities]);

  // Fetch AI-suggested tags whenever the dialog opens so the CEO sees
  // pre-filled selections to accept or override. Suggestions are only applied
  // to rows that don't already have an explicit tag — saved CEO choices
  // always win over the auto-suggester.
  const suggestMutation = useMutation({
    mutationFn: async (): Promise<SuggestResponse> => {
      const res = await apiRequest('POST', '/api/ceo-priorities/suggest', {
        priorities: ceoPriorities.map((p) => ({ text: normalizeCeoPriority(p).text })),
        pillars: pillars.map((p) => ({ name: p.name, description: p.description })),
        okrs: okrs.map((o) => ({ id: o.id, objective: o.objective })),
      });
      return res.json();
    },
    onSuccess: (data) => {
      setSuggestProvider(data.provider);
      setSuggestError(data.fallbackReason || null);
      // Build per-row suggestion state and merge any non-conflicting picks
      // into the draft. Rows the CEO has already tagged keep their existing
      // selection; the suggestion state still records what was proposed so
      // the user can opt in via "Accept all" if they want to overwrite.
      const validPillarNames = new Set(pillars.map((p) => p.name));
      const validOkrIds = new Set(okrs.map((o) => o.id));
      const states: SuggestionState[] = ceoPriorities.map((p, idx) => {
        const norm = normalizeCeoPriority(p);
        const s = data.suggestions.find((x) => x.priorityIndex === idx);
        const pillarName = s?.pillarName && validPillarNames.has(s.pillarName) ? s.pillarName : null;
        const linkedOkrIds = (s?.linkedOkrIds || []).filter((id) => validOkrIds.has(id));
        const hasExistingPillar = !!norm.pillarName;
        const hasExistingOkrs = !!(norm.linkedOkrIds && norm.linkedOkrIds.length > 0);
        return {
          pillarName,
          linkedOkrIds,
          pillarPending: !hasExistingPillar && !!pillarName,
          okrPending: hasExistingOkrs ? new Set() : new Set(linkedOkrIds),
          source: s?.source || 'heuristic',
          rationale: s?.rationale,
        };
      });
      setSuggestions(states);
      // Apply pending suggestions into the draft so the selects/checkboxes
      // visually pre-fill. Existing tags are not touched.
      setDraft((prev) => prev.map((row, idx) => {
        const st = states[idx];
        if (!st) return row;
        const next = { ...row };
        if (st.pillarPending) next.pillarName = st.pillarName || undefined;
        if (st.okrPending.size > 0) {
          const merged = new Set([...(row.linkedOkrIds || []), ...st.okrPending]);
          next.linkedOkrIds = Array.from(merged);
        }
        return next;
      }));
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setSuggestError(message);
      setSuggestProvider('heuristic');
    },
  });

  useEffect(() => {
    if (open && ceoPriorities.length > 0 && suggestions.length === 0 && !suggestMutation.isPending) {
      suggestMutation.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const saveMutation = useMutation({
    mutationFn: async (next: CeoPriorityTagged[]) => {
      // Read the active config so we don't blow away other strategicPlan
      // fields (name, period, pillars, financialTargets) when we PATCH the
      // ceoPriorities array.
      const activeRes = await fetch('/api/white-label/active');
      if (!activeRes.ok) throw new Error('Could not load active config');
      const active: unknown = await activeRes.json();
      const plan = readStrategicPlan(active);
      // Drop optional fields when empty so on-disk shape stays minimal — the
      // panel re-derives heuristic links whenever both fields are absent.
      const cleaned: CeoPriority[] = next.map((p) => {
        const text = (p.text || '').trim();
        const pillarName = p.pillarName?.trim();
        const linkedOkrIds = (p.linkedOkrIds || []).filter(Boolean);
        if (!pillarName && linkedOkrIds.length === 0) return text;
        return {
          text,
          ...(pillarName ? { pillarName } : {}),
          ...(linkedOkrIds.length > 0 ? { linkedOkrIds } : {}),
        };
      });
      const nextPlan: StrategicPlanRecord = { ...plan, ceoPriorities: cleaned };
      const res = await apiRequest('PATCH', `/api/white-label/config/${configId}`, {
        strategicPlan: JSON.stringify(nextPlan),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/white-label/active'] });
      queryClient.invalidateQueries({ queryKey: ['/api/okrs'] });
      toast({ title: 'CEO priority tags saved', description: 'Pillar and OKR links updated.' });
      onClose();
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : 'Unknown error';
      toast({
        title: 'Could not save tags',
        description: message,
        variant: 'destructive',
      });
    },
  });

  const togglePillar = (idx: number, value: string) => {
    setDraft((prev) => prev.map((p, i) => (
      i === idx ? { ...p, pillarName: value === PILLAR_UNTAGGED_VALUE ? undefined : value } : p
    )));
    // Any manual change clears the "suggested" badge for this row's pillar.
    setSuggestions((prev) => prev.map((s, i) => (i === idx ? { ...s, pillarPending: false } : s)));
  };

  const toggleOkr = (idx: number, okrId: string) => {
    setDraft((prev) => prev.map((p, i) => {
      if (i !== idx) return p;
      const current = new Set(p.linkedOkrIds || []);
      if (current.has(okrId)) current.delete(okrId);
      else current.add(okrId);
      return { ...p, linkedOkrIds: Array.from(current) };
    }));
    // Toggling an OKR removes its "suggested" badge whether the user is
    // accepting or rejecting it — once they touch it, it's their choice.
    setSuggestions((prev) => prev.map((s, i) => {
      if (i !== idx) return s;
      const next = new Set(s.okrPending);
      next.delete(okrId);
      return { ...s, okrPending: next };
    }));
  };

  const acceptAll = () => {
    if (suggestions.length === 0) return;
    setDraft((prev) => prev.map((row, idx) => {
      const st = suggestions[idx];
      if (!st) return row;
      const next: CeoPriorityTagged = { ...row };
      if (st.pillarName) next.pillarName = st.pillarName;
      if (st.linkedOkrIds.length > 0) {
        const merged = new Set([...(row.linkedOkrIds || []), ...st.linkedOkrIds]);
        next.linkedOkrIds = Array.from(merged);
      }
      return next;
    }));
    // Mark every suggestion as accepted so the "suggested" badges clear.
    setSuggestions((prev) => prev.map((s) => ({
      ...s,
      pillarPending: false,
      okrPending: new Set(),
    })));
  };

  const pendingCount = suggestions.reduce(
    (sum, s) => sum + (s.pillarPending ? 1 : 0) + s.okrPending.size,
    0,
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto" data-testid="dialog-ceo-priorities-editor">
        <DialogHeader>
          <DialogTitle>Tag CEO priorities</DialogTitle>
          <DialogDescription>
            Pick the strategy pillar each priority sits under and the Key Initiative OKRs that
            carry it. Untagged priorities fall back to keyword inference.
          </DialogDescription>
        </DialogHeader>
        {/* AI-suggestion banner: tells the CEO whether the dialog pre-filled
            picks for them, where they came from, and offers a one-click bulk
            accept. The banner only shows once suggestions have arrived (or
            when fetching) so the editor opens cleanly for empty configs. */}
        <div
          className="flex items-center justify-between gap-3 p-2 rounded-md border border-violet-200 bg-violet-50 text-[11px]"
          data-testid="ceo-priorities-suggest-banner"
        >
          <div className="flex items-center gap-2 min-w-0">
            {suggestMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
            ) : (
              <Wand2 className="h-3.5 w-3.5 text-violet-600" />
            )}
            <div className="min-w-0">
              {suggestMutation.isPending ? (
                <span className="text-violet-800">Suggesting pillar &amp; OKR tags…</span>
              ) : suggestProvider === 'anthropic' ? (
                <span className="text-violet-800" data-testid="text-suggest-source">
                  AI proposed {pendingCount} tag{pendingCount === 1 ? '' : 's'} below — review and accept.
                </span>
              ) : suggestProvider === 'heuristic' ? (
                <span className="text-violet-800" data-testid="text-suggest-source">
                  Keyword fallback proposed {pendingCount} tag{pendingCount === 1 ? '' : 's'} below
                  {suggestError ? ` (AI unavailable: ${suggestError})` : ''}.
                </span>
              ) : (
                <span className="text-violet-800">Auto-suggestions will appear here.</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => suggestMutation.mutate()}
              disabled={suggestMutation.isPending || ceoPriorities.length === 0}
              data-testid="button-resuggest"
            >
              {suggestMutation.isPending ? (
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
              ) : (
                <Wand2 className="h-3 w-3 mr-1" />
              )}
              Re-suggest
            </Button>
            <Button
              size="sm"
              className="h-7 px-2 text-[11px] bg-violet-600 hover:bg-violet-700"
              onClick={acceptAll}
              disabled={pendingCount === 0}
              data-testid="button-accept-all-suggestions"
            >
              <Check className="h-3 w-3 mr-1" /> Accept all
            </Button>
          </div>
        </div>
        <div className="space-y-4 py-2">
          {draft.map((priority, idx) => {
            const sugg = suggestions[idx];
            const pillarSuggested = !!(sugg && sugg.pillarPending);
            const okrSuggestedSet = sugg ? sugg.okrPending : new Set<string>();
            return (
            <div
              key={`${priority.text}-${idx}`}
              className="border rounded-lg p-3 space-y-2"
              data-testid={`editor-priority-${idx}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-sm text-gray-900">
                  {idx + 1}. {priority.text || <span className="italic text-gray-400">(blank)</span>}
                </p>
                {sugg?.rationale && (pillarSuggested || okrSuggestedSet.size > 0) && (
                  <span
                    className="text-[10px] italic text-violet-700 line-clamp-1 max-w-[60%]"
                    title={sugg.rationale}
                    data-testid={`text-suggestion-rationale-${idx}`}
                  >
                    {sugg.rationale}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-gray-600 uppercase tracking-wide flex items-center gap-1.5">
                    Pillar
                    {pillarSuggested && (
                      <Badge
                        variant="outline"
                        className="text-[9px] border-violet-300 text-violet-700 bg-violet-50 px-1 py-0"
                        data-testid={`badge-pillar-suggested-${idx}`}
                      >
                        <Wand2 className="h-2 w-2 mr-0.5" /> suggested
                      </Badge>
                    )}
                  </label>
                  <Select
                    value={priority.pillarName || PILLAR_UNTAGGED_VALUE}
                    onValueChange={(v) => togglePillar(idx, v)}
                  >
                    <SelectTrigger
                      className={`mt-1 h-8 text-xs ${pillarSuggested ? 'border-violet-300 bg-violet-50' : ''}`}
                      data-testid={`select-pillar-${idx}`}
                    >
                      <SelectValue placeholder="No pillar tagged" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={PILLAR_UNTAGGED_VALUE}>
                        <span className="italic text-gray-500">No pillar tag (use heuristic)</span>
                      </SelectItem>
                      {pillars.map((p) => (
                        <SelectItem key={p.name} value={p.name}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-gray-600 uppercase tracking-wide flex items-center gap-1.5">
                    Key Initiative OKRs ({(priority.linkedOkrIds || []).length} selected)
                    {okrSuggestedSet.size > 0 && (
                      <Badge
                        variant="outline"
                        className="text-[9px] border-violet-300 text-violet-700 bg-violet-50 px-1 py-0"
                        data-testid={`badge-okrs-suggested-${idx}`}
                      >
                        <Wand2 className="h-2 w-2 mr-0.5" /> {okrSuggestedSet.size} suggested
                      </Badge>
                    )}
                  </label>
                  <div
                    className="mt-1 max-h-40 overflow-y-auto border rounded-md divide-y"
                    data-testid={`okr-list-${idx}`}
                  >
                    {okrs.length === 0 ? (
                      <p className="p-2 text-xs italic text-gray-400">No enterprise OKRs available.</p>
                    ) : (
                      okrs.map((o) => {
                        const selected = (priority.linkedOkrIds || []).includes(o.id);
                        const isSuggested = okrSuggestedSet.has(o.id);
                        return (
                          <button
                            key={o.id}
                            type="button"
                            className={`w-full text-left p-2 text-[11px] flex items-start gap-2 hover:bg-slate-50 ${
                              isSuggested ? 'bg-violet-50' : selected ? 'bg-emerald-50' : ''
                            }`}
                            onClick={() => toggleOkr(idx, o.id)}
                            data-testid={`button-toggle-okr-${idx}-${o.id}`}
                          >
                            <span
                              className={`h-3.5 w-3.5 rounded border mt-0.5 shrink-0 flex items-center justify-center ${
                                selected
                                  ? isSuggested
                                    ? 'bg-violet-600 border-violet-600'
                                    : 'bg-emerald-600 border-emerald-600'
                                  : 'border-gray-300'
                              }`}
                            >
                              {selected && <Check className="h-2.5 w-2.5 text-white" />}
                            </span>
                            <span className="line-clamp-2 flex-1">{o.objective}</span>
                            {isSuggested && (
                              <Wand2
                                className="h-2.5 w-2.5 text-violet-600 mt-0.5 shrink-0"
                                aria-label="Suggested"
                              />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          );})}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={saveMutation.isPending}
            data-testid="button-editor-cancel"
          >
            <X className="h-3.5 w-3.5 mr-1" /> Cancel
          </Button>
          <Button
            onClick={() => saveMutation.mutate(draft)}
            disabled={saveMutation.isPending}
            data-testid="button-editor-save"
          >
            <Check className="h-3.5 w-3.5 mr-1" />
            {saveMutation.isPending ? 'Saving…' : 'Save tags'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
