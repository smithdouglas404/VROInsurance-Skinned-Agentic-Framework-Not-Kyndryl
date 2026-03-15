import { useState, useEffect, useId, ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";

interface CollapsibleSectionProps {
  storageKey: string;
  defaultExpanded?: boolean;
  icon?: ReactNode;
  title: string;
  summary?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  "data-testid"?: string;
}

function getStoredState(key: string, fallback: boolean): boolean {
  try {
    const stored = localStorage.getItem(`collapsible-${key}`);
    if (stored !== null) return stored === "true";
  } catch {}
  return fallback;
}

function setStoredState(key: string, value: boolean) {
  try {
    localStorage.setItem(`collapsible-${key}`, String(value));
  } catch {}
}

export function CollapsibleSection({
  storageKey,
  defaultExpanded = true,
  icon,
  title,
  summary,
  badge,
  children,
  className = "",
  headerClassName = "",
  "data-testid": testId,
}: CollapsibleSectionProps) {
  const [expanded, setExpanded] = useState(() => getStoredState(storageKey, defaultExpanded));
  const regionId = useId();

  useEffect(() => {
    setStoredState(storageKey, expanded);
  }, [storageKey, expanded]);

  return (
    <div className={className} data-testid={testId}>
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-controls={regionId}
        className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-gray-50 border border-gray-200 hover:bg-gray-100 transition-colors cursor-pointer ${headerClassName}`}
        data-testid={testId ? `${testId}-toggle` : undefined}
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon}
          <span className="text-sm font-semibold text-gray-900">{title}</span>
          {badge}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!expanded && summary && (
            <span className="text-xs text-muted-foreground">{summary}</span>
          )}
          <motion.div
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.2 }}
          >
            <ChevronDown className="h-4 w-4 text-gray-500" />
          </motion.div>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id={regionId}
            role="region"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            style={{ overflow: "hidden" }}
          >
            <div className="pt-3">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
