/**
 * Background runner: backfill value-stream rollups + observability catalogs for
 * existing tenants from INSIDE the long-lived dev server, so multi-minute
 * Anthropic generation chains aren't killed by short shell budgets or env
 * recycles. Mirrors the WTW/Tokio admin-seed pattern. Dev-only.
 */
import { db } from "./db";
import { whiteLabelConfigs } from "@shared/schema";
import { ensureValueStreamMetrics, ensureProjectRealism, ensureBusinessCaseRisk } from "./whiteLabelEnrichment";
import { ensureTenantObservability } from "./observabilityGenerator";
import { ensureObservabilityHealthSignals } from "./observabilityHealthSignals";
import { ensureTenantValueStreams } from "./valueStreamNamer";

interface TenantResult {
  configId: string;
  name: string;
  valueStreamsUpdated?: number;
  valueStreamsRenamed?: number;
  servicesInserted?: number;
  sopsInserted?: number;
  healthSignals?: number;
  projectsEnriched?: number;
  businessCaseRiskUpdated?: number;
  error?: string;
}
interface JobState {
  status: "idle" | "running" | "done" | "error";
  startedAt?: string;
  finishedAt?: string;
  total: number;
  processed: number;
  current?: string;
  results: TenantResult[];
}

let state: JobState = { status: "idle", total: 0, processed: 0, results: [] };

export function getObservabilityBackfillState(): JobState {
  return state;
}

export async function runObservabilityBackfill(opts?: { only?: string[] }): Promise<void> {
  const rows = await db
    .select({ id: whiteLabelConfigs.id, name: whiteLabelConfigs.companyName })
    .from(whiteLabelConfigs);
  const targets = opts?.only?.length ? rows.filter((r) => opts.only!.includes(r.id)) : rows;
  state = {
    status: "running",
    startedAt: new Date().toISOString(),
    total: targets.length,
    processed: 0,
    results: [],
  };

  for (const t of targets) {
    state.current = t.name;
    const res: TenantResult = { configId: t.id, name: t.name };
    try {
      const pr = await ensureProjectRealism(t.id);
      res.projectsEnriched = pr.enriched;
    } catch (e: any) {
      res.error = `realism: ${e.message}`;
    }
    try {
      const vs = await ensureValueStreamMetrics(t.id);
      res.valueStreamsUpdated = vs.updated;
    } catch (e: any) {
      res.error = `${res.error ? res.error + "; " : ""}value-streams: ${e.message}`;
    }
    try {
      const obs = await ensureTenantObservability(t.id);
      res.servicesInserted = obs.inserted;
      res.sopsInserted = obs.sopsInserted;
    } catch (e: any) {
      res.error = `${res.error ? res.error + "; " : ""}observability: ${e.message}`;
    }
    try {
      const hs = await ensureObservabilityHealthSignals(t.id);
      res.healthSignals = hs.degraded + hs.down + hs.incidents + hs.gates;
    } catch (e: any) {
      res.error = `${res.error ? res.error + "; " : ""}health-signals: ${e.message}`;
    }
    try {
      const vsn = await ensureTenantValueStreams(t.id);
      res.valueStreamsRenamed = vsn.renamed;
    } catch (e: any) {
      res.error = `${res.error ? res.error + "; " : ""}vs-naming: ${e.message}`;
    }
    try {
      const bcr = await ensureBusinessCaseRisk(t.id);
      res.businessCaseRiskUpdated = bcr.updated;
    } catch (e: any) {
      res.error = `${res.error ? res.error + "; " : ""}bc-risk: ${e.message}`;
    }
    state.results.push(res);
    state.processed++;
    console.log(
      `[obs-backfill] ${t.name}: realism=${res.projectsEnriched ?? "-"} vs=${res.valueStreamsUpdated ?? "-"} renamed=${res.valueStreamsRenamed ?? "-"} services=${res.servicesInserted ?? "-"} sops=${res.sopsInserted ?? "-"} health=${res.healthSignals ?? "-"} bcRisk=${res.businessCaseRiskUpdated ?? "-"}${res.error ? " ERR " + res.error : ""}`,
    );
  }

  state.status = "done";
  state.current = undefined;
  state.finishedAt = new Date().toISOString();
  console.log(`[obs-backfill] done — ${state.processed}/${state.total} tenants`);
}
