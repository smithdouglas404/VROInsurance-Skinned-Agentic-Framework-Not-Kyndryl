import { useAllianzDemo } from "@/lib/useAllianzDemo";
import { useMemo } from "react";
import type { Service, ServiceDependency } from "@shared/schema";
import type { BlastRadius } from "../../../server/observabilityAgent";

interface Props {
  services: Service[];
  dependencies: ServiceDependency[];
  rootServiceId?: string | null;
  blast?: BlastRadius | null;
  onSelectService?: (id: string) => void;
  height?: number;
}

type BlastWithPropagation = BlastRadius & {
  propagationEdges?: Array<{ upstreamId: string; downstreamId: string }>;
};

const TIERS = ['tier-0', 'tier-1', 'tier-2', 'tier-3'] as const;
const TIER_LABEL: Record<string, string> = {
  'tier-0': 'Tier-0 — Revenue / Customer-facing',
  'tier-1': 'Tier-1 — Core platform',
  'tier-2': 'Tier-2 — Shared services',
  'tier-3': 'Tier-3 — Internal tools',
};

const STATUS_COLOR: Record<string, string> = {
  healthy: '#16a34a',
  degraded: '#f59e0b',
  down: '#dc2626',
};

export function BlastRadiusGraph({
  services, dependencies, rootServiceId, blast, onSelectService, height = 480,
}: Props) {
  const allianzDemo = useAllianzDemo();
  const layout = useMemo(() => {
    const width = 880;
    const margin = { top: 36, right: 24, bottom: 24, left: 24 };
    const innerW = width - margin.left - margin.right;
    const tierY = (tier: string) => {
      const idx = TIERS.indexOf(tier as typeof TIERS[number]);
      const usableH = height - margin.top - margin.bottom;
      return margin.top + (usableH * (idx + 0.5)) / TIERS.length;
    };
    const grouped: Record<string, Service[]> = {};
    for (const t of TIERS) grouped[t] = [];
    for (const s of services) {
      const t = (s.tier && s.tier in grouped) ? s.tier : 'tier-2';
      grouped[t].push(s);
    }
    const positions = new Map<string, { x: number; y: number }>();
    for (const t of TIERS) {
      const items = grouped[t];
      items.forEach((s, i) => {
        const x = margin.left + (innerW * (i + 0.5)) / Math.max(1, items.length);
        positions.set(s.id, { x, y: tierY(t) });
      });
    }
    return { width, height, positions, grouped, tierY, margin };
  }, [services, height]);

  const affectedMap = useMemo(() => {
    const m = new Map<string, { hops: number; impact: number }>();
    if (blast) {
      for (const a of blast.affected) m.set(a.id, { hops: a.hops, impact: a.impactScore });
    }
    return m;
  }, [blast]);

  const propagationEdgeKeys = useMemo(() => new Set(
    ((blast as BlastWithPropagation | null | undefined)?.propagationEdges ?? [])
      .map(e => `${e.upstreamId}:${e.downstreamId}`),
  ), [blast]);

  return (
    <div className="w-full overflow-x-auto" data-testid="blast-radius-graph">
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="w-full" style={{ minWidth: 700 }}>
        {/* tier bands */}
        {TIERS.map((t) => (
          <g key={t}>
            <text x={layout.margin.left} y={layout.tierY(t) - 26} className="fill-slate-400" style={{ fontSize: 10, fontWeight: 600, letterSpacing: 0.4 }}>
              {TIER_LABEL[t].toUpperCase()}
            </text>
            <line
              x1={layout.margin.left} x2={layout.width - layout.margin.right}
              y1={layout.tierY(t) - 18} y2={layout.tierY(t) - 18}
              stroke="#e2e8f0" strokeDasharray="2,3"
            />
          </g>
        ))}

        {/* edges */}
        {dependencies.map((d) => {
          const a = layout.positions.get(d.upstreamId);
          const b = layout.positions.get(d.downstreamId);
          if (!a || !b) return null;
          const aff = propagationEdgeKeys.has(`${d.upstreamId}:${d.downstreamId}`);
          const stroke = aff ? '#2563eb' : '#94a3b8';
          const opacity = rootServiceId ? (aff ? 0.9 : 0.3) : 0.6;
          const w = aff ? (d.criticality === 'critical' ? 2.4 : 1.8) : 1.2;
          return (
            <line key={d.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={stroke} strokeOpacity={opacity} strokeWidth={w} />
          );
        })}

        {/* nodes */}
        {services.map((s) => {
          const p = layout.positions.get(s.id);
          if (!p) return null;
          const isRoot = s.id === rootServiceId;
          const aff = affectedMap.get(s.id);
          const dimmed = rootServiceId && !isRoot && !aff;
          const fill = STATUS_COLOR[s.status || 'healthy'];
          const r = isRoot ? 13 : aff ? 9 + aff.impact * 6 : 7;
          return (
             <g key={s.id}
                role={onSelectService ? "button" : undefined}
                tabIndex={onSelectService ? 0 : undefined}
                aria-label={`Select ${s.name} service`}
               style={{ cursor: onSelectService ? 'pointer' : 'default', opacity: dimmed ? 0.55 : 1 }}
               onClick={() => onSelectService?.(s.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectService?.(s.id);
                  }
                }}
               data-testid={`graph-node-${s.slug}`}>
              {/* invisible, generous hit target so the whole node + its label
                  area is clickable even when labels of adjacent nodes overlap */}
              <circle cx={p.x} cy={p.y} r={Math.max(18, r + 8)} fill="transparent" />
               <circle cx={p.x} cy={p.y} r={r + 3} fill="white" stroke={isRoot ? '#2563eb' : aff ? '#60a5fa' : '#94a3b8'} strokeWidth={isRoot ? 3 : 1.5} style={{ pointerEvents: 'none' }} />
              <circle cx={p.x} cy={p.y} r={r} fill={fill} style={{ pointerEvents: 'none' }} />
              <text
                x={p.x} y={p.y + r + 11}
                textAnchor="middle"
                style={{ fontSize: 10, fontWeight: isRoot ? 700 : 500, pointerEvents: 'none' }}
                className="fill-slate-700"
              >
                {s.name}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex items-center gap-4 px-2 py-1 text-xs text-slate-500 flex-wrap">
        <Legend color={STATUS_COLOR.healthy} label="Healthy" />
        <Legend color={STATUS_COLOR.degraded} label="Degraded" />
        <Legend color={STATUS_COLOR.down} label="Down" />
        <Legend color="#2563eb" label="Selected / potential impact" />
        <span className="ml-2 italic">{allianzDemo ? "Status fill shows health; blue outlines show downstream propagation." : "Status fill shows recorded health; blue outlines show modeled propagation."}</span>
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}
