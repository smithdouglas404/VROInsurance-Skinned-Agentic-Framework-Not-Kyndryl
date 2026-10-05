import { pool } from "./db";
import type { TenantDataAudit } from "../shared/dataLineage";

const cached = new Map<string, { until: number; result: TenantDataAudit }>();
const secret = /password|secret|credential|token|cookie|session|private_key/i;
const largePrivate = new Set(["ai_research_data", "uploaded_documents", "grounded_facts", "user_answers", "ai_questions"]);
const numeric = (v: unknown): number | null => {
  if (typeof v === "number") return v;
  if (typeof v !== "string" || !/^[+-]?\d+(?:\.\d+)?\s*%?$/.test(v.trim())) return null;
  return Number(v.replace("%", "").trim());
};
const href = (table: string, id: string) => table === "projects" ? `/project/${encodeURIComponent(id)}`
  : table === "services" ? `/operational-health?service=${encodeURIComponent(id)}`
  : table === "divisions" ? `/division/${encodeURIComponent(id)}` : undefined;

/** Read-only repeatable snapshot: all public tables carrying config_id, all
 * non-credential primitive fields. It evaluates structure/evidence, not whether
 * a referenced publication independently corroborates an arbitrary number. */
export async function auditTenantData(configId: string, force = false): Promise<TenantDataAudit> {
  const prior = cached.get(configId);
  if (!force && prior && prior.until > Date.now()) return prior.result;
  const client = await pool.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const config = await client.query("SELECT id, company_name FROM white_label_configs WHERE id=$1", [configId]);
    if (config.rows.length !== 1) throw new Error("Audit requires an existing explicit tenant");
    const names = await client.query("SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='config_id' ORDER BY table_name");
    const snapshots = new Map<string, Record<string, unknown>[]>();
    for (const { table_name: name } of names.rows) {
      if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error("Unexpected schema identifier");
      const rows = await client.query(`SELECT * FROM "${name}" WHERE config_id=$1`, [configId]);
      snapshots.set(name, rows.rows);
    }
    const result: TenantDataAudit = {
      configId, company: config.rows[0].company_name, assessedAt: new Date().toISOString(),
      rowsChecked: 0, fieldsChecked: 0, numericFieldsChecked: 0, tables: [], findings: [],
      limitations: [
        "Full scoped database-field inventory and relationship/numeric/evidence checks; not independent verification of company facts.",
        "Credential fields and private research/upload payloads are excluded. Global/non-tenant tables and another company's records are not audited.",
        "A source title or URL alone does not establish that a publication contains a value, its period, its unit or its organizational scope.",
        "Stored models and report references remain visible. Unavailable actuals, approvals, measurements and economic assumptions are not replaced with fabricated values.",
        "AIOps read-time fields have a separate complete field-lineage ledger in each section, including assumptions and record IDs.",
      ],
    };
    const ids = new Map([...snapshots].map(([table, rows]) => [table, new Set(rows.map(r => String(r.id)))]));
    const parents: Record<string, string[]> = {
      project_id: ["projects"], target_project_id: ["projects"], feature_id: ["features"], story_id: ["stories"],
      division_id: ["divisions"], parent_division_id: ["divisions"], portfolio_id: ["portfolios"],
      value_stream_id: ["value_streams"], art_id: ["arts"], team_id: ["teams"], epic_id: ["epics"],
      service_id: ["services"], okr_id: ["okrs"], business_unit_id: ["divisions", "business_units"],
    };
    const finding = (table: string, row: Record<string, unknown>, field: string, issue: string, severity: "high" | "medium" | "info") =>
      result.findings.push({ table, id: String(row.id ?? ""), field, issue, severity, href: href(table, String(row.id ?? "")) });
    for (const [table, rows] of snapshots) {
      const summary = { name: table, rows: rows.length, fields: 0, numericFields: 0, unavailableFields: 0, provenance: "Per-record source references/model markers inspected; no automatic verified designation." };
      for (const row of rows) {
        result.rowsChecked++;
        const source = [row.source, row.data_source, row.description, row.ai_insight, row.source_basis, row.evidence_status].filter(v => typeof v === "string").join(" ");
        const modeled = /modeled|modelled|synthetic|simulation|simulated|planning assumption|illustrative|white-label onboarding/i.test(source);
        const referenced = !!(row.data_source_url || row.source_url || row.data_source || row.source);
        function inspect(v: unknown, path: string) {
          if (secret.test(path) || largePrivate.has(path)) return;
          if (Array.isArray(v)) { v.forEach((item, i) => inspect(item, `${path}[${i}]`)); return; }
          if (v !== null && typeof v === "object" && !(v instanceof Date)) {
            Object.entries(v).forEach(([key, value]) => inspect(value, `${path}.${key}`)); return;
          }
          summary.fields++; result.fieldsChecked++;
          if (v === null || v === undefined || v === "") { summary.unavailableFields++; return; }
          const n = numeric(v);
          if (n === null) return;
          summary.numericFields++; result.numericFieldsChecked++;
          if (!Number.isFinite(n)) finding(table, row, path, "Non-finite numeric value", "high");
          if (/(?:^|_)(allocation|predictability|flow_efficiency|progress|probability_pct)(?:$|_)/.test(path) && (n < 0 || n > 100))
            finding(table, row, path, "Percentage outside 0–100; validate the unit and measure before interpreting it", "high");
          if (/budget_(?:total|spent)|effort_hours|cost_rate/.test(path) && n < 0)
            finding(table, row, path, "Negative cost/effort input requires explicit accounting interpretation", "high");
          if (!modeled && !referenced && !/id$|count|created|updated|version|sort|index/.test(path))
            finding(table, row, path, "Numeric record has no explicit source/model provenance. Stored does not mean measured.", "medium");
        }
        Object.entries(row).forEach(([key, value]) => inspect(value, key));
        for (const [field, allowed] of Object.entries(parents)) {
          const value = row[field];
          if (!value || !allowed.some(p => ids.has(p))) continue;
          if (!allowed.some(p => ids.get(p)?.has(String(value))))
            finding(table, row, field, `Reference is not present in the same tenant's ${allowed.join(" / ")} snapshot; may be stale, external or cross-tenant`, "high");
        }
        if (Array.isArray(row.linked_projects)) {
          for (const id of row.linked_projects)
            if (!ids.get("projects")?.has(String(id))) finding(table, row, "linked_projects", "Business case links to a project outside this tenant snapshot", "high");
        }
        if (table === "projects" && row.budget_total !== null && !/(?:m|million|k|thousand|b|billion|units?)$/i.test(String(row.budget_unit ?? "").trim()))
          finding(table, row, "budget_unit", "Budget currency does not establish scale; do not interpret this as millions or aggregate it", "high");
        if (/kpis|key_results/.test(table) && row.current_value != null && !modeled && (!row.reporting_period || !referenced))
          finding(table, row, "current_value", "Outcome lacks an established reporting period or source reference; not verified performance", "medium");
        if (table === "incidents") {
          if (row.status === "resolved" && !row.resolved_at) finding(table, row, "resolved_at", "Resolved incident has no resolution timestamp; cannot establish restoration duration", "high");
          if (row.resolved_at && row.started_at && new Date(String(row.resolved_at)) < new Date(String(row.started_at)))
            finding(table, row, "resolved_at", "Resolution precedes incident start", "high");
          finding(table, row, "provenance", "Stored incident is not proof of observed production impact; confirm whether it is a seeded scenario", "info");
        }
        if (table === "services") finding(table, row, "slo", "Catalog targets/status are not live telemetry; measured latency/error/availability need timestamped provider evidence", "info");
      }
      result.tables.push(summary);
    }
    const cases = snapshots.get("business_cases") ?? [];
    const returns = cases.filter(c => numeric(c.expected_roi) !== null);
    if (returns.length > 1 && new Set(returns.map(c => numeric(c.expected_roi))).size === 1)
      result.findings.push({ severity: "high", table: "business_cases", field: "expected_roi", issue: `${returns.length} cases share the same saved ROI. No project-specific cost/benefit arithmetic is established by these percentages.` });
    await client.query("COMMIT");
    cached.set(configId, { until: Date.now() + 30000, result });
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}