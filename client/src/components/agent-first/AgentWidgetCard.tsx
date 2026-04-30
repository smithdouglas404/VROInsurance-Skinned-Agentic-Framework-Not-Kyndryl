import { type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { agentColors, motionTokens, widgetTokens } from '@/lib/designTokens';
import { Badge } from '@/components/ui/badge';
import { AgentCommentary, type AgentCommentaryProps } from './AgentCommentary';

export interface AgentWidgetCardProps {
  /** Widget title (e.g. "Portfolio ROI"). */
  title: ReactNode;
  /** Optional sub-line under the title (e.g. "vs. last quarter"). */
  subtitle?: ReactNode;
  /** Optional icon shown in the header. */
  icon?: ReactNode;
  /** Optional badges (e.g. "LIVE", "AI-generated", "Beta"). */
  badges?: ReactNode;
  /** Optional actions in the top-right (refresh, drill-down, more). */
  actions?: ReactNode;
  /** Main widget body — chart, KPI, table, etc. */
  children: ReactNode;
  /**
   * Optional inline agent commentary attached to this widget. Pass a full
   * AgentCommentaryProps shape — the card renders the primitive at the bottom.
   */
  commentary?: AgentCommentaryProps;
  /** Optional footer (sources & citations text, drill-down link, etc.). */
  footer?: ReactNode;
  /** Compact variant tightens padding. */
  compact?: boolean;
  /** Generative variant marks the card with the agent surface. */
  generative?: boolean;
  className?: string;
  testId?: string;
}

/**
 * `<AgentWidgetCard>` — the canonical anatomy for an agent-first widget:
 * header (title + badges + actions), body (chart or content), optional inline
 * `<AgentCommentary>`, optional footer. Designed so every widget across the
 * dashboards looks consistent regardless of whether it's static, streamed, or
 * generative.
 */
export function AgentWidgetCard({
  title,
  subtitle,
  icon,
  badges,
  actions,
  children,
  commentary,
  footer,
  compact = false,
  generative = false,
  className,
  testId = 'widget',
}: AgentWidgetCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={motionTokens.fadeIn}
      className={cn(
        'bg-white border rounded-xl flex flex-col gap-3 transition-shadow',
        'hover:shadow-md',
        className,
      )}
      style={{
        borderColor: generative ? agentColors.border : widgetTokens.borderColor,
        boxShadow: widgetTokens.shadow,
        padding: compact ? widgetTokens.paddingCompact : widgetTokens.padding,
        borderRadius: widgetTokens.radius,
        background: generative
          ? 'linear-gradient(180deg, rgba(99,102,241,0.025) 0%, rgba(255,255,255,1) 35%)'
          : widgetTokens.background,
      }}
      data-testid={testId}
    >
      <header className="flex items-start gap-3">
        {icon && (
          <div
            className="h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{
              background: generative ? agentColors.surface : 'rgba(15, 23, 42, 0.04)',
              color: generative ? agentColors.accent : 'rgb(71, 85, 105)',
            }}
          >
            {icon}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[15px] font-semibold text-gray-900 truncate" data-testid={`${testId}-title`}>
              {title}
            </h3>
            {generative && (
              <Badge
                variant="outline"
                className="text-[10px] font-semibold border-0 px-1.5 py-0.5"
                style={{ background: agentColors.surfaceStrong, color: agentColors.text }}
                data-testid={`${testId}-generative-badge`}
              >
                AI-generated
              </Badge>
            )}
            {badges}
          </div>
          {subtitle && (
            <p className="text-xs text-gray-500 mt-0.5" data-testid={`${testId}-subtitle`}>
              {subtitle}
            </p>
          )}
        </div>
        {actions && <div className="flex items-center gap-1 flex-shrink-0">{actions}</div>}
      </header>

      <div className="min-w-0" data-testid={`${testId}-body`}>{children}</div>

      {commentary && <AgentCommentary {...commentary} testId={`${testId}-commentary`} />}

      {footer && (
        <footer className="pt-2 border-t border-gray-100 text-[11px] text-gray-500" data-testid={`${testId}-footer`}>
          {footer}
        </footer>
      )}
    </motion.div>
  );
}

export default AgentWidgetCard;
