import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { experimental_useObject as useObject } from '@ai-sdk/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { Loader2, Pin, PinOff, Save, Pencil, Trash2, GripVertical, X, ArrowUp, ArrowDown, Sparkles, Maximize2, Minimize2, LayoutTemplate, Star, StarOff } from 'lucide-react';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cn } from '@/lib/utils';
import { layoutSpecSchema, type LayoutSpec, type LayoutSection, type ComponentBlock } from './componentSpec';
import {
  moveBlockInSpec,
  moveSectionInSpec,
  removeBlockInSpec,
  removeSectionInSpec,
  resizeBlockInSpec,
} from './layoutSpecMutations';
import { renderAgentBlock } from './AgentSurface';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, tenantStreamRequestOptions } from '@/lib/queryClient';
import { useCompanyConfig, useCompanyConfigResolved } from '@/lib/company-config-context';

/**
 * `<LayoutSurface>` — the multi-WIDGET sibling of `<AgentSurface>`. Renders
 * a `LayoutSpec` either streamed live from `/api/agent/layout` (compose
 * mode) or hydrated from a saved `dashboard_layouts` row (saved mode).
 *
 * In compose mode, the user can save the streamed layout. In saved mode,
 * the user can rename / pin / unpin / reorder / remove sections, and edits
 * persist via PATCH /api/layouts/:id.
 */

export interface LayoutSurfaceProps {
  /**
   * Compose mode: pass a prompt, optionally context (mode/focus), and an
   * optional `templateId` pointing at one of the user's own saved layouts.
   * When set, the server reads that layout and instructs the model to
   * preserve its section structure (titles, ids, ordering) so the user
   * gets back something that looks like their template, refilled with
   * fresh data.
   */
  compose?: {
    prompt: string;
    context?: { mode?: 'vro' | 'pmo'; focus?: string; configId?: string };
    templateId?: string;
  };
  /** Saved mode: pass a hydrated layout record. */
  saved?: {
    id: string;
    name: string;
    spec: LayoutSpec;
    pinned: boolean;
    isDefaultTemplate?: boolean;
  };
  className?: string;
}

function deltaSpec(object: unknown): LayoutSpec | null {
  // useObject yields a deep-partial; we coerce to "renderable enough" rather
  // than re-validating mid-stream so users see blocks fade in incrementally.
  if (!object || typeof object !== 'object') return null;
  const o = object as Partial<LayoutSpec>;
  if (!o.sections || !Array.isArray(o.sections) || o.sections.length === 0) return null;
  const sections = o.sections.filter(Boolean).map((s, i) => ({
    id: s?.id ?? `s-${i}`,
    title: s?.title ?? '',
    blocks: (s?.blocks ?? []).filter(Boolean) as ComponentBlock[],
    width: (s?.width ?? 'full') as 'full' | 'half',
  }));
  return {
    title: o.title ?? '',
    subtitle: o.subtitle,
    intent: o.intent ?? '',
    sections,
    commentary: o.commentary,
    confidence: o.confidence,
    sources: o.sources,
  };
}

function SectionCard({
  section,
  index,
  total,
  editable,
  onMove,
  onRemove,
  onRename,
  onMoveBlock,
  onRemoveBlock,
  onResizeBlock,
}: {
  section: LayoutSection;
  index: number;
  total: number;
  editable: boolean;
  onMove?: (from: number, to: number) => void;
  onRemove?: (index: number) => void;
  onRename?: (index: number, title: string) => void;
  onMoveBlock?: (sectionIdx: number, blockFrom: number, blockTo: number) => void;
  onRemoveBlock?: (sectionIdx: number, blockIdx: number) => void;
  onResizeBlock?: (sectionIdx: number, blockIdx: number, colSpan: 1 | 2) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.title);
  useEffect(() => setDraft(section.title), [section.title]);

  // useSortable is only meaningful inside a SortableContext (i.e. editable
  // mode). We still call it unconditionally so the hooks order is stable;
  // when not editable the wrapper just becomes a no-op (identity transform).
  const sortable = useSortable({ id: section.id, disabled: !editable });
  const dragStyle: React.CSSProperties = {
    transform: CSS.Transform.toString(sortable.transform),
    transition: sortable.transition,
    zIndex: sortable.isDragging ? 10 : undefined,
  };

  return (
    <motion.section
      layout
      ref={editable ? sortable.setNodeRef : undefined}
      style={editable ? dragStyle : undefined}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'rounded-xl border border-slate-200 bg-slate-50/40 p-4',
        section.width === 'half' ? 'lg:col-span-1' : 'lg:col-span-2',
        sortable.isDragging && 'opacity-70 shadow-lg ring-2 ring-[var(--color-brand-primary,#6366F1)]/40',
      )}
      data-testid={`layout-section-${section.id}`}
    >
      <header className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          {editable && (
            <button
              type="button"
              ref={sortable.setActivatorNodeRef}
              {...sortable.listeners}
              {...sortable.attributes}
              className={cn(
                'flex items-center justify-center h-6 w-5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors shrink-0',
                sortable.isDragging ? 'cursor-grabbing' : 'cursor-grab',
              )}
              aria-label={`Drag section "${section.title || 'Untitled section'}" to reorder`}
              title="Drag to reorder section"
              data-testid={`drag-handle-section-${section.id}`}
            >
              <GripVertical className="h-4 w-4" />
            </button>
          )}
          {editing ? (
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => {
                onRename?.(index, draft.trim() || section.title);
                setEditing(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onRename?.(index, draft.trim() || section.title);
                  setEditing(false);
                }
                if (e.key === 'Escape') {
                  setDraft(section.title);
                  setEditing(false);
                }
              }}
              className="h-7 text-sm w-72"
              autoFocus
              data-testid={`input-section-rename-${section.id}`}
            />
          ) : (
            <h3 className="text-sm font-semibold text-slate-800 truncate" data-testid={`text-section-title-${section.id}`}>
              {section.title || <span className="text-slate-400 italic">Untitled section</span>}
            </h3>
          )}
        </div>
        {editable && (
          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-500 hover:text-slate-700"
              onClick={() => setEditing(true)}
              data-testid={`button-section-rename-${section.id}`}
              title="Rename section"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-500 hover:text-slate-700 disabled:opacity-30"
              disabled={index === 0}
              onClick={() => onMove?.(index, index - 1)}
              data-testid={`button-section-up-${section.id}`}
              title="Move up"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-500 hover:text-slate-700 disabled:opacity-30"
              disabled={index === total - 1}
              onClick={() => onMove?.(index, index + 1)}
              data-testid={`button-section-down-${section.id}`}
              title="Move down"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
              onClick={() => onRemove?.(index)}
              data-testid={`button-section-remove-${section.id}`}
              title="Remove section"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </header>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 auto-rows-min">
        {section.blocks.map((b, i) => {
          const blockTotal = section.blocks.length;
          const inner = renderAgentBlock(b, i);
          const layout = (b as { layout?: { colSpan?: 1 | 2; rowSpan?: 1 | 2 } }).layout;
          const colSpanClass = layout?.colSpan === 2 ? 'sm:col-span-2' : 'sm:col-span-1';
          const rowSpanClass = layout?.rowSpan === 2 ? 'sm:row-span-2' : '';
          if (!editable) return <div key={i} className={cn(colSpanClass, rowSpanClass)}>{inner}</div>;
          const isWide = layout?.colSpan === 2;
          return (
            <div
              key={i}
              className={cn(
                'group relative rounded-md border border-transparent hover:border-slate-200 transition-colors',
                colSpanClass,
                rowSpanClass,
              )}
              data-testid={`layout-block-${section.id}-${i}`}
            >
              {inner}
              <div className="absolute top-1 right-1 hidden group-hover:flex items-center gap-0.5 rounded bg-white/90 backdrop-blur-sm border border-slate-200 shadow-sm p-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-slate-500 hover:text-slate-700"
                  onClick={() => onResizeBlock?.(index, i, isWide ? 1 : 2)}
                  data-testid={`button-block-resize-${section.id}-${i}`}
                  title={isWide ? 'Make widget narrow (1 column)' : 'Make widget wide (2 columns)'}
                  aria-label={isWide ? 'Make widget narrow' : 'Make widget wide'}
                >
                  {isWide ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-slate-500 hover:text-slate-700 disabled:opacity-30"
                  disabled={i === 0}
                  onClick={() => onMoveBlock?.(index, i, i - 1)}
                  data-testid={`button-block-up-${section.id}-${i}`}
                  title="Move widget up"
                  aria-label="Move widget up"
                >
                  <ArrowUp className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-slate-500 hover:text-slate-700 disabled:opacity-30"
                  disabled={i === blockTotal - 1}
                  onClick={() => onMoveBlock?.(index, i, i + 1)}
                  data-testid={`button-block-down-${section.id}-${i}`}
                  title="Move widget down"
                  aria-label="Move widget down"
                >
                  <ArrowDown className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-rose-500 hover:text-rose-700"
                  onClick={() => onRemoveBlock?.(index, i)}
                  data-testid={`button-block-remove-${section.id}-${i}`}
                  title="Remove widget"
                  aria-label="Remove widget"
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}

export function LayoutSurface({ compose, saved, className }: LayoutSurfaceProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const company = useCompanyConfig();
  const isConfigResolved = useCompanyConfigResolved();
  const requestConfigId = compose?.context?.configId || company.id;

  // Compose mode owns its own working spec via useObject; saved mode owns
  // an in-memory editable copy that persists via PATCH on each change.
  const composeStream = useObject({
    api: '/api/agent/layout',
    schema: layoutSpecSchema,
    id: `layout-surface:${requestConfigId}`,
    ...tenantStreamRequestOptions(requestConfigId),
  });

  const isComposeMode = !!compose;
  const isSavedMode = !!saved;

  useEffect(() => {
    if (compose && isConfigResolved) {
      composeStream.submit({
        prompt: compose.prompt,
        context: compose.context,
        templateId: compose.templateId,
      });
    }
    return () => {
      if (compose) composeStream.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compose?.prompt, compose?.context?.mode, compose?.context?.focus, compose?.context?.configId, compose?.templateId, isConfigResolved, requestConfigId]);

  const [working, setWorking] = useState<LayoutSpec | null>(saved?.spec ?? null);
  // Unlike useObject's tenant-keyed SWR state, `working` is local. Clear it
  // before paint when a compose target changes so the previous tenant's
  // completed layout cannot flash while the new stream starts.
  useLayoutEffect(() => {
    if (isComposeMode) setWorking(null);
  }, [isComposeMode, requestConfigId, compose?.prompt, compose?.templateId]);

  // Hydrate working spec when streaming completes / saved record swaps in.
  useEffect(() => {
    if (saved) setWorking(saved.spec);
  }, [saved?.id, saved?.spec]);
  useEffect(() => {
    if (!isComposeMode) return;
    const next = deltaSpec(composeStream.object);
    if (next) setWorking(next);
  }, [isComposeMode, composeStream.object]);

  const isStreaming = isComposeMode && composeStream.isLoading;
  const error = isComposeMode ? composeStream.error : null;

  // Save the streamed compose result as a new layout row.
  const [saveName, setSaveName] = useState('');
  const saveMutation = useMutation({
    mutationFn: async (opts: { pinned: boolean }) => {
      if (!working) throw new Error('Nothing to save yet.');
      const trimmed = saveName.trim() || working.title || 'Untitled dashboard';
      const res = await apiRequest('POST', '/api/layouts', {
        name: trimmed,
        spec: working,
        pinned: opts.pinned,
      });
      return (await res.json()) as { layout: { id: string; name: string; pinned: boolean } };
    },
    onSuccess: (data) => {
      toast({
        title: data.layout.pinned ? 'Dashboard saved & pinned' : 'Dashboard saved',
        description: data.layout.pinned
          ? `"${data.layout.name}" is pinned to your sidebar.`
          : `"${data.layout.name}" is now in My Dashboards.`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/layouts'] });
      queryClient.invalidateQueries({ queryKey: ['/api/layouts/default'] });
      // Hop to the persisted view so the user sees their saved version.
      window.location.assign(`/dashboard/composed/${data.layout.id}`);
    },
    onError: (err: any) => {
      toast({ title: 'Save failed', description: err?.message ?? 'Unknown error', variant: 'destructive' });
    },
  });

  // Persist edits to a saved layout (rename, pin, spec mutation).
  const patchMutation = useMutation({
    mutationFn: async (patch: {
      name?: string;
      spec?: LayoutSpec;
      pinned?: boolean;
      isDefaultTemplate?: boolean;
    }) => {
      if (!saved) throw new Error('Not in saved mode.');
      const res = await apiRequest('PATCH', `/api/layouts/${saved.id}`, patch);
      return (await res.json()) as {
        layout: {
          id: string;
          name: string;
          pinned: boolean;
          isDefaultTemplate: boolean;
          spec: LayoutSpec;
        };
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/layouts'] });
      queryClient.invalidateQueries({ queryKey: ['/api/layouts', saved?.id] });
    },
    onError: (err: any) => {
      toast({ title: 'Update failed', description: err?.message ?? 'Unknown error', variant: 'destructive' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!saved) throw new Error('Not in saved mode.');
      await apiRequest('DELETE', `/api/layouts/${saved.id}`);
    },
    onSuccess: () => {
      toast({ title: 'Dashboard removed' });
      queryClient.invalidateQueries({ queryKey: ['/api/layouts'] });
      queryClient.invalidateQueries({ queryKey: ['/api/layouts/default'] });
      window.location.assign('/command-center');
    },
    onError: (err: any) => {
      toast({ title: 'Delete failed', description: err?.message ?? 'Unknown error', variant: 'destructive' });
    },
  });

  // ---- Section editing helpers (saved mode only) -----------------------
  const editable = isSavedMode;

  const sections = useMemo<LayoutSection[]>(() => {
    return (working?.sections ?? []) as LayoutSection[];
  }, [working]);

  const moveSection = (from: number, to: number) => {
    if (!working) return;
    if (to < 0 || to >= sections.length) return;
    const updated = moveSectionInSpec(working, from, to);
    setWorking(updated);
    if (saved) patchMutation.mutate({ spec: updated });
  };

  const removeSection = (idx: number) => {
    if (!working) return;
    if (sections.length <= 1) {
      toast({
        title: 'Cannot remove the last section',
        description: 'A dashboard needs at least one section. Use "Delete dashboard" to remove it entirely.',
        variant: 'destructive',
      });
      return;
    }
    const updated = removeSectionInSpec(working, idx);
    setWorking(updated);
    if (saved) patchMutation.mutate({ spec: updated });
  };

  const moveBlock = (sectionIdx: number, from: number, to: number) => {
    if (!working) return;
    const target = sections[sectionIdx];
    if (!target) return;
    if (to < 0 || to >= target.blocks.length) return;
    const updated = moveBlockInSpec(working, sectionIdx, from, to);
    setWorking(updated);
    if (saved) patchMutation.mutate({ spec: updated });
  };

  const removeBlock = (sectionIdx: number, blockIdx: number) => {
    if (!working) return;
    const target = sections[sectionIdx];
    if (!target) return;
    if (target.blocks.length <= 1) {
      toast({
        title: 'Cannot remove the last widget in a section',
        description: 'Remove the whole section instead, or add another widget first.',
        variant: 'destructive',
      });
      return;
    }
    const updated = removeBlockInSpec(working, sectionIdx, blockIdx);
    setWorking(updated);
    if (saved) patchMutation.mutate({ spec: updated });
  };

  const resizeBlock = (sectionIdx: number, blockIdx: number, colSpan: 1 | 2) => {
    if (!working) return;
    const updated = resizeBlockInSpec(working, sectionIdx, blockIdx, { colSpan });
    setWorking(updated);
    if (saved) patchMutation.mutate({ spec: updated });
  };

  const renameLayout = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || !saved || trimmed === saved.name) return;
    setWorking((w) => (w ? { ...w, title: trimmed } : w));
    patchMutation.mutate({ name: trimmed });
  };

  const renameSection = (idx: number, title: string) => {
    if (!working) return;
    const next = sections.slice();
    next[idx] = { ...next[idx], title };
    const updated = { ...working, sections: next };
    setWorking(updated);
    if (saved) patchMutation.mutate({ spec: updated });
  };

  const togglePin = () => {
    if (!saved) return;
    patchMutation.mutate({ pinned: !saved.pinned });
  };

  const toggleDefaultTemplate = () => {
    if (!saved) return;
    const next = !saved.isDefaultTemplate;
    patchMutation.mutate(
      { isDefaultTemplate: next },
      {
        onSuccess: () => {
          toast({
            title: next ? 'Set as default template' : 'Default template cleared',
            description: next
              ? `New compose calls without an explicit template will start from "${saved.name}".`
              : `New compose calls will start from a blank slate again.`,
          });
          queryClient.invalidateQueries({ queryKey: ['/api/layouts/default'] });
        },
      },
    );
  };

  const defaultLookupEnabled = isComposeMode && !compose?.templateId;
  const defaultTemplateQuery = useQuery<{ layout: { id: string; name: string } | null }>({
    queryKey: ['/api/layouts/default'],
    queryFn: async () => {
      const res = await fetch('/api/layouts/default', { credentials: 'include' });
      if (!res.ok) throw new Error(`Failed to load default template (${res.status})`);
      return await res.json();
    },
    enabled: defaultLookupEnabled,
    staleTime: 30_000,
  });
  const defaultTemplateInUse = defaultLookupEnabled ? defaultTemplateQuery.data?.layout ?? null : null;

  // ---- Drag & drop sensors --------------------------------------------
  // Pointer activation distance prevents the drag from firing on accidental
  // clicks of the grip handle (so titles/buttons next to it stay clickable).
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const sectionIds = useMemo(() => sections.map((s) => s.id), [sections]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = sectionIds.indexOf(String(active.id));
    const to = sectionIds.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    moveSection(from, to);
  };

  // "Use as template" — pre-seed a fresh compose call with the current
  // saved layout's section structure. We hand off to the existing compose
  // route (`/dashboard/composed/new`) with `templateId` in the query string;
  // the server then reads the template via storage and instructs the model
  // to preserve recurring section names.
  const useAsTemplate = () => {
    if (!saved) return;
    const defaultPrompt = working?.intent || `New dashboard based on "${saved.name}"`;
    const next = window.prompt(
      `Compose a new dashboard using "${saved.name}" as a template.\n\nDescribe what the new dashboard should focus on:`,
      defaultPrompt,
    );
    if (next == null) return;
    const trimmed = next.trim();
    if (!trimmed) return;
    const params = new URLSearchParams({
      prompt: trimmed,
      templateId: saved.id,
    });
    navigate(`/dashboard/composed/new?${params.toString()}`);
  };

  // ---- Render ----------------------------------------------------------

  return (
    <div className={cn('w-full space-y-4', className)} data-testid="layout-surface">
      <header className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--color-brand-primary,#6366F1)]" />
            <h2 className="text-lg font-semibold text-slate-900" data-testid="text-layout-title">
              {working?.title || (isStreaming ? 'Composing dashboard…' : 'Untitled dashboard')}
            </h2>
            {saved?.pinned && (
              <span className="text-[10px] uppercase tracking-wide rounded px-1.5 py-0.5 border bg-amber-50 text-amber-700 border-amber-200">
                Pinned
              </span>
            )}
            {saved?.isDefaultTemplate && (
              <span
                className="text-[10px] uppercase tracking-wide rounded px-1.5 py-0.5 border bg-indigo-50 text-indigo-700 border-indigo-200 inline-flex items-center gap-1"
                data-testid="badge-default-template"
                title="Compose calls without an explicit template start from this layout."
              >
                <Star className="h-3 w-3 fill-current" />
                Default
              </span>
            )}
            {isStreaming && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />}
          </div>
          {(working?.subtitle || working?.intent) && (
            <p className="text-sm text-slate-500 mt-0.5" data-testid="text-layout-intent">
              {working?.subtitle ?? working?.intent}
            </p>
          )}
          {defaultTemplateInUse && (
            <p
              className="text-xs text-indigo-700 mt-1 inline-flex items-center gap-1"
              data-testid="text-default-template-hint"
            >
              <Star className="h-3 w-3 fill-current" />
              <span>
                Using your default template{' '}
                <span className="font-medium">"{defaultTemplateInUse.name}"</span> as the structural starting point.
              </span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isComposeMode && working && working.sections.length > 0 && (
            <>
              <Input
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder={working.title || 'Name this dashboard'}
                className="h-9 w-56"
                disabled={saveMutation.isPending}
                data-testid="input-layout-name"
              />
              <Button
                variant="outline"
                onClick={() => saveMutation.mutate({ pinned: false })}
                disabled={saveMutation.isPending || isStreaming}
                data-testid="button-save-layout"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Save className="h-4 w-4 mr-1.5" />
                )}
                Save
              </Button>
              <Button
                onClick={() => saveMutation.mutate({ pinned: true })}
                disabled={saveMutation.isPending || isStreaming}
                data-testid="button-save-pin-layout"
                className="bg-[var(--color-brand-primary,#6366F1)] hover:opacity-90"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Pin className="h-4 w-4 mr-1.5" />
                )}
                Save & pin
              </Button>
            </>
          )}
          {isSavedMode && (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  const next = window.prompt('Rename this dashboard:', saved?.name ?? '');
                  if (next != null) renameLayout(next);
                }}
                disabled={patchMutation.isPending}
                data-testid="button-rename-layout"
              >
                <Pencil className="h-4 w-4 mr-1.5" />
                Rename
              </Button>
              <Button
                variant="outline"
                onClick={togglePin}
                disabled={patchMutation.isPending}
                data-testid="button-toggle-pin"
              >
                {saved?.pinned ? <PinOff className="h-4 w-4 mr-1.5" /> : <Pin className="h-4 w-4 mr-1.5" />}
                {saved?.pinned ? 'Unpin' : 'Pin to sidebar'}
              </Button>
              <Button
                variant={saved?.isDefaultTemplate ? 'default' : 'outline'}
                onClick={toggleDefaultTemplate}
                disabled={patchMutation.isPending}
                data-testid="button-toggle-default-template"
                title={
                  saved?.isDefaultTemplate
                    ? 'Stop using this layout as the default template for new compose calls.'
                    : 'Make this layout the default template for new compose calls without an explicit template.'
                }
                className={
                  saved?.isDefaultTemplate
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600'
                    : undefined
                }
              >
                {saved?.isDefaultTemplate ? (
                  <StarOff className="h-4 w-4 mr-1.5" />
                ) : (
                  <Star className="h-4 w-4 mr-1.5" />
                )}
                {saved?.isDefaultTemplate ? 'Clear default' : 'Set as default template'}
              </Button>
              <Button
                variant="outline"
                onClick={useAsTemplate}
                disabled={patchMutation.isPending}
                data-testid="button-use-as-template"
                title="Compose a new dashboard using this layout as a template"
              >
                <LayoutTemplate className="h-4 w-4 mr-1.5" />
                Use as template
              </Button>
              <Button
                variant="outline"
                className="text-rose-600 hover:text-rose-700"
                onClick={() => {
                  if (confirm('Delete this saved dashboard? This cannot be undone.')) deleteMutation.mutate();
                }}
                disabled={deleteMutation.isPending}
                data-testid="button-delete-layout"
              >
                <Trash2 className="h-4 w-4 mr-1.5" />
                Delete
              </Button>
            </>
          )}
        </div>
      </header>

      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" data-testid="layout-surface-error">
          <div className="font-medium">Failed to compose dashboard.</div>
          <div className="text-xs opacity-80 mt-0.5">{(error as Error)?.message ?? String(error)}</div>
        </div>
      )}

      {isStreaming && sections.length === 0 && (
        <div className="flex items-center gap-2 text-sm text-slate-600" data-testid="layout-surface-loading">
          <Loader2 className="h-4 w-4 animate-spin" />
          The agent is composing your dashboard…
        </div>
      )}

      {!isStreaming && !error && sections.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500" data-testid="layout-surface-empty">
          The agent didn't return any sections for this prompt.
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={sectionIds} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="layout-surface-grid">
            {sections.map((section, i) => (
              <SectionCard
                key={section.id ?? i}
                section={section}
                index={i}
                total={sections.length}
                editable={editable}
                onMove={editable ? moveSection : undefined}
                onRemove={editable ? removeSection : undefined}
                onRename={editable ? renameSection : undefined}
                onMoveBlock={editable ? moveBlock : undefined}
                onRemoveBlock={editable ? removeBlock : undefined}
                onResizeBlock={editable ? resizeBlock : undefined}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {working?.commentary && (
        <div className="text-xs text-slate-600 italic" data-testid="layout-surface-commentary">
          {working.commentary}
        </div>
      )}
    </div>
  );
}
