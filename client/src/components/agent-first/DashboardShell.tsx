import { type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { motionTokens, widgetTokens } from '@/lib/designTokens';

export interface DashboardShellProps {
  /** Page title shown in the header. */
  title: string;
  /** Optional subtitle / breadcrumb. */
  subtitle?: ReactNode;
  /** Optional badges or mode toggles aligned with the title. */
  titleSlot?: ReactNode;
  /** Right-aligned actions (buttons, filters, agent status pills). */
  actions?: ReactNode;
  /** Top hero strip — usually the streaming executive insight. */
  hero?: ReactNode;
  /** Main grid content. Caller decides the inner grid (we just paint the canvas). */
  children: ReactNode;
  /** Sidecar shown to the right of the grid (chat, agent activity). Stacks under content on mobile. */
  sidecar?: ReactNode;
  className?: string;
  testId?: string;
}

/**
 * `<DashboardShell>` — agent-first canvas layout.
 *
 * Lightdash-inspired: generous breathing room, restrained typography, motion
 * limited to a quick fade-in. Provides slot-style composition so each
 * dashboard can fill `hero`, `children` (grid) and `sidecar` independently.
 */
export function DashboardShell({
  title,
  subtitle,
  titleSlot,
  actions,
  hero,
  children,
  sidecar,
  className,
  testId = 'dashboard-shell',
}: DashboardShellProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={motionTokens.fadeIn}
      className={cn('w-full space-y-6', className)}
      data-testid={testId}
    >
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1
              className="text-[22px] leading-7 font-semibold text-gray-900 tracking-tight"
              data-testid={`${testId}-title`}
            >
              {title}
            </h1>
            {titleSlot}
          </div>
          {subtitle && (
            <p className="text-sm text-gray-500 mt-1" data-testid={`${testId}-subtitle`}>
              {subtitle}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex items-center gap-2 flex-wrap" data-testid={`${testId}-actions`}>
            {actions}
          </div>
        )}
      </header>

      {hero && (
        <div data-testid={`${testId}-hero`} className="-mt-1">
          {hero}
        </div>
      )}

      <div className={cn('grid gap-6', sidecar ? 'lg:grid-cols-[minmax(0,1fr)_360px]' : 'grid-cols-1')}>
        <div className="min-w-0 space-y-6" data-testid={`${testId}-main`}>
          {children}
        </div>
        {sidecar && (
          <aside className="space-y-4" data-testid={`${testId}-sidecar`}>
            {sidecar}
          </aside>
        )}
      </div>
    </motion.section>
  );
}

/**
 * Row container with consistent spacing between a leading widget and a
 * trailing commentary lane. Used inside `<DashboardShell>` content.
 */
export function DashboardRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('grid gap-4 grid-cols-1 lg:grid-cols-12', className)}>
      {children}
    </div>
  );
}

/**
 * Card primitive used by the new dashboard widgets. Lightweight wrapper that
 * applies the agent-first surface tokens (radius, border, shadow). Use over
 * `<Card>` shadcn primitive when you want consistent agent-first look without
 * pulling the bigger primitive's footer/header constraints.
 */
export function DashboardSurface({
  children,
  className,
  compact = false,
  interactive = false,
  testId,
}: {
  children: ReactNode;
  className?: string;
  compact?: boolean;
  interactive?: boolean;
  testId?: string;
}) {
  return (
    <div
      className={cn(
        'bg-white border rounded-xl transition-shadow',
        interactive && 'cursor-pointer hover:shadow-md',
        className,
      )}
      style={{
        borderColor: widgetTokens.borderColor,
        boxShadow: widgetTokens.shadow,
        padding: compact ? widgetTokens.paddingCompact : widgetTokens.padding,
        borderRadius: widgetTokens.radius,
      }}
      data-testid={testId}
    >
      {children}
    </div>
  );
}

export default DashboardShell;
