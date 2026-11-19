import { pool } from "./db";
import { enrichBupaGroupDelivery } from "./bupaGroupDelivery";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { bupaSegmentMetrics, bupaGeographicRevenue } from "../shared/bupaGroupRevenue";
import { buildBupaSustainability, bupaEnvironmentalTable } from "../shared/bupaGroupSustainability";
import {
  BUPA_GROUP_ID, BUPA_GROUP_PROFIT_MARKER, BUPA_GROUP_REPORT_SOURCE,
  bupaGroupControls, bupaGroupGovernance, bupaGroupReconciliation, bupaGroupRisks, bupaGroupSegments,
} from "../shared/bupaGroupReport";

const version = "report-enrichment-6";
const camel = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row)
  .map(([key, value]) => [key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase()), value]));

/** Explicit, tenant-locked enrichment; never runs at startup or touches source extractions. */
export async function enrichBupaGroup(configId: string) {
  if (configId !== BUPA_GROUP_ID) throw new Error("Bupa Group scope is required.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [config] } = await client.query("SELECT * FROM white_label_configs WHERE id=$1 FOR UPDATE", [configId]);
    if (!config || config.company_name !== "Bupa Group") throw new Error("Bupa Group identity mismatch.");
    const facts = JSON.parse(config.grounded_facts || "{}");
    if (facts.bupaGroupReport?.version === version) { await client.query("COMMIT"); return { applied: false }; }
    const read = async (table: string) => {
      if (!/^[a-z_]+$/.test(table)) throw new Error("Invalid table.");
      return (await client.query(`SELECT * FROM "${table}" WHERE config_id=$1 ORDER BY id`, [configId])).rows;
    };
    const upsert = async (table: string, id: string, values: Record<string, unknown>) => {
      const data = { id, config_id: configId, ...values }, columns = Object.keys(data);
      if (![table, ...columns].every(c => /^[a-z_][a-z0-9_]*$/.test(c))) throw new Error("Invalid identifier.");
      const result = await client.query(
        `INSERT INTO "${table}" (${columns.map(c => `"${c}"`).join(",")})
         VALUES (${columns.map((_, i) => `$${i + 1}`).join(",")})
         ON CONFLICT(id) DO UPDATE SET ${columns.filter(c => c !== "id" && c !== "config_id").map(c => `"${c}"=EXCLUDED."${c}"`).join(",")}
         WHERE "${table}".config_id=EXCLUDED.config_id RETURNING id`, Object.values(data));
      if (result.rowCount !== 1) throw new Error(`Cross-company identifier rejected: ${table}`);
    };
    const documentUrl = "/api/bupa-group/report.pdf?tenant=" + configId;
    const segmentKpis = await read("division_kpis");
    for (const segment of bupaGroupSegments) {
      const id = `${configId}-${segment.key}`;
      const profit = segment.profit === undefined ? {} : {
        profit_2024: segment.priorProfit, profit_2025: segment.profit,
        change_percent: Math.round((segment.profit / segment.priorProfit! - 1) * 100),
      };
      await upsert("divisions", id, {
        name: segment.name, description: `${segment.description}${segment.profit === undefined ? "" : ` ${BUPA_GROUP_PROFIT_MARKER}.`}`,
        ceo: segment.leader || "", color: segment.parent === "bupa-ela" ? "#009A93" : "#0079C8",
        level: segment.parent === null ? "group" : segment.parent === "bupa-group" ? "division" : "business-unit",
        parent_id: segment.parent ? `${configId}-${segment.parent}` : null,
        portfolio_id: `${configId}-annual-report`, ...profit,
      });
      const metrics = bupaSegmentMetrics(segment);
      for (const [index, kpi] of metrics.entries()) {
        // Reuse old scaffold rows rather than leaving duplicate blank cards beside reported KPIs.
        const segmentRecords = segmentKpis.filter(k => k.division_id === id);
        const previous = segmentRecords.find(k => k.name === kpi.name)
          ?? segmentRecords.filter(k => k.status === "owner-confirmation-required")[index];
        const prior = kpi.prior ?? null;
        const trend = prior === null || prior === kpi.current ? "stable" : kpi.current > prior ? "up" : "down";
        await upsert("division_kpis", previous?.id ?? `${id}-report-${kpi.key}`, {
          division_id: id, name: kpi.name, value_2023: prior === null ? null : String(prior),
          value_2024: String(kpi.current), target_2025: kpi.targetYear===2025 ? String(kpi.target) : null, unit: kpi.unit,
          trend, status: "reported", source: `${BUPA_GROUP_REPORT_SOURCE}, printed p. ${kpi.page}`,
          source_url: `${documentUrl}#page=${kpi.page+2}`, reporting_period: kpi.period??"FY2025", measured_scope: kpi.scope??segment.name, evidence_verified: true,
        });
        await upsert("kpis", `${id}-report-${kpi.key}`, {
          business_unit_id: id, project_id: null, name: `${segment.name}: ${kpi.name}`,
          description: `${kpi.name}. ${BUPA_GROUP_REPORT_SOURCE}, p. ${kpi.page}; FY2025${prior === null ? "" : ` with FY2024${kpi.unit==="GBP m"?" AER":""} comparator`}.${kpi.scope?` Scope: ${kpi.scope}.`:""}${kpi.targetYear?` Reported target: ${kpi.target} ${kpi.unit} by ${kpi.targetYear}.`:""}`,
          category: /customer|policy|occupancy|net promoter/i.test(kpi.name) ? "Customer" : /revenue|profit|cash|funds|capital/i.test(kpi.name) ? "Financial" : "Operational",
          current_value: String(kpi.current), baseline_value: prior === null ? null : String(prior),
          target_value: kpi.targetYear===2025 ? String(kpi.target) : null, unit: kpi.unit, trend, data_source: `${BUPA_GROUP_REPORT_SOURCE}, p.${kpi.page}`,
          reporting_period: "FY2025", improvement_direction: "lower" in kpi && kpi.lower ? "lower" : "higher",
          entry_origin: "source_fed", last_measured_date: "2025-12-31",
        });
      }
      // Retain superseded placeholders for audit, but omit them from the reported-results view.
      const leftovers = segmentKpis.filter(k => k.division_id === id).slice(metrics.length);
      for (const stale of leftovers) await client.query("UPDATE division_kpis SET status='superseded' WHERE id=$1 AND config_id=$2 AND evidence_verified=false AND status='owner-confirmation-required'", [stale.id, configId]);
    }
    await client.query(`UPDATE company_overview SET company_name='Bupa Group',ceo=$2,cfo=$3,
      adjusted_operating_profit_value=1009,adjusted_operating_profit_unit='GBP m',adjusted_operating_profit_year=2025,
      source=$4,updated_at=NOW() WHERE config_id=$1`,
    [configId, bupaGroupGovernance.ceo, bupaGroupGovernance.cfo, `${BUPA_GROUP_REPORT_SOURCE}, p.14; underlying profit (non-GAAP)`]);
    const existingRisks = await read("enterprise_risks");
    const categories = await read("enterprise_risk_categories");
    for (const [index, risk] of bupaGroupRisks.entries()) {
      const previous = existingRisks.find(r => r.id === `${configId}-grounded-er-${index + 1}`);
      const categoryId = previous?.category_id || `${configId}-report-risk-${risk.key}`;
      if (!categories.some(c => c.id === categoryId)) await upsert("enterprise_risk_categories", categoryId, {
        name: risk.name, subtitle: "Principal risk", icon: "Shield", color: "#0079C8",
      });
      await upsert("enterprise_risks", previous?.id || `${configId}-report-risk-${risk.key}`, {
        category_id: categoryId, name: risk.name,
        description: `${risk.description}\nMitigation: ${risk.mitigation}\nSource: ${BUPA_GROUP_REPORT_SOURCE}, p. ${risk.page}.`,
        severity: "unrated", trend: risk.trend,
      });
    }
    for (const control of bupaGroupControls) {
      await upsert("policies", `${configId}-report-policy-${control.key}`, {
        name: control.name, provider: "Bupa Group", document_id: `BUPA-AR25-P${control.page}`,
        description: control.description, source_text: `${control.description}\n${BUPA_GROUP_REPORT_SOURCE}, printed p. ${control.page}.`,
        generated_code: "", code_format: "text", kind: "policy", url: documentUrl,
        attached_agents: ["Governance Agent"],
      });
      await upsert("sops", `${configId}-report-sop-${control.key}`, {
        code: `BUPA-${control.key.toUpperCase()}`, title: control.name, category: "regulatory", regulator: "Internal",
        summary: `${control.description} Workflow summary derived from ${BUPA_GROUP_REPORT_SOURCE}, p. ${control.page}.`,
        steps: JSON.stringify(control.steps.map((action, index) => ({ order: index + 1, action, owner: /clinical/.test(control.key) ? "Clinical governance team" : "Risk and governance team" }))),
        triggers: [],
      });
    }
    const segmentRiskKeys: Record<string, string[]> = {
      "bupa-group": bupaGroupRisks.map(r => r.key),
      "bupa-apac": ["insurance", "operational", "workforce"],
      "bupa-ela": ["regulatory", "geopolitical", "operational"],
      "bupa-bgiuk": ["insurance", "cyber", "data"],
      "associate-businesses": ["insurance", "geopolitical"],
    };
    for (const [segment, riskKeys] of Object.entries(segmentRiskKeys)) {
      for (const key of riskKeys) {
        const risk = bupaGroupRisks.find(r => r.key === key)!;
        await upsert("division_risks", `${configId}-${segment}-report-risk-${key}`, {
          division_id: `${configId}-${segment}`, type: risk.name, level: "not-rated",
          description: `${risk.description} ${BUPA_GROUP_REPORT_SOURCE}, p. ${risk.page}.`,
          mitigation: risk.mitigation,
        });
      }
    }
    // Report-only enrichment must not reset existing demo delivery or human review decisions.
    const delivery = facts.bupaGroupReport?.delivery ?? await enrichBupaGroupDelivery(client, upsert);
    const { stdout } = await promisify(execFile)("python", ["scripts/extract-bupa-report.py"], {maxBuffer:4*1024*1024});
    const library = JSON.parse(stdout);
    if (!Number.isInteger(library.pageCount) || library.pages.length !== library.pageCount || !/^[a-f0-9]{64}$/.test(library.sourceHash))
      throw new Error("Annual-report evidence index is incomplete.");
    if(library.pages.some((page:any)=>typeof page.text!=="string"||page.text.includes(String.fromCharCode(0))))
      throw new Error("Annual-report evidence contains an invalid control glyph.");
    facts.bupaGroupReportLibrary = library;
    facts.bupaGroupSustainability=buildBupaSustainability(configId);
    for(const [key,name,unit,value] of bupaEnvironmentalTable) await upsert("climate_metrics",`${configId}-report-${key}`,{
      category:"Own Operations — Emissions",metric_name:name,value,unit,
      description:`Bupa Group FY2025. ${key.includes("scope3")||key.startsWith("reported")?"Scope 3 includes categories 3 and 6 only.":""}`,
      source:`${BUPA_GROUP_REPORT_SOURCE}, p.35`,
    });
    const profile = {
      version, source: BUPA_GROUP_REPORT_SOURCE, period: "FY2025", comparison: "FY2024 at actual exchange rates",
      documentUrl, segments: bupaGroupSegments, reconciliation: bupaGroupReconciliation,
      geographicRevenue: bupaGeographicRevenue,
      library: { pageCount:library.pageCount, sections:library.sections, sourceHash:library.sourceHash },
      governance: bupaGroupGovernance, risks: bupaGroupRisks, delivery,
      targets: [{ name: "Net Promoter Score", value: "100 points", year: 2027 },
        { name: "Complete customer dataset", value: "100%", year: 2027 },
        { name: "Customers supported", value: "100 million", year: 2027 }],
      deliverySource: "Synthetic demonstration; project budgets, schedules, returns and delivery states are modeled separately from reported financials.",
    };
    facts.bupaGroupReport = profile;
    const research = JSON.parse(config.ai_research_data || "{}");
    research.governanceData = bupaGroupGovernance;
    research.ocmData = {
      source: `${BUPA_GROUP_REPORT_SOURCE}, p.19`, employeeEngagement: "84 points",
      changeReadiness: "Bupa Campus and leadership development",
      adoptionMetrics: [{ name: "Employee engagement", currentValue: "84", unit: "points" }, { name: "People Pulse response rate", currentValue: "86", unit: "%" }],
      trainingPrograms: [{ name: "Bupa Campus", scale: "Group learning and leadership development", status: "active" }],
      stakeholderGroups: [{ name: "Clinical and care professionals", impact: "Connected Care and quality", strategy: "Clinical skills and workforce development", readiness: "Learning enabled" },
        { name: "Digital and data professionals", impact: "Cloud, data and AI transformation", strategy: "Bupa Campus upskilling", readiness: "Learning enabled" }],
      communicationPlan: [{ audience: "Employees", channel: "People Pulse", frequency: "November 2025 survey", owner: "People team" }],
    };
    const currentKpis = await read("division_kpis"), currentRisks = await read("division_risks"), currentOkrs = await read("division_okrs");
    research.projects = (await read("projects")).map(camel);
    research.projectFinancials = (await read("project_financials")).map(camel);
    research.divisions = (await read("divisions")).map(d => ({ ...camel(d),
      kpis: currentKpis.filter(k => k.division_id === d.id).map(camel),
      risks: currentRisks.filter(r => r.division_id === d.id).map(camel),
      okrs: currentOkrs.filter(o => o.division_id === d.id).map(camel),
    }));
    await client.query("UPDATE white_label_configs SET grounded_facts=$2,ai_research_data=$3,logo_url=$4 WHERE id=$1",
      [configId, JSON.stringify(facts), JSON.stringify(research), "/logos/bupa-global-logo.png"]);
    await client.query("COMMIT");
    return { applied: true, segments: bupaGroupSegments.length, reportKpis: currentKpis.length, risks: bupaGroupRisks.length, controls: bupaGroupControls.length };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
