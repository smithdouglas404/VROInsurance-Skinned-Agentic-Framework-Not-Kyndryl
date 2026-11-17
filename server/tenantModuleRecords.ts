import type { Express, Request } from "express";
import { pool } from "./db";
import { getExplicitRequestConfigId } from "./storage";
import { isTenantRecordModule, type SavedRecordGroup, type TenantModuleRecords, type TenantRecordModule } from "../shared/tenantModuleRecords";

type ReadQuery = (sql: string, values: string[]) => Promise<{ rows: Record<string, unknown>[] }>;
const collections: Record<TenantRecordModule, readonly [string, string][]> = {
  segments: [["divisions", "Business segments and service lines"], ["business_units", "Business units"], ["division_kpis", "Segment KPIs"], ["division_okrs", "Segment OKRs"], ["division_risks", "Segment risks"], ["projects", "Projects and their segment links"]],
  projects: [
    ["projects", "Projects"], ["milestones", "Milestones"], ["resources", "Project resources"], ["dependencies", "Project dependencies"],
    ["portfolios", "Portfolios"], ["value_streams", "Value streams"], ["strategic_themes", "Strategic themes"],
    ["epics", "Epics"], ["capabilities", "Capabilities"], ["features", "Features"], ["stories", "Stories"], ["tasks", "Tasks"],
    ["arts", "Agile release trains"], ["teams", "Teams"], ["program_increments", "Program increments"], ["sprints", "Sprints"],
  ],
  aiops: [["services", "Services"], ["service_dependencies", "Service dependencies"], ["incidents", "Incidents"], ["deploy_gates", "Deployment gates"], ["interventions", "Saved interventions, including simulations"], ["alerts", "Alerts"], ["project_metrics", "Project operating metrics"], ["agent_messages", "Saved agent messages"]],
  ocm: [["project_metrics", "Recorded change and adoption metrics"]],
  okrs: [["okrs", "Enterprise objectives"], ["key_results", "Enterprise key results"], ["division_okrs", "Division objectives and their key results"]],
  risk: [["enterprise_risks", "Enterprise risks"], ["enterprise_risk_categories", "Risk categories"], ["division_risks", "Division risks"], ["risks", "Project risks"]],
  governance: [["policies", "Policies"], ["deploy_gates", "Deployment gates"], ["sops", "Standard operating procedures"]],
  "business-cases": [["business_cases", "Business cases"], ["project_financials", "Project financial inputs"]],
  kpis: [["kpis", "Project KPIs"], ["division_kpis", "Division KPIs"], ["vro_metrics", "Saved value metrics"]],
};
const retainedSections: Record<TenantRecordModule, { research: string[]; facts: string[] }> = {
  segments: { research: ["divisions"], facts: [] },
  projects: { research: ["projects", "projectMilestones", "projectResources"], facts: ["initiatives"] },
  aiops: { research: ["safeHierarchy"], facts: [] },
  ocm: { research: ["ocmData"], facts: [] },
  okrs: { research: ["companyOkrs", "strategicPlan"], facts: ["strategicObjectives"] },
  risk: { research: [], facts: ["enterpriseRisks", "challenges"] },
  governance: { research: ["governanceData"], facts: ["policies"] },
  "business-cases": { research: ["projects", "projectFinancials"], facts: ["initiatives"] },
  kpis: { research: ["businessMetrics"], facts: ["financialKpis"] },
};

function savedObject(raw: unknown, label: string): Record<string, unknown> {
  if (raw == null) return {};
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`Invalid saved ${label}`);
  return parsed as Record<string, unknown>;
}

export async function loadTenantModuleRecords(
  configId: string, module: TenantRecordModule, query: ReadQuery = (sql, values) => pool.query(sql, values),
): Promise<TenantModuleRecords | null> {
  const { rows: configs } = await query(
    "SELECT id, company_name, ai_research_data FROM white_label_configs WHERE id = $1", [configId],
  );
  if (!configs[0]) return null;
  const groups: SavedRecordGroup[] = await Promise.all(collections[module].map(async ([table, label]) => {
    // Identifiers come only from the fixed registry above; the tenant is always bound.
    const filter = module === "ocm"
      ? " AND (metric_key ILIKE '%adoption%' OR metric_key ILIKE '%change%' OR metric_key ILIKE '%training%' OR metric_key ILIKE '%readiness%')"
      : "";
    const { rows } = await query(`SELECT * FROM "${table}" WHERE config_id = $1${filter} ORDER BY id`, [configId]);
    return { key: table, label, records: rows };
  }));
  const research = savedObject(configs[0].ai_research_data, "company research");
  if (module === "ocm" || module === "governance") {
    const field = module === "ocm" ? "ocmData" : "governanceData";
    const data = research[field];
    groups.unshift({
      key: field, label: module === "ocm" ? "Saved change-management plan" : "Saved governance plan",
      records: data == null ? [] : [savedObject(data, field)],
    });
  }
  if (module === "okrs") {
    const { rows } = await query(
      "SELECT id, name, division_id, business_unit_id, okr_objective, okr_key_result, okr_progress FROM projects WHERE config_id = $1 ORDER BY id", [configId],
    );
    groups.push({ key: "project_okrs", label: "Saved project objectives and key results", records: rows });
  }
  if (module === "governance") {
    const { rows } = await query(
      `SELECT links.* FROM policy_project_links links
       JOIN policies policy ON policy.id = links.policy_id
       JOIN projects project ON project.id = links.project_id
       WHERE policy.config_id = $1 AND project.config_id = $1 ORDER BY links.id`, [configId],
    );
    groups.push({ key: "policy_project_links", label: "Policy-to-project links", records: rows });
  }
  const { rows: analyses } = await query(
    "SELECT id, created_at, completed_at, result FROM document_analysis_jobs WHERE config_id = $1 AND status = 'completed' AND result IS NOT NULL ORDER BY created_at, id", [configId],
  );
  const historical = analyses.flatMap(analysis => {
    const result = savedObject(analysis.result, "document analysis");
    const originalResearch = savedObject(result.updatedResearch, "historical research");
    const facts = savedObject(result.groundedFacts, "historical source extraction");
    const sections: Record<string, unknown> = {};
    for (const key of retainedSections[module].research) {
      if (originalResearch[key] != null) sections[`original_${key}`] = originalResearch[key];
    }
    for (const key of retainedSections[module].facts) {
      if (facts[key] != null) sections[`extracted_${key}`] = facts[key];
    }
    if (!Object.keys(sections).length) return [];
    return [{
      id: analysis.id,
      name: facts.source ?? "Retained document analysis",
      captured_at: analysis.created_at,
      completed_at: analysis.completed_at,
      status: "Historical source — not adopted into current records",
      scope: "Keep the document's original company scope. Bupa Group reporting is not standalone Bupa Global performance.",
      ...sections,
    }];
  });
  if (historical.length) groups.push({
    key: "historical_sources",
    label: "Retained report analysis — separate from current records",
    records: historical,
  });
  return { configId, companyName: String(configs[0].company_name), module, groups };
}

export function registerTenantModuleRecordRoutes(
  app: Express,
  load = loadTenantModuleRecords,
  resolve: (req: Request) => Promise<string> = getExplicitRequestConfigId,
) {
  app.get("/api/tenant-records/:module", async (req, res) => {
    const module = String(req.params.module);
    if (!isTenantRecordModule(module)) return res.status(404).json({ error: "Unknown records section" });
    let configId: string;
    try { configId = await resolve(req); }
    catch { return res.status(400).json({ error: "An explicit tenant header is required" }); }
    try {
      const result = await load(configId, module);
      if (!result) return res.status(404).json({ error: "Company not found" });
      res.set("Cache-Control", "private, no-store").json(result);
    } catch (error) {
      console.error("[TenantRecords] Could not read saved module records", error);
      res.status(500).json({ error: "Could not load saved records. No records were changed." });
    }
  });
}
