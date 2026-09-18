import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Settings2 } from 'lucide-react';
import { DEFAULT_SECTION_WIDGETS, type DashboardSection } from '@shared/dashboardSectionLayouts';
import { useSectionLayout } from '@/hooks/useSectionLayout';
import { getSectionWidgetById, getSectionWidgets } from '@/lib/widgetRegistry';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export interface SectionLayoutControlsProps {
  section: DashboardSection;
}

function orderedChoices(visible: string[], available: string[]): string[] {
  return [...visible.filter((id) => available.includes(id)), ...available.filter((id) => !visible.includes(id))];
}

type SectionLayoutHook = ReturnType<typeof useSectionLayout>;

function SectionLayoutDialog({
  section,
  layout,
}: SectionLayoutControlsProps & { layout: SectionLayoutHook }) {
  const [open, setOpen] = useState(false);
  const [draftOrder, setDraftOrder] = useState<string[]>([]);
  const [draftVisible, setDraftVisible] = useState<Set<string>>(new Set());
  const initialVisible = layout.widgets !== null
    ? layout.widgets
    : layout.defaultWidgets.length > 0
      ? layout.defaultWidgets
      : DEFAULT_SECTION_WIDGETS[section];
  const choices = layout.data
    ? layout.availableWidgets
    : getSectionWidgets(section).map((widget) => widget.id);

  useEffect(() => {
    if (!open) return;
    const visible = layout.data ? initialVisible : DEFAULT_SECTION_WIDGETS[section];
    setDraftOrder(orderedChoices(visible, choices));
    setDraftVisible(new Set(visible));
  }, [open, layout.scopeKey, layout.data]);

  const error = (layout.saveError ?? layout.error) as Error | null;
  const visibleInOrder = useMemo(
    () => draftOrder.filter((id) => draftVisible.has(id)),
    [draftOrder, draftVisible],
  );

  const move = (id: string, direction: -1 | 1) => {
    setDraftOrder((current) => {
      const visible = current.filter((item) => draftVisible.has(item));
      const from = visible.indexOf(id);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= visible.length) return current;
      const swapId = visible[to];
      const next = [...current];
      const a = next.indexOf(id);
      const b = next.indexOf(swapId);
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 text-xs" data-testid={`button-customize-${section}`}>
          <Settings2 className="mr-1.5 h-3.5 w-3.5" />
          Customize
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Customize this section</DialogTitle>
          <DialogDescription>
            Choose which cards appear and arrange their order. Changes appear only after saving.
          </DialogDescription>
        </DialogHeader>

        {layout.isAuthLoading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" /> Checking sign-in…
          </div>
        ) : layout.isAuthenticated && layout.isLoading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" /> Loading layout…
          </div>
        ) : (
          <div className="max-h-[55vh] space-y-2 overflow-y-auto">
            {draftOrder.map((id) => {
              const widget = getSectionWidgetById(section, id);
              if (!widget) return null;
              const checked = draftVisible.has(id);
              const position = visibleInOrder.indexOf(id);
              return (
                <div key={id} className="flex items-center gap-3 rounded-md border p-3">
                  <Checkbox
                    id={`${section}-${id}`}
                    checked={checked}
                    disabled={layout.isSaving || !layout.isAuthenticated}
                    onCheckedChange={(next) => setDraftVisible((current) => {
                      const copy = new Set(current);
                      if (next === true) copy.add(id); else copy.delete(id);
                      return copy;
                    })}
                    aria-label={`Show ${widget.name}`}
                  />
                  <label htmlFor={`${section}-${id}`} className="min-w-0 flex-1 cursor-pointer">
                    <span className="block text-sm font-medium">{widget.name}</span>
                    <span className="block text-xs text-muted-foreground">{widget.description}</span>
                  </label>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" disabled={!layout.isAuthenticated || !checked || position <= 0 || layout.isSaving} onClick={() => move(id, -1)} aria-label={`Move ${widget.name} up`}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" disabled={!layout.isAuthenticated || !checked || position < 0 || position >= visibleInOrder.length - 1 || layout.isSaving} onClick={() => move(id, 1)} aria-label={`Move ${widget.name} down`}>
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {!layout.isAuthLoading && !layout.isAuthenticated && (
          <p className="rounded-md border bg-muted/40 p-3 text-sm">
            This is the available layout. Sign in to create and save a personal view.
          </p>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={layout.isSaving}>Cancel</Button>
          {layout.isAuthenticated && (
            <>
              <Button
                variant="outline"
                disabled={layout.isLoading || layout.isSaving || layout.isError}
                onClick={async () => {
                  try {
                    await layout.reset();
                    setOpen(false);
                  } catch {
                    // The hook exposes the mutation error in the dialog.
                  }
                }}
              >
                Reset to company default
              </Button>
              <Button
                disabled={layout.isLoading || layout.isSaving || layout.isError}
                onClick={async () => {
                  try {
                    await layout.save(visibleInOrder);
                    setOpen(false);
                  } catch {
                    // The hook exposes the mutation error in the dialog.
                  }
                }}
              >
                {layout.isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save my view
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SectionLayoutControls({ section }: SectionLayoutControlsProps) {
  const layout = useSectionLayout(section);
  return <SectionLayoutDialog key={layout.scopeKey} section={section} layout={layout} />;
}

export default SectionLayoutControls;