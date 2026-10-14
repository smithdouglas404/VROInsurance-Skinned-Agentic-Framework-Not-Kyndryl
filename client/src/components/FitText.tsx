import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

interface FitTextProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Largest font size in px the text is allowed to render at. */
  maxFontSize?: number;
  /** Smallest font size in px before the text is allowed to clip. */
  minFontSize?: number;
  "data-testid"?: string;
}

/**
 * Shared-size coordination. When several FitText instances are wrapped in a
 * FitTextGroup, each one measures the size at which IT fits, reports it, and the
 * group renders every member at the SMALLEST of those sizes — so a strip of KPI
 * tiles all show their value at one uniform size (the largest size at which the
 * widest value still fits) instead of each shrinking independently.
 */
type FitTextGroupCtx = {
  report: (id: string, size: number) => void;
  unreport: (id: string) => void;
  sharedSize: number | null;
};
const FitTextGroupContext = createContext<FitTextGroupCtx | null>(null);

export function FitTextGroup({
  children,
}: {
  children: ReactNode;
}) {
  const [sizes, setSizes] = useState<Record<string, number>>({});
  const report = useCallback((id: string, size: number) => {
    setSizes((prev) => (prev[id] === size ? prev : { ...prev, [id]: size }));
  }, []);
  const unreport = useCallback((id: string) => {
    setSizes((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);
  const vals = Object.values(sizes);
  const sharedSize = vals.length ? Math.min(...vals) : null;
  return (
    <FitTextGroupContext.Provider value={{ report, unreport, sharedSize }}>
      {children}
    </FitTextGroupContext.Provider>
  );
}

/**
 * Renders text that automatically shrinks its font size to fit the width of
 * its container, so large values (e.g. "€54.84B") never overflow their box.
 * Re-measures on container resize and whenever the content changes. Inside a
 * FitTextGroup, all members render at one shared (uniform) size.
 */
export function FitText({
  children,
  className,
  maxFontSize = 24,
  minFontSize = 11,
  ...rest
}: FitTextProps) {
  const group = useContext(FitTextGroupContext);
  const groupRef = useRef(group);
  groupRef.current = group;
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const spanRef = useRef<HTMLSpanElement>(null);
  const [ownSize, setOwnSize] = useState(maxFontSize);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const span = spanRef.current;
    if (!container || !span) return;

    const fit = () => {
      const available = container.clientWidth;
      if (!available) return;
      const renderedFontSize = span.style.fontSize;
      span.style.fontSize = `${maxFontSize}px`;
      const natural = span.scrollWidth;
      let next = maxFontSize;
      if (natural > available) {
        next = Math.max(minFontSize, Math.floor(maxFontSize * (available / natural)));
      }
      span.style.fontSize = `${next}px`;
      let guard = 0;
      while (span.scrollWidth > available && next > minFontSize && guard < 24) {
        next -= 1;
        span.style.fontSize = `${next}px`;
        guard += 1;
      }
      // Measuring must not replace the group's rendered size. React applies
      // the calculated size after all members have reported their measurements.
      span.style.fontSize = renderedFontSize;
      setOwnSize(next);
      groupRef.current?.report(id, next);
    };

    fit();
    if (typeof ResizeObserver === "undefined") return;
    let lastWidth = container.clientWidth;
    let frame: number | null = null;
    const ro = new ResizeObserver(() => {
      const width = container.clientWidth;
      // Font changes alter height, not available width. Refitting for those
      // notifications causes a ResizeObserver feedback loop.
      if (width === lastWidth) return;
      lastWidth = width;
      if (frame !== null) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = null;
        fit();
      });
    });
    ro.observe(container);
    return () => {
      ro.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [children, maxFontSize, minFontSize, id]);

  // Drop our reported size when unmounted so the group's min recomputes.
  useLayoutEffect(() => () => groupRef.current?.unreport(id), [id]);

  const size = group?.sharedSize ?? ownSize;

  return (
    <div ref={containerRef} className={cn("w-full overflow-hidden", className)} {...rest}>
      <span
        ref={spanRef}
        style={{
          fontSize: `${size}px`,
          lineHeight: 1.1,
          whiteSpace: "nowrap",
          display: "inline-block",
        }}
      >
        {children}
      </span>
    </div>
  );
}
