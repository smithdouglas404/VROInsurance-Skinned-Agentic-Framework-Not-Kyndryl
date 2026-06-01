import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
 * Renders text that automatically shrinks its font size to fit the width of
 * its container, so large values (e.g. "€54.84B") never overflow their box.
 * Re-measures on container resize and whenever the content changes.
 */
export function FitText({
  children,
  className,
  maxFontSize = 24,
  minFontSize = 11,
  ...rest
}: FitTextProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const spanRef = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(maxFontSize);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const span = spanRef.current;
    if (!container || !span) return;

    const fit = () => {
      const available = container.clientWidth;
      if (!available) return;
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
      setSize(next);
    };

    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(container);
    return () => ro.disconnect();
  }, [children, maxFontSize, minFontSize]);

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
