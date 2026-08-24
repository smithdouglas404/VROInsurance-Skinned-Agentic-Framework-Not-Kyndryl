// Depth-fill replay — generic, credit-free re-seeding of curated depth data
// that the white-label purge would otherwise destroy on re-apply.
//
// Curated fill scripts (e.g. scripts/fillIntactUkDepth.ts) cache their rows in
// the config's grounded_facts under `depthFill` (grounded_facts survives a
// purge/re-apply). ensureDepthFillReplay — called from enrichWhiteLabelData —
// re-inserts any cached row that is missing after the wizard rebuilt the
// tenant. Tenants without depthFill facts are untouched. Idempotent: every
// insert is guarded by an existence check on the row's natural key.
import { db } from "./db";
import { sql } from "drizzle-orm";
import { getGroundedFacts } from "./documentGrounding";

export interface DepthFillFacts {
  businessCases?: Array<Record<string, unknown>>;
  vroMetrics?: Array<Record<string, unknown>>;
  alerts?: Array<Record<string, unknown>>;
  valueStreamUpdates?: Array<{ id: string; customerSegment?: string; valueProposition?: string; leadTime?: string; throughput?: string }>;
}

export async function ensureDepthFillReplay(configId: string): Promise<{ restored: number }> {
  const facts = (await getGroundedFacts(configId)) as (Record<string, unknown> & { depthFill?: DepthFillFacts }) | null;
  const fill = facts?.depthFill;
  if (!fill) return { restored: 0 };
  let restored = 0;

  for (const c of fill.businessCases ?? []) {
    const r = await db.execute(sql`INSERT INTO business_cases (id, config_id, name, description, category, division_id, division_name, status, risk_level, investment, expected_roi, npv, irr, payback_period, ai_score, go_no_go_score, go_no_go_criteria, benefit_categories, investment_breakdown, competitive_context, regulatory_impact, next_milestone, sponsor, governance_stage, linked_projects, source)
      SELECT ${c.id as string}, ${configId}, ${c.name as string}, ${c.description as string}, ${c.category as string}, ${c.divisionId as string}, ${c.divisionName as string}, ${c.status as string}, ${c.riskLevel as string}, ${c.investment as string}, ${c.expectedRoi as string}, ${c.npv as string}, ${c.irr as string}, ${c.paybackPeriod as string}, ${c.aiScore as string}, ${c.goNoGoScore as string}, ${JSON.stringify(c.goNoGoCriteria)}, ${JSON.stringify(c.benefitCategories)}, ${JSON.stringify(c.investmentBreakdown)}, ${c.competitiveContext as string}, ${c.regulatoryImpact as string}, ${c.nextMilestone as string}, ${c.sponsor as string}, ${c.governanceStage as string}, ${`{${(c.linkedProjects as string[]).join(",")}}`}, ${(c.source as string) ?? "depth-fill"}
      WHERE NOT EXISTS (SELECT 1 FROM business_cases WHERE id=${c.id as string})`);
    restored += (r as any).rowCount ?? 0;
  }

  for (const v of fill.vroMetrics ?? []) {
    const r = await db.execute(sql`INSERT INTO vro_metrics (metric_key, label, value, unit, color, source, category, sort_order, is_active, config_id)
      SELECT ${v.metricKey as string}, ${v.label as string}, ${v.value as string}, ${v.unit as string}, ${v.color as string}, ${v.source as string}, ${(v.category as string) ?? "business"}, ${(v.sortOrder as number) ?? 100}, true, ${configId}
      WHERE NOT EXISTS (SELECT 1 FROM vro_metrics WHERE metric_key=${v.metricKey as string})`);
    restored += (r as any).rowCount ?? 0;
  }

  for (const a of fill.alerts ?? []) {
    const r = await db.execute(sql`INSERT INTO alerts (title, message, severity, category, status, source, config_id)
      SELECT ${a.title as string}, ${a.message as string}, ${a.severity as string}, ${a.category as string}, 'active', ${(a.source as string) ?? "depth-fill"}, ${configId}
      WHERE NOT EXISTS (SELECT 1 FROM alerts WHERE config_id=${configId} AND title=${a.title as string})`);
    restored += (r as any).rowCount ?? 0;
  }

  for (const u of fill.valueStreamUpdates ?? []) {
    const r = await db.execute(sql`UPDATE value_streams SET
      customer_segment = COALESCE(customer_segment, ${u.customerSegment ?? null}),
      value_proposition = COALESCE(value_proposition, ${u.valueProposition ?? null}),
      lead_time = COALESCE(lead_time, ${u.leadTime ?? null}),
      throughput = COALESCE(throughput, ${u.throughput ?? null})
      WHERE id=${u.id} AND config_id=${configId}
        AND (customer_segment IS NULL OR value_proposition IS NULL OR lead_time IS NULL OR throughput IS NULL)`);
    restored += (r as any).rowCount ?? 0;
  }

  if (restored > 0) console.log(`[DepthFill] replayed ${restored} rows for ${configId}`);
  return { restored };
}
