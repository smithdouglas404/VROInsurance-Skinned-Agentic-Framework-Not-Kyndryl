import type { PoolClient } from "pg";
import { BUPA_GROUP_ID } from "../shared/bupaGroupReport";
import { bupaProjectScenario } from "../shared/bupaDemoScenario";

type Upsert = (table: string, id: string, values: Record<string, unknown>) => Promise<void>;
const source = "Bupa Group linked delivery demonstration";
const pounds = (value: number) => `£${(value / 1e6).toFixed(3)}M`;

/** Synthetic operating model connected to, but never represented as, FY2025 reported results. */
export async function enrichBupaGroupDelivery(client: PoolClient, upsert: Upsert) {
  const id = BUPA_GROUP_ID;
  const additions = [
    { key: "connected-care-integration", name: "Connected Care network integration", segment: "australia-health", market: "bupa-apac", budget: 6, roi: 24,
      basis: "Integrate the expanded Australian medical-centre network into Connected Care journeys; the report records 32 medical centres after 27 additions in 2025." },
    { key: "healthcare-network-access", name: "Healthcare network access improvement", segment: "lux-med", market: "bupa-ela", budget: 4.5, roi: 20,
      basis: "Improve access and care coordination across LUX MED's medical, hospital and dental network; the annual report describes customer and network growth." },
    { key: "policy-platform-modernisation", name: "Policy administration modernisation", segment: "bupa-bgiuk", market: "bupa-bgiuk", budget: 8, roi: 18,
      basis: "Modernise international policy administration to support future growth; investment in Bupa Global's policy administration technology is described on report p.14." },
  ];
  for (const item of additions) await upsert("projects", `${id}-${item.key}`, {
    name: item.name, description: item.basis, division_id: `${id}-${item.segment}`,
    portfolio_id: `${id}-annual-report`, value_stream_id: `${id}-vs-${item.market}`,
    budget_total: String(item.budget), budget_unit: "GBP m", okr_key_result: `Achieve ${item.roi}% ROI`,
    deliverables_total: 12, deliverables_done: 4,
  });
  const { rows: projects } = await client.query("SELECT * FROM projects WHERE config_id=$1 ORDER BY id", [id]);
  let investment = 0, benefit = 0, spent = 0, progressWeighted = 0;
  for (const [index, project] of projects.entries()) {
    const roi = additions.find(a => project.id === `${id}-${a.key}`)?.roi ?? [22, 28, 24][index % 3];
    const done = [4, 7, 5, 8, 3, 6][index % 6];
    const m = bupaProjectScenario({ budgetTotal: project.budget_total, okrKeyResult: `Achieve ${roi}% ROI`,
      deliverablesDone: done, deliverablesTotal: 12, okrProgress: 0 });
    investment += m.investment; benefit += m.totalBenefit; spent += m.spent; progressWeighted += m.progress * m.investment;
    const status = index % 3 === 1 ? "at-risk" : "active";
    const description = project.description.split("Source:")[0].trim();
    await upsert("projects", project.id, {
      name: project.name, description, status, priority: index % 2 ? "high" : "medium",
      start_date: "2026-07-01", end_date: "2027-12-31",
      budget_spent: String(m.spent / 1e6), budget_total: String(m.investment / 1e6), budget_unit: "GBP m",
      expected_roi: `${roi}%`, roi_value: `${roi}%`, okr_progress: m.progress,
      okr_objective: `Improve service value through ${project.name}`,
      okr_key_result: `Achieve ${roi}% ROI and complete ${done} of 12 delivery outcomes`,
      deliverables_done: done, deliverables_total: 12, predictability: `${78 + index * 2}%`,
      velocity: `${28 + index * 3}`, flow_efficiency: `${55 + index * 4}%`,
      current_pi: "2026.4", total_pis: "6", safe_stage: "Implementation",
      epic_progress: m.progress, value_status: status === "at-risk" ? "at-risk" : "on-track",
      timeline_elapsed: 5, timeline_total: 18, next_milestone: "Service acceptance and benefits review",
    });
    const { rows: [segment] } = await client.query("SELECT name FROM divisions WHERE id=$1 AND config_id=$2", [project.division_id, id]);
    const criteria = [
      { criterion: "Positive three-year return", weight: 40, score: 100, status: "met", evidence: `${roi}% expected return` },
      { criterion: "Delivery acceptance", weight: 30, score: m.progress, status: "partial", evidence: `${done} of 12 delivery outcomes` },
      { criterion: "Sponsor and finance approval", weight: 30, score: 0, status: "not-met", evidence: "Pending human review" },
    ];
    await upsert("business_cases", `${project.id}-case`, {
      name: project.name, description, category: "Digital Health", division_id: project.division_id,
      division_name: segment?.name, status: "review", governance_stage: "Business Case Review",
      sponsor: "Transformation lead", risk_level: status === "at-risk" ? "high" : "medium",
      investment: pounds(m.investment), expected_roi: `${roi}%`, npv: pounds(m.npv),
      irr: `${m.irr.toFixed(1)}%`, payback_period: `${m.paybackMonths.toFixed(1)} months`,
      score: Math.round(criteria.reduce((s,c)=>s+c.score*c.weight/100,0)),
      go_no_go_score: criteria.filter(c=>c.status==="met").length, source,
      benefit_categories: JSON.stringify([{ label: "Three-year operating benefit", value: Math.round(m.totalBenefit), type: "cost-savings" }]),
      investment_breakdown: JSON.stringify([{ category: "Technology, service delivery and contingency", capex: m.capex, opex: m.opex + m.contingency, year1: m.investment, year2: 0, year3: 0 }]),
      go_no_go_criteria: JSON.stringify(criteria), stakeholder_feedback: JSON.stringify([]),
      linked_projects: [project.id],
    });
    const { rows: [existingFinancial] } = await client.query("SELECT id FROM project_financials WHERE project_id=$1 AND config_id=$2", [project.id, id]);
    await upsert("project_financials", existingFinancial?.id ?? `${project.id}-financials`, {
      project_id: project.id, capitalex: pounds(m.capex), opex: pounds(m.opex), contingency: pounds(m.contingency),
      npv: pounds(m.npv), irr: `${m.irr.toFixed(1)}%`, payback_months: String(m.paybackMonths.toFixed(1)),
    });
    await upsert("kpis", `${project.id}-delivery-completion`, {
      project_id: project.id, business_unit_id: project.division_id, name: `${project.name}: Delivery completion`,
      category: "Delivery", current_value: String(m.progress), baseline_value: "0", target_value: "100", unit: "%",
      data_source: source, reporting_period: "2026–2027", entry_origin: "source_fed",
    });
    const {rows:[existingService]} = await client.query("SELECT id FROM services WHERE config_id=$1 AND project_id=$2 LIMIT 1",[id,project.id]);
    await upsert("services",existingService?.id ?? `${project.id}-service`,{
      name:`Service delivery · ${project.name}`,slug:`bupa-group-${project.id.slice(id.length+1)}`,
      project_id:project.id,owner:"Service operations lead",region:"Global",
      tier:"tier-2",domain:"healthcare",status:status==="at-risk"?"degraded":"healthy",
      description:`${source}: service supporting ${project.name}.`,
      slo:JSON.stringify({latencyMs:500,errorRate:0.01,availability:0.999}),
    });
    for (const policy of ["risk-appetite", "data-ai", "resilience"]) {
      const policyId = `${id}-report-policy-${policy}`;
      const { rows: existing } = await client.query("SELECT id FROM policy_project_links WHERE policy_id=$1 AND project_id=$2", [policyId, project.id]);
      if (!existing.length) await client.query("INSERT INTO policy_project_links (policy_id,project_id) VALUES ($1,$2)", [policyId, project.id]);
    }
  }
  const { rows: okrs } = await client.query("SELECT id FROM okrs WHERE config_id=$1 ORDER BY id", [id]);
  const objectives = ["Improve Connected Care access and experience", "Deliver safe and resilient digital healthcare", "Strengthen data, cloud and responsible AI", "Develop the clinical and digital workforce", "Realise sustainable transformation value"];
  for (const [index, okr] of okrs.entries()) {
    const group = projects.filter((_, n) => n % okrs.length === index);
    const relevant = group.length ? group : projects;
    const totalDone = relevant.reduce((sum,p) => sum + [4,7,5,8,3,6][projects.findIndex(x=>x.id===p.id) % 6],0);
    const progress = Math.round(totalDone / (relevant.length*12)*100);
    await client.query("UPDATE okrs SET objective=$3,owner='Transformation lead',status='active',overall_progress=$4,data_source=$5,fiscal_year='2026–2027' WHERE config_id=$1 AND id=$2",
      [id,okr.id,objectives[index % objectives.length],String(progress),source]);
    await client.query("UPDATE key_results SET description=$3,metric_name='Delivery completion',current_value=$4,target_value='100',baseline_value='0',unit='%',progress=$5,data_source=$6 WHERE config_id=$1 AND okr_id=$2",
      [id,okr.id,`${objectives[index % objectives.length]}: complete linked delivery outcomes`,String(progress),progress,source]);
  }
  const { rows: streams } = await client.query("SELECT id FROM value_streams WHERE config_id=$1", [id]);
  for (const stream of streams) {
    await client.query("UPDATE value_streams SET owner='Service transformation lead' WHERE id=$1 AND config_id=$2",[stream.id,id]);
  }
  return { projects: projects.length, investment, expectedThreeYearBenefit: benefit, spent,
    progress: Math.round(progressWeighted/investment), source, horizonYears: 3, discountRatePercent: 10 };
}
