import type { PoolClient } from "pg";
import { pool } from "./db";
import { BUPA_DEMO_ID, BUPA_DEMO_SOURCE, bupaProjectScenario, bupaServiceMetric, cleanBupaName, cleanBupaServiceCopy } from "../shared/bupaDemoScenario";
import { getProjectStatus } from "../shared/projectStatus";

const revision = "linked-demo-5";
const money = (n: number) => `£${(n / 1e6).toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}M`;
const mean = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / (ns.length || 1);
const camelRow = (row: Record<string, unknown>) => Object.fromEntries(
  Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()), value]),
);

/** Explicit maintenance operation: no startup hook, paid calls, source-document edits or other tenants. */
export async function reconcileBupaDemo(configId: string) {
  if (configId !== BUPA_DEMO_ID) throw new Error("This operation is restricted to the Bupa demo.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [config] } = await client.query("SELECT * FROM white_label_configs WHERE id=$1 FOR UPDATE", [configId]);
    if (!config || config.company_name !== "Bupa Global") throw new Error("Bupa demo identity mismatch.");
    const facts = JSON.parse(config.grounded_facts || "{}");
    if (facts.bupaLinkedDemoRevision === revision) {
      await client.query("COMMIT");
      return { applied: false };
    }
    const read = async (table: string) => {
      if (!/^[a-z_]+$/.test(table)) throw new Error("Invalid table");
      return (await client.query(`SELECT * FROM "${table}" WHERE config_id=$1 ORDER BY id`, [configId])).rows;
    };
    const patch = async (table: string, id: string, data: Record<string, unknown>) =>
      patchRow(client, table, configId, id, data);
    const projectRows = await read("projects");
    const cases = await read("business_cases");
    const divisions = await read("divisions");
    const kpis = await read("kpis");
    const financials = await read("project_financials");
    const metrics = await read("project_metrics");
    const streams = await read("value_streams");
    const segmentKpis = await read("division_kpis");
    const models = projectRows.map(p => ({
      p, name: cleanBupaName(p.name),
      model: bupaProjectScenario({ budgetTotal: p.budget_total, okrKeyResult: p.okr_key_result,
        okrProgress: p.okr_progress, deliverablesDone: p.deliverables_done, deliverablesTotal: p.deliverables_total }),
    }));
    if (!models.length || models.length !== cases.length) throw new Error("Bupa project/case coverage is incomplete.");
    for (const { p, name, model: m } of models) {
      const linkedCases = cases.filter(c => c.linked_projects?.some((ref: string) => [p.id, p.name, name].includes(ref)));
      const fin = financials.filter(f => f.project_id === p.id);
      if (linkedCases.length !== 1 || fin.length !== 1) throw new Error(`Bupa financial link mismatch: ${p.id}`);
      const division = divisions.find(d => d.id === p.division_id);
      if (!division) throw new Error(`Missing Bupa segment: ${p.id}`);
      const stream = streams.find(s => s.portfolio_id === p.portfolio_id);
      if (!stream) throw new Error(`Missing Bupa value stream: ${p.id}`);
      p.value_stream_id = stream.id;
      const risk = getProjectStatus(p.status).tone === "red" ? "high" : getProjectStatus(p.status).tone === "amber" ? "medium" : "low";
      const description = `${name} improves member access, service coordination and operational efficiency in ${division.name}. Delivery is tracked through project milestones, service KPIs and the linked business case.`;
      await patch("projects", p.id, {
        name, description, value_stream_id: stream.id, budget_unit: "GBP m", budget_spent: String(m.spent / 1e6),
        expected_roi: `${m.roi.toFixed(1)}%`, roi_value: String(m.roi),
        okr_objective: `Improve ${name.charAt(0).toLowerCase() + name.slice(1)}`,
        okr_key_result: `Achieve ${m.roi.toFixed(1)}% ROI with ${String(p.predictability).replace(/%$/, "")}% delivery predictability`,
        okr_progress: m.progress, epic_progress: String(m.progress),
        next_milestone: "Pilot acceptance and service-performance review",
        ai_recommendation: risk === "high" ? "Resolve critical dependencies and confirm the next recovery milestone." : "Track service adoption and benefits at the next delivery checkpoint.",
      });
      const criteria = [
        { criterion: "Positive three-year return", weight: 30, score: Math.min(100, 60 + m.roi), evidence: `Three-year ROI ${m.roi.toFixed(1)}%.` },
        { criterion: "Payback within three years", weight: 25, score: m.paybackMonths <= 36 ? 90 : 40, evidence: `Payback ${m.paybackMonths.toFixed(1)} months.` },
        { criterion: "Delivery predictability", weight: 25, score: Number.parseFloat(p.predictability), evidence: `Delivery predictability ${String(p.predictability).replace(/%$/, "")}%.` },
        { criterion: "Strategic alignment", weight: 20, score: p.strategic_alignment ?? 75, evidence: `Supports ${division.name}.` },
      ].map(c => ({ ...c, score: Math.round(c.score), status: c.score >= 75 ? "met" : c.score >= 50 ? "partial" : "not-met" }));
      const score = Math.round(criteria.reduce((sum, c) => sum + c.score * c.weight / 100, 0));
      await patch("business_cases", linkedCases[0].id, {
        name, description, investment: money(m.investment), expected_roi: `${m.roi.toFixed(1)}%`,
        npv: money(m.npv), irr: `${m.irr.toFixed(1)}%`, payback_period: `${m.paybackMonths.toFixed(1)} months`,
        source: BUPA_DEMO_SOURCE, linked_projects: [p.id], risk_level: risk,
        sponsor: `${division.name} sponsor`, score, ai_score: String(score), strategic_alignment: p.strategic_alignment ?? 75,
        // A demo data repair must never impersonate a human approval.
        governance_stage: "Business Case Review", status: "review",
        go_no_go_score: `${criteria.filter(c => c.status === "met").length}/${criteria.length}`,
        go_no_go_criteria: JSON.stringify(criteria),
        health_flags: risk === "high" ? ["Delivery recovery required"] : ["Benefits tracking active"],
        benefit_categories: JSON.stringify([{ label: "Three-year net operating benefit", type: "financial", value: Math.round(m.totalBenefit) }]),
        investment_breakdown: JSON.stringify([
          { category: "Platform and integration", capex: m.capex, opex: 0, year1: m.capex, year2: 0, year3: 0 },
          { category: "Change and operations", capex: 0, opex: m.opex, year1: m.opex, year2: 0, year3: 0 },
          { category: "Contingency", capex: m.contingency, opex: 0, year1: m.contingency, year2: 0, year3: 0 },
        ]),
        competitive_context: `Improve access and service responsiveness across ${division.name}.`,
        regulatory_impact: "Maintain clinical oversight, member privacy and operational-resilience controls.",
        next_milestone: "Review investment, delivery dependencies and pilot acceptance.",
        ai_recommendations: JSON.stringify([{ type: risk === "high" ? "risk" : "improvement",
          text: "Prioritize service adoption and track benefits against the investment plan.",
          impact: `Investment ${money(m.investment)}; three-year return ${m.roi.toFixed(1)}%.` }]),
      });
      await patch("project_financials", fin[0].id, {
        capitalex: money(m.capex), opex: money(m.opex), contingency: money(m.contingency),
        npv: money(m.npv), irr: `${m.irr.toFixed(1)}%`, payback_months: m.paybackMonths.toFixed(1),
      });
      for (const kpi of kpis.filter(k => k.project_id === p.id && k.category === "Delivery")) await patch("kpis", kpi.id, {
        name: "Delivery completion", description: `${p.deliverables_done} of ${p.deliverables_total} deliverables completed.`,
        current_value: String(m.progress), target_value: "100", baseline_value: "0",
        data_source: BUPA_DEMO_SOURCE, reporting_period: "FY2026", last_measured_date: "2026-11-18",
      });
      const serviceMetrics = segmentKpis.filter(k => k.division_id === p.division_id && bupaServiceMetric(k.name));
      const projectIndex = models.filter(x => x.p.division_id === p.division_id).findIndex(x => x.p.id === p.id);
      const service = bupaServiceMetric(serviceMetrics[projectIndex % serviceMetrics.length]?.name || "Member service resolution")!;
      const serviceId = `${p.id}-service-outcome`;
      await client.query(`INSERT INTO kpis (id,config_id,project_id,business_unit_id,name,description,category,current_value,target_value,baseline_value,unit,improvement_direction,data_source,reporting_period,measurement_frequency)
        VALUES ($1,$2,$3,$4,$5,$6,'Customer',$7,$8,$9,$10,$11,$12,'FY2026','monthly') ON CONFLICT (id) DO NOTHING`,
        [serviceId, configId, p.id, p.division_id, `Customer service: ${service.name}`, `${service.name} for ${name}.`,
          String(service.current), String(service.target), String(service.prior), service.unit, service.lower ? "lower" : "higher", BUPA_DEMO_SOURCE]);
      for (const metric of metrics.filter(k => k.project_id === p.id)) await patch("project_metrics", metric.id, {
        project_name: name, metric_name: cleanBupaName(metric.metric_name).replace(/\s*\(modeled planning\)/i, ""),
      });
    }
    for (const division of divisions) {
      const group = models.filter(m => m.p.division_id === division.id);
      const investment = group.reduce((s, x) => s + x.model.investment, 0);
      const profit = group.reduce((s, x) => s + x.model.annualNetBenefit, 0);
      await patch("divisions", division.id, {
        description: `${division.name} connects ${group.length} projects with service KPIs, delivery milestones and investment cases.`,
        ceo: `${division.name} lead`,
        profit_2023: Math.round(profit * 0.8 / 1e6), profit_2024: Math.round(profit / 1e6),
        profit_2025: Math.round(profit * 1.1 / 1e6),
      });
      for (const kpi of segmentKpis.filter(k => k.division_id === division.id)) {
        const service = bupaServiceMetric(kpi.name);
        const data = service ?? { name: "Annual net operating benefit", prior: Number((profit * 0.8 / 1e6).toFixed(2)), current: Number((profit / 1e6).toFixed(2)), target: Number((profit * 1.1 / 1e6).toFixed(2)), unit: "GBP m", lower: false };
        await patch("division_kpis", kpi.id, {
          name: data.name, value_2023: String(data.prior), value_2024: String(data.current), target_2025: String(data.target), unit: data.unit,
          trend: data.lower ? "down" : "up", status: "on-track",
          source: BUPA_DEMO_SOURCE, reporting_period: "FY2026", measured_scope: division.name, evidence_verified: false,
        });
      }
      for (const stream of streams.filter(s => group.some(g => g.p.value_stream_id === s.id))) {
        await patch("value_streams", stream.id, { owner: `${division.name} lead`, description: `${stream.name} connects ${group.length} projects and ${money(investment)} investment across ${division.name}.` });
      }
    }
    await reconcileObjectives(read, patch, models, segmentKpis);
    const total = models.reduce((s, x) => s + x.model.investment, 0);
    const totalBenefit = models.reduce((s, x) => s + x.model.totalBenefit, 0);
    const progress = models.reduce((sum, x) => sum + x.model.progress * x.model.investment, 0) / total;
    const counts = { green: 0, amber: 0, red: 0 };
    models.forEach(x => { const tone = getProjectStatus(x.p.status).tone; if (tone in counts) counts[tone as keyof typeof counts]++; });
    const metricValues: Record<string, [number | string, string]> = {
      "portfolio-roi": [(totalBenefit / total - 1) * 100, "%"],
      "total-portfolio-value": [total / 1e6, "GBP m"], "benefit-realization": [progress, "%"],
      "active-projects": [models.length, "projects"], "biz-project-delivery": [`${counts.green}/${models.length}`, "on-track"],
      "portfolio-velocity": [models.reduce((s, x) => s + Number.parseFloat(x.p.velocity || "0"), 0), "pts/PI"],
      "cost-avoidance": [models.reduce((s, x) => s + x.model.annualNetBenefit, 0) / 1e6, "GBP m"],
      "value-leakage": [models.filter(x => getProjectStatus(x.p.status).tone === "red").reduce((s, x) => s + x.model.investment, 0) / total * 100, "%"],
    };
    for (const metric of await read("vro_metrics")) {
      const key = metric.metric_key.replace(`dash-${configId}-`, "");
      const v = metricValues[key];
      await patch("vro_metrics", metric.id, {
        source: BUPA_DEMO_SOURCE, reporting_period: "FY2026", measured_scope: "Bupa demo portfolio",
        ...(v ? { value: typeof v[0] === "number" ? String(Number(v[0].toFixed(2))) : v[0], unit: v[1] } : {}),
        category: metric.category === "pmo" ? "dashboard-pmo" : "dashboard-vro",
        ...(key === "cost-avoidance" ? { label: "Annual Net Operating Benefit" } : {}),
        ...(key === "value-leakage" ? { label: "Investment in Critical Projects" } : {}),
        ...(key === "benefit-realization" ? { label: "Benefit Realization" } : {}),
        ...(key.startsWith("biz-wtw") ? { is_active: false } : {}),
      });
    }
    for (const portfolio of await read("portfolios")) {
      const group = models.filter(x => x.p.portfolio_id === portfolio.id);
      const investment = group.reduce((sum, x) => sum + x.model.investment, 0);
      await patch("portfolios", portfolio.id, {
        name: cleanBupaName(portfolio.name), description: `${cleanBupaName(portfolio.name)} coordinates ${group.length} projects through delivery, benefits and service-performance reviews.`,
        owner: "Portfolio delivery lead", budget_allocation: String(investment / 1e6), budget_unit: "GBP m",
      });
    }
    for (const alert of await read("alerts")) {
      const project = models.find(x => x.p.id === alert.source_entity_id || alert.title.includes(x.p.name) || alert.title.includes(x.name));
      if (project) {
        await patch("alerts", alert.id, {
          title: `${getProjectStatus(project.p.status).label}: ${project.name}`,
          message: `Review ${project.name}: ${project.model.progress}% delivery complete, ${money(project.model.spent)} spent against ${money(project.model.investment)} investment.`,
          source: BUPA_DEMO_SOURCE,
        });
      } else if (/not measured|modeled|planning insight|owner confirmation|scope|standalone|no .*specific/i.test(`${alert.title} ${alert.message}`)) {
        await patch("alerts", alert.id, {
          title: /ocm|change readiness/i.test(alert.title) ? "Service adoption review" : /strategic plan/i.test(alert.title) ? "Portfolio strategy review" : "Portfolio controls review",
          message: "Review service adoption, delivery dependencies and performance measures with the accountable service-line leads.",
          source: BUPA_DEMO_SOURCE,
        });
      }
    }
    for (const risk of await read("division_risks")) {
      if (/not-assessed|disclosure/i.test(`${risk.level} ${risk.type}`)) await patch("division_risks", risk.id, {
        type: "Service delivery", level: "Medium", description: "Service handoffs and delivery dependencies may delay member-care improvements.",
        mitigation: "Review critical dependencies, care coordination and service acceptance at each release.",
      });
    }
    for (const service of await read("services")) {
      await patch("services", service.id, {
        name: cleanBupaName(service.name), owner: cleanBupaServiceCopy(service.owner),
        region: cleanBupaServiceCopy(service.region),
      });
    }
    for (const incident of await read("incidents")) {
      await patch("incidents", incident.id, {
        title: cleanBupaName(incident.title), service_name: cleanBupaName(incident.service_name || ""),
        symptom: cleanBupaServiceCopy(incident.symptom),
      });
    }
    const research = JSON.parse(config.ai_research_data || "{}");
    const updatedProjects = await read("projects");
    research.projects = updatedProjects.map(camelRow);
    // Keep source extraction immutable; the current demo research reflects the reconciled records.
    const currentSegmentKpis = await read("division_kpis");
    const currentSegmentOkrs = await read("division_okrs");
    const currentSegmentRisks = await read("division_risks");
    research.divisions = (await read("divisions")).map(d => ({
      ...camelRow(d), head: d.ceo,
      kpis: currentSegmentKpis.filter(k => k.division_id === d.id).map(camelRow),
      okrs: currentSegmentOkrs.filter(o => o.division_id === d.id).map(camelRow),
      risks: currentSegmentRisks.filter(r => r.division_id === d.id).map(camelRow),
    }));
    research.ocmData = {
      changeReadiness: `${Math.round(mean(metrics.filter(m => m.metric_key === "change_adoption").map(m => Number(m.current_value))))}%`,
      employeeEngagement: "76%", source: BUPA_DEMO_SOURCE,
      adoptionMetrics: [{ name: "Change adoption", currentValue: `${Math.round(mean(metrics.filter(m => m.metric_key === "change_adoption").map(m => Number(m.current_value))))}`, targetValue: "85", unit: "%" }],
      trainingPrograms: [{ name: "Member-service and care-coordination training", scale: "Four service lines", status: "active" }],
      stakeholderGroups: divisions.map(d => ({ name: d.name, readiness: "Engaged", impact: "Service delivery", strategy: "Weekly adoption and service-performance review" })),
      communicationPlan: [{ owner: "Transformation lead", channel: "Portfolio review", audience: "Service-line leads", frequency: "Weekly" }],
    };
    if (research.strategicPlan) {
      research.strategicPlan.name = "Bupa Member Experience and Value Delivery";
      research.strategicPlan.period = "2026–2027";
    }
    const currentKeyResults = await read("key_results");
    research.companyOkrs = (await read("okrs")).map(okr => ({
      ...camelRow(okr), keyResults: currentKeyResults.filter(kr => kr.okr_id === okr.id).map(camelRow),
    }));
    research.businessMetrics = (await read("vro_metrics")).filter(m => m.is_active).map(m => ({ name: m.label, value: m.value, unit: m.unit, source: BUPA_DEMO_SOURCE }));
    research.scopeNotes = [];
    research.currencyScopeNote = "";
    facts.bupaLinkedDemoRevision = revision;
    facts.bupaDemoProvenance = { source: BUPA_DEMO_SOURCE, currency: "GBP", horizonYears: 3, discountRate: 0.1 };
    await client.query("UPDATE white_label_configs SET ai_research_data=$2, grounded_facts=$3 WHERE id=$1", [configId, JSON.stringify(research), JSON.stringify(facts)]);
    await client.query("COMMIT");
    return { applied: true, projects: models.length, businessCases: cases.length, segmentKpis: segmentKpis.length, investment: total, roi: (totalBenefit / total - 1) * 100 };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

async function patchRow(client: PoolClient, table: string, configId: string, id: string, patch: Record<string, unknown>) {
  const columns = Object.keys(patch);
  if (![table, ...columns].every(k => /^[a-z_][a-z0-9_]*$/.test(k))) throw new Error("Invalid update identifier");
  const result = await client.query(
    `UPDATE "${table}" SET ${columns.map((c, i) => `"${c}"=$${i + 3}`).join(",")} WHERE config_id=$1 AND id=$2`,
    [configId, id, ...Object.values(patch)],
  );
  if (result.rowCount !== 1) throw new Error(`Tenant-scoped update failed: ${table}`);
}

async function reconcileObjectives(
  read: (table: string) => Promise<any[]>,
  patch: (table: string, id: string, patch: Record<string, unknown>) => Promise<unknown>,
  models: Array<{ p: any; name: string; model: ReturnType<typeof bupaProjectScenario> }>,
  segmentKpis: any[],
) {
  for (const okr of await read("division_okrs")) {
    const group = models.filter(m => m.p.division_id === okr.division_id);
    const metrics = segmentKpis.filter(k => k.division_id === okr.division_id && bupaServiceMetric(k.name)).slice(0, 2);
    await patch("division_okrs", okr.id, {
      objective: `Improve member service and delivery across ${group.length} linked projects`,
      owner: "Service-line delivery lead",
      key_results: JSON.stringify(metrics.map(k => {
        const data = bupaServiceMetric(k.name)!;
        const progress = Math.round((data.current - data.prior) / (data.target - data.prior) * 100);
        return { result: data.name, kpiId: k.id, current: data.current, baseline: data.prior, target: String(data.target), unit: data.unit, progress, source: BUPA_DEMO_SOURCE };
      })),
    });
  }
  const keyResults = await read("key_results");
  for (const okr of await read("okrs")) {
    const group = models.filter(m => m.p.division_id === okr.business_unit_id);
    const progress = Math.round(mean((group.length ? group : models).map(m => m.model.progress)));
    await patch("okrs", okr.id, {
      objective: `Improve member access and value delivery${group.length ? ` across ${group.length} linked projects` : " across the portfolio"}`,
      owner: "Portfolio delivery lead", status: "active", overall_progress: String(progress), fiscal_year: "2026", data_source: BUPA_DEMO_SOURCE,
    });
    for (const [index, kr] of keyResults.filter(k => k.okr_id === okr.id).entries()) {
      const names = ["Delivery completion", "Service adoption", "Benefit plan execution"];
      await patch("key_results", kr.id, {
        metric_name: names[index % names.length], description: `${names[index % names.length]} across the linked project portfolio.`,
        current_value: String(progress), baseline_value: "0", target_value: "100", unit: "%", progress: String(progress), trend: "up", data_source: BUPA_DEMO_SOURCE,
      });
    }
  }
}
