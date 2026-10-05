import type { DataLineage, FieldLineage } from "../shared/dataLineage";
import type { Service, Incident, Project, ValueStream, DeployGate } from "../shared/schema";
interface Scope {
  services?: Service[]; incidents?: Incident[]; projects?: Project[];
  streams?: ValueStream[]; gates?: DeployGate[];
}
const ref = (table: string, id: string) => ({
  table, id,
  href: table === "services" ? `/operational-health?service=${encodeURIComponent(id)}`
    : table === "projects" ? `/project/${encodeURIComponent(id)}`
    : table === "value_streams" ? `/dashboard?tab=overview&stream=${encodeURIComponent(id)}`
    : `/operational-health?${table === "incidents" ? "incident" : "gate"}=${encodeURIComponent(id)}`,
});
export function buildAiopsLineage(section: string, configId: string, payload: object, scope: Scope): DataLineage {
  const fields: FieldLineage[] = [];
  function walk(value: unknown, path: string, context: Record<string, unknown> = {}) {
    if (Array.isArray(value)) { value.forEach((v, i) => walk(v, `${path}[${i}]`, v && typeof v === "object" ? v as Record<string, unknown> : context)); return; }
    if (value !== null && typeof value === "object") {
      Object.entries(value).forEach(([key, v]) => { if (key !== "lineage") walk(v, path ? `${path}.${key}` : key, { ...context, ...value }); });
      return;
    }
    let kind: FieldLineage["kind"] = value === null ? "unavailable" : "derived";
    let basis = "Read-time assessment over scoped records. A stored record is not proof of measured performance.";
    let formula: string | undefined;
    let records: FieldLineage["records"] = [];
    if (typeof context.serviceId === "string") {
      records = [ref("services", context.serviceId)];
      if (/cpuPct|memoryPct|networkPct|estimatedMonthlySavingsUsd|rationale|recommendation|environment/.test(path)) {
        kind = "modeled";
        formula = /cpuPct/.test(path) ? "round(tier CPU × environment factor + catalog-status scenario pressure)"
          : /memoryPct/.test(path) ? "round(modeled CPU × 0.8)"
          : /networkPct/.test(path) ? "round(modeled CPU × 0.45)"
          : "assumed monthly tier cost × modeled capacity change; scale-up max(CPU/65,memory/75)−1; scale-down capped at 25%";
        basis = "Explicit capacity assumptions, not provider telemetry or cloud billing. See resource-allocation methodology.";
      } else if (/riskScore/.test(path)) {
        const service = scope.services?.find(s => s.id === context.serviceId);
        const incidents = scope.incidents?.filter(i => i.serviceId === context.serviceId && i.status !== "resolved") ?? [];
        records.push(...incidents.map(i => ref("incidents", i.id)));
        kind = "modeled";
        formula = "min(100, tier weight [30,20,10,4] + status pressure [down 35,degraded 18,healthy 0] + min(40,6×unresolved severity weight [sev1 3,sev2 2,other 1]))";
        basis = `Heuristic, not outage probability. Catalog tier ${service?.tier ?? "unknown"}, status ${service?.status ?? "unknown"}, ${incidents.length} unresolved incident records.`;
      } else if (value !== null) {
        kind = "recorded"; basis = "Stored service-catalog field or SLO target. Targets and status metadata are not live measurements; catalog entries may be modeled.";
      }
    }
    if (typeof context.projectId === "string" && /adjustments/.test(path)) {
      records = [ref("projects", context.projectId)];
      const services = scope.services?.filter(s => s.projectId === context.projectId) ?? [];
      const ids = new Set(services.map(s => s.id));
      records.push(...services.map(s => ref("services", s.id)),
        ...(scope.incidents?.filter(i => i.serviceId && ids.has(i.serviceId) && i.status !== "resolved") ?? []).map(i => ref("incidents", i.id)));
      basis = "Suggested review, not a persisted or executed agent action. Only at-risk/red delivery statuses qualify; incidents must link through the same project's services.";
    }
    if (typeof context.valueStreamId === "string") {
      const ps = scope.projects?.filter(p => p.valueStreamId === context.valueStreamId) ?? [];
      const ids = new Set(ps.map(p => p.id));
      const services = scope.services?.filter(s => s.projectId && ids.has(s.projectId)) ?? [];
      const sids = new Set(services.map(s => s.id));
      records = [ref("value_streams", context.valueStreamId), ...ps.map(p => ref("projects", p.id)),
        ...services.map(s => ref("services", s.id)),
        ...(scope.incidents?.filter(i => i.serviceId && sids.has(i.serviceId) && i.status !== "resolved") ?? []).map(i => ref("incidents", i.id)),
        ...(scope.gates?.filter(g => ids.has(g.projectId)) ?? []).map(g => ref("deploy_gates", g.id))];
      formula = "Join projects.value_stream_id → services.project_id → incidents.service_id; deploy_gates.project_id. Red: red delivery/sev1/block; amber: amber delivery/unhealthy/held/unassessed; otherwise green.";
      basis = `${ps.length} linked projects. No equal distribution or global incident spillover. Lead time, if present, is the stream's stored planning field, not measured cycle time.`;
    }
    if (/mttrTrend/.test(path)) {
      const date = context.day;
      const incidents = scope.incidents?.filter(i => i.resolvedAt && new Date(i.resolvedAt).toISOString().slice(0, 10) === date) ?? [];
      records = incidents.map(i => ref("incidents", i.id));
      formula = "mean((resolved_at − started_at)/60,000), valid resolved records on this UTC date in the last 90 days";
      basis = "Recorded incident durations, not interpolated history. Input incidents may be seeded models; missing dates are not filled.";
    }
    if (/currentMttrMinutes/.test(path)) {
      records = (scope.incidents ?? []).filter(i => i.status === "resolved" && i.resolvedAt).map(i => ref("incidents", i.id));
      formula = "Mean duration on the latest date with valid resolved incident records in the 90-day window";
    }
    if (/reactiveCount/.test(path)) {
      records = (scope.incidents ?? []).map(i => ref("incidents", i.id)); formula = "count(scoped incident records), all stored dates"; basis = "Record count, not a claim of observed incidents in a month. Seeded incidents remain modeled records.";
    }
    if (/totals/.test(path) && section === "resource-allocation") {
      kind = "modeled"; records = (scope.services ?? []).map(s => ref("services", s.id));
      formula = "Count production scenario classifications; sum all displayed positive savings and negative capacity-addition costs; net = gross savings − added cost";
      basis = "Complete production scenario, USD assumptions. No presentation cap or measured savings claim.";
    }
    if (/triggeredAgentActions/.test(path)) basis = "Suggested read-only deep link with originating evidence context; no assertion that an action was queued or executed.";
    if (value === null) { kind = "unavailable"; basis = `No measurement/evidence record establishes ${path}. Missing data is not a zero result.`; }
    fields.push({ path, value: value === null ? "Unavailable" : String(value), kind, basis, ...(formula ? { formula } : {}), records });
  }
  walk(payload, "");
  return {
    scope: configId,
    description: "Every primitive response field is enumerated. Recorded means stored, not independently verified. Modeled assumptions, derived calculations and unavailable measurements remain distinct.",
    fields,
  };
}