/**
 * Per-stream value-stream drivers — computed from a stream's OWN projects.
 * ======================================================================
 * The Value Streams panel used to map the SAME 9 global VRO/PMO metrics onto
 * every stream, so every card showed identical "Key Drivers". This module
 * replaces that with drivers DERIVED from the projects actually linked to each
 * stream — so the numbers differ per stream and trace back to real rows that
 * the white-label realism pass (Anthropic) already made realistic. No constant
 * fallback: a stream with no projects yields no drivers (honest empty state),
 * never invented numbers.
 *
 * Pure + dependency-free so it is unit-testable and safe to import from both the
 * dashboard endpoint and the white-label enrichment rollup.
 */

import { getProjectStatus } from "../shared/projectStatus";

/** Minimal project shape this module needs (subset of the projects row). */
export interface DriverProject {
  status?: string | null;
  roiValue?: string | null;
  expectedRoi?: string | null;
  flowEfficiency?: string | null;
  predictability?: string | null;
  velocity?: string | null;
  okrProgress?: number | null;
  scopeTotal?: number | null;
  scopeDelivered?: number | null;
  deliverablesDone?: number | null;
  deliverablesTotal?: number | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
}

export interface StreamDriver {
  id: string;
  name: string;
  value: number;
  target: number | null;
  unit: string;
  role: "primary" | "supporting";
  domain: "VRO" | "PMO";
}

export interface StreamDriverResult {
  vro: StreamDriver[];
  pmo: StreamDriver[];
  /** Rolled-up stream-level values for persistence on the value_streams row. */
  rollup: {
    leadTimeDays: number | null;
    cycleTimeDays: number | null;
    throughputPerPI: number | null;
    flowEfficiency: number | null;
  };
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = parseFloat(String(v).replace(/[^\d.\-]/g, ""));
  return Number.isFinite(n) ? n : null;
};

const avg = (xs: number[]): number | null =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

const round = (n: number): number => Math.round(n);

const durationDays = (p: DriverProject): number | null => {
  if (!p.startDate || !p.endDate) return null;
  const a = new Date(p.startDate).getTime();
  const b = new Date(p.endDate).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return null;
  return (b - a) / (1000 * 60 * 60 * 24);
};

/**
 * Compute the per-stream driver metrics + stream-level rollups from the
 * projects linked to a single value stream. Every value is real (derived from
 * project rows); metrics whose value cannot be computed are dropped rather than
 * back-filled with a constant.
 */
export function computeStreamDrivers(
  type: string | null | undefined,
  projects: DriverProject[],
): StreamDriverResult {
  // A proposed scope and future schedule are not observed delivery or cycle time.
  projects = projects.filter(p => getProjectStatus(p.status).key !== "planning");
  if (!projects.length) return {
    vro: [], pmo: [],
    rollup: { leadTimeDays: null, cycleTimeDays: null, throughputPerPI: null, flowEfficiency: null },
  };
  const t = (type || "operational").toLowerCase();

  // ---- Real per-stream aggregates -----------------------------------------
  // Strategic ROI: realized ROI where we have it, else the expected forecast.
  const roiVals = projects
    .map((p) => {
      const realized = num(p.roiValue);
      if (realized != null && realized > 0) return realized;
      return num(p.expectedRoi);
    })
    .filter((x): x is number => x != null);
  const avgRoi = avg(roiVals);

  // Delivery success: share of scope actually delivered; fall back to the
  // on-track ratio when scope counts are absent.
  const totalDeliv = projects.reduce((s, p) => s + (p.deliverablesTotal ?? 0), 0);
  const doneDeliv = projects.reduce((s, p) => s + (p.deliverablesDone ?? 0), 0);
  let deliverySuccess: number | null = totalDeliv > 0 ? (doneDeliv / totalDeliv) * 100 : null;
  if (deliverySuccess == null && projects.length) {
    const onTrack = projects.filter(
      (p) => p.status === "active" || p.status === "on-track" || p.status === "completed",
    ).length;
    deliverySuccess = (onTrack / projects.length) * 100;
  }

  const avgFlow = avg(projects.map((p) => num(p.flowEfficiency)).filter((x): x is number => x != null));
  const avgPred = avg(projects.map((p) => num(p.predictability)).filter((x): x is number => x != null));
  const velocityVals = projects.map((p) => num(p.velocity)).filter((x): x is number => x != null);
  const totalVelocity = velocityVals.length ? velocityVals.reduce((a, b) => a + b, 0) : null;
  const avgOkr = avg(
    projects.map((p) => (p.okrProgress == null ? null : p.okrProgress)).filter((x): x is number => x != null),
  );

  // Throughput: velocity is points per ~2-week sprint, so items/week ≈ /2.
  const throughputPerWeek = totalVelocity != null ? totalVelocity / 2 : null;

  // Cycle time: median project (duration in days / scope items) = days per item.
  const cycleTimes = projects
    .map((p) => {
      const d = durationDays(p);
      const scope = p.scopeTotal ?? 0;
      if (d == null || scope <= 0) return null;
      return d / scope;
    })
    .filter((x): x is number => x != null);
  const cycleTimeDays = median(cycleTimes);

  // WIP: undelivered scope across in-flight projects.
  const wipItems = projects
    .filter((p) => p.status === "active" || p.status === "at-risk" || p.status === "on-track")
    .reduce((s, p) => s + Math.max(0, (p.scopeTotal ?? 0) - (p.scopeDelivered ?? 0)), 0);

  // ---- Driver assembly (targets are SAFe benchmarks / improvement goals,
  //      not fabricated data) --------------------------------------------------
  const mk = (
    id: string,
    name: string,
    value: number | null,
    target: number | null,
    unit: string,
    role: "primary" | "supporting",
    domain: "VRO" | "PMO",
  ): StreamDriver | null => (value == null ? null : { id, name, value: round(value), target, unit, role, domain });

  const keep = (xs: (StreamDriver | null)[]): StreamDriver[] =>
    xs.filter((x): x is StreamDriver => x !== null);

  let vro: StreamDriver[];
  let pmo: StreamDriver[];

  if (t === "development") {
    vro = keep([
      mk("vs-okr-achievement", "OKR Achievement", avgOkr, 85, "%", "primary", "VRO"),
      mk("vs-delivery-predictability", "Delivery Predictability", avgPred, 90, "%", "supporting", "VRO"),
      mk(
        "vs-portfolio-velocity",
        "Portfolio Velocity",
        totalVelocity,
        totalVelocity != null ? round(totalVelocity * 1.1) : null,
        "pts/PI",
        "supporting",
        "VRO",
      ),
    ]);
    pmo = keep([
      mk(
        "vs-wip-items",
        "WIP Items",
        wipItems,
        wipItems ? round(wipItems * 0.85) : null,
        "items",
        "primary",
        "PMO",
      ),
    ]);
  } else {
    vro = keep([
      mk(
        "vs-strategic-roi",
        "Strategic ROI",
        avgRoi,
        avgRoi != null ? Math.max(20, round(avgRoi * 1.1)) : null,
        "%",
        "primary",
        "VRO",
      ),
      mk("vs-delivery-success", "Delivery Success Rate", deliverySuccess, 90, "%", "supporting", "VRO"),
    ]);
    pmo = keep([
      mk(
        "vs-cycle-time",
        "Cycle Time",
        cycleTimeDays,
        cycleTimeDays != null ? round(cycleTimeDays * 0.8) : null,
        "days",
        "primary",
        "PMO",
      ),
      mk("vs-flow-efficiency", "Flow Efficiency", avgFlow, 80, "%", "supporting", "PMO"),
      mk(
        "vs-throughput",
        "Throughput",
        throughputPerWeek,
        throughputPerWeek != null ? round(throughputPerWeek * 1.15) : null,
        "items/week",
        "supporting",
        "PMO",
      ),
    ]);
  }

  const avgDuration = avg(projects.map(durationDays).filter((x): x is number => x != null));

  return {
    vro,
    pmo,
    rollup: {
      leadTimeDays: avgDuration != null ? round(avgDuration) : null,
      cycleTimeDays: cycleTimeDays != null ? round(cycleTimeDays) : null,
      throughputPerPI: totalVelocity != null ? round(totalVelocity) : null,
      flowEfficiency: avgFlow != null ? round(avgFlow) : null,
    },
  };
}
