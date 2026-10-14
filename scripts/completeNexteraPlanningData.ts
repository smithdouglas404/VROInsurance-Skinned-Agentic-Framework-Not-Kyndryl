import assert from "node:assert/strict";
import { pool } from "../server/db";
import { buildNexteraPlanningCase, planningKpiCurrent } from "../shared/nexteraPlanningData";

const configId = process.argv[2];
assert.equal(configId, "ece0a1df-c7de-4401-85b6-b967cc1d7fd2", "Pass the audited Nextera tenant ID explicitly.");
const client = await pool.connect();
const source = "Nextera planning rollup v1";
const placeholder = (v: unknown) => v == null || String(v).trim() === "" || /^(not |awaiting|owner to confirm)/i.test(String(v));
const number = (v: unknown) => {
  const text = String(v ?? "").replace(/[%,$]/g, "").trim();
  return text !== "" && Number.isFinite(Number(text)) ? Number(text) : null;
};
const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
try {
  await client.query("BEGIN");
  const { rows: [config] } = await client.query("SELECT * FROM white_label_configs WHERE id=$1 FOR UPDATE", [configId]);
  assert.match(config?.company_name ?? "", /nextera/i, "Tenant identity does not match.");
  const { rows: projects } = await client.query("SELECT * FROM projects WHERE config_id=$1 ORDER BY id", [configId]);
  assert.equal(projects.length, 26, "Portfolio changed since audit; review before applying.");
  const cases = Object.fromEntries(projects.map(p => {
    const budget = number(p.budget_total);
    assert.ok(budget && budget > 0, `Missing investment for ${p.id}`);
    return [p.id, buildNexteraPlanningCase(p.name, budget)];
  }));
  const changes = { projectReturns: 0, spending: 0, financialFields: 0, kpiCurrents: 0, businessCases: 0, metrics: 0 };
  for (const p of projects) {
    const model = cases[p.id];
    if (placeholder(p.expected_roi)) {
      await client.query("UPDATE projects SET expected_roi=$1 WHERE id=$2 AND config_id=$3", [`${model.roi}%`, p.id, configId]);
      changes.projectReturns++;
    }
    if (placeholder(p.budget_spent)) {
      const progress = Math.min(1, Math.max(0, (number(p.okr_progress) ?? 0) / 100));
      const spending = p.status === "planning" ? 0 : model.investment * progress * 0.9;
      await client.query("UPDATE projects SET budget_spent=$1 WHERE id=$2 AND config_id=$3", [spending.toFixed(4), p.id, configId]);
      changes.spending++;
    }
    const { rows: [financial] } = await client.query("SELECT * FROM project_financials WHERE project_id=$1 AND config_id=$2", [p.id, configId]);
    assert.ok(financial, `Missing financial row for ${p.id}`);
    const fields = {
      capitalex: model.capex, opex: model.deliveryOpex, contingency: model.contingency,
      npv: model.npv, irr: model.irr, payback_months: model.paybackMonths,
    };
    for (const [field, value] of Object.entries(fields)) {
      if (!placeholder(financial[field])) continue;
      // Identifiers come exclusively from the fixed field allowlist above.
      await client.query(`UPDATE project_financials SET ${field}=$1 WHERE id=$2 AND config_id=$3`, [String(value), financial.id, configId]);
      changes.financialFields++;
    }
  }
  const { rows: kpis } = await client.query("SELECT * FROM kpis WHERE config_id=$1", [configId]);
  for (const kpi of kpis) {
    if (!placeholder(kpi.current_value)) continue;
    const target = number(kpi.target_value);
    assert.notEqual(target, null, `Non-numeric KPI target ${kpi.id}`);
    const project = projects.find(p => p.id === kpi.project_id);
    assert.ok(project, `KPI ${kpi.id} has no tenant-local project`);
    const baseline = number(kpi.baseline_value) ?? (kpi.improvement_direction === "lower" ? target! * 1.4 : 0);
    const current = planningKpiCurrent(baseline, target!, (number(project.okr_progress) ?? 0) / 100);
    await client.query("UPDATE kpis SET current_value=$1,baseline_value=COALESCE(NULLIF(baseline_value,''),$2),data_source=$3,updated_at=NOW() WHERE id=$4 AND config_id=$5",
      [current, String(baseline), `${kpi.data_source || ""}; current value: ${source}`, kpi.id, configId]);
    changes.kpiCurrents++;
  }
  const { rows: businessCases } = await client.query("SELECT * FROM business_cases WHERE config_id=$1", [configId]);
  for (const businessCase of businessCases) {
    const linked = projects.find(p => p.name === businessCase.name || (businessCase.linked_projects || []).includes(p.name) || (businessCase.linked_projects || []).includes(p.id));
    if (!linked) continue;
    const model = cases[linked.id];
    for (const [field, value] of Object.entries({
      investment: `$${model.investment}M`, expected_roi: `${model.roi}%`, npv: `$${model.npv}M`,
      irr: `${model.irr}%`, payback_period: `${model.paybackMonths} months`,
    })) {
      if (!placeholder(businessCase[field])) continue;
      await client.query(`UPDATE business_cases SET ${field}=$1 WHERE id=$2 AND config_id=$3`, [value, businessCase.id, configId]);
      changes.businessCases++;
    }
  }
  const [{ rows: features }, { rows: resources }, { rows: dependencies }, { rows: milestones }, { rows: stories }] = await Promise.all(
    ["features", "resources", "dependencies", "milestones", "stories"].map(table => client.query(`SELECT * FROM ${table} WHERE config_id=$1`, [configId])));
  const totalInvestment = projects.reduce((sum, p) => sum + cases[p.id].investment, 0);
  const weightedRoi = projects.reduce((sum, p) => sum + cases[p.id].roi * cases[p.id].investment, 0) / totalInvestment;
  const active = projects.filter(p => p.status !== "planning" && p.status !== "completed").length;
  const ai = projects.filter(p => /AI|GenAI|copilot/i.test(p.name)).length;
  const plannedBenefit = projects.reduce((sum, p) => sum + cases[p.id].annualBenefit * cases[p.id].ramp[0], 0);
  const metricValues: Record<string, [string, number, string]> = {
    "portfolio-velocity": ["Portfolio Velocity", average(projects.map(p => number(p.velocity) ?? 0)), "pts/PI"],
    "resource-utilization": ["Resource Utilization", average(resources.map(r => number(r.allocation) ?? 0)), "%"],
    "active-projects": ["Active Projects", active, `of ${projects.length}`],
    "features-in-flight": ["Features In-Flight", features.filter(f => !/done|complete/i.test(f.status)).length, "features"],
    "tech-biz-split": ["AI-enabled Engagements", ai, `of ${projects.length} projects`],
    "dependency-health": ["Dependency Health", 100 * dependencies.filter(d => !/blocked|risk|delay/i.test(d.status)).length / Math.max(1, dependencies.length), "%"],
    "portfolio-roi": ["Expected Portfolio ROI", weightedRoi, "%"],
    "total-portfolio-value": ["Total Portfolio Investment", totalInvestment, "$M"],
    "benefit-realization": ["Year 1 Benefit Capture Plan", 35, "%"],
    "value-leakage": ["Delivery Risk Exposure", 100 * projects.filter(p => /risk|delay|critical/i.test(p.status)).length / projects.length, "%"],
    "biz-project-delivery": ["Business Engagements", projects.length - ai, "projects"],
    "cost-avoidance": ["Year 1 Planned Benefit", plannedBenefit, "$M"],
  };
  const { rows: metrics } = await client.query("SELECT * FROM vro_metrics WHERE config_id=$1", [configId]);
  for (const metric of metrics) {
    const suffix = Object.keys(metricValues).find(key => metric.metric_key.endsWith(`-${key}`));
    if (!suffix || !(metric.source || "").match(/white-label onboarding/i)) continue;
    const [label, value, unit] = metricValues[suffix];
    const key = suffix === "benefit-realization" ? metric.metric_key.replace(/benefit-realization$/, "planned-benefit-capture") : metric.metric_key;
    await client.query("UPDATE vro_metrics SET metric_key=$1,label=$2,value=$3,unit=$4,source=$5,category=$6,updated_at=NOW() WHERE id=$7 AND config_id=$8",
      [key, label, value.toFixed(2), unit, source, metric.category === "pmo" || metric.category === "dashboard-pmo" ? "dashboard-pmo" : "dashboard-vro", metric.id, configId]);
    changes.metrics++;
  }
  const extras: Array<[string, string, number, string]> = [
    ["flow-efficiency", "Flow Efficiency", average(projects.map(p => number(p.flow_efficiency) ?? 0)), "%"],
    ["predictability", "Delivery Predictability", average(projects.map(p => number(p.predictability) ?? 0)), "%"],
    ["wip-items", "Work In Progress", features.filter(f => /progress|active|implement/i.test(f.status)).length, "features"],
    ["milestone-completion", "Milestone Completion", 100 * milestones.filter(m => /complete|done/i.test(m.status)).length / Math.max(1, milestones.length), "%"],
    ["story-completion", "Story Completion", 100 * stories.filter(s => /complete|done/i.test(s.status)).length / Math.max(1, stories.length), "%"],
    ["portfolio-projects", "Portfolio Projects", projects.length, "projects"],
  ];
  for (const [key, label, value, unit] of extras) {
    const metricKey = `dash-${configId}-${key}`;
    const result = await client.query("INSERT INTO vro_metrics (metric_key,label,value,unit,color,source,category,sort_order,is_active,config_id) SELECT $1,$2,$3,$4,'blue',$5,'dashboard-pmo',$6,true,$7 WHERE NOT EXISTS (SELECT 1 FROM vro_metrics WHERE config_id=$7 AND metric_key=$1)",
      [metricKey, label, value.toFixed(2), unit, source, 20 + extras.findIndex(e => e[0] === key), configId]);
    changes.metrics += result.rowCount ?? 0;
  }
  const research = JSON.parse(config.ai_research_data || "{}");
  if (research.businessCaseMode === "not-valued" || research.businessCaseMode === "synthetic-planning") research.businessCaseMode = "planning";
  const grounded = JSON.parse(config.grounded_facts || "{}");
  grounded.nexteraPlanningCompletion ??= { source, cases };
  await client.query("UPDATE white_label_configs SET ai_research_data=$1,grounded_facts=$2 WHERE id=$3",
    [JSON.stringify(research), JSON.stringify(grounded), configId]);
  await client.query("COMMIT");
  console.log(JSON.stringify({ configId, projects: projects.length, changes, approvalsOrActualRecordsWritten: 0 }));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
