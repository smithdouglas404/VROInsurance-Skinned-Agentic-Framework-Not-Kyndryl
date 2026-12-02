import type { PoolClient } from "pg";
import { pool } from "./db";
import {
  METLIFE_COMPANY_NAME, METLIFE_CONFIG_ID, METLIFE_EXECUTIVES, METLIFE_NEWS, METLIFE_PROFILE_VERSION,
  METLIFE_PROJECTS, METLIFE_REVIEWED_AT, METLIFE_RISKS, METLIFE_SEGMENT_KPIS, METLIFE_SOURCES, METLIFE_VALUE_STREAMS, cite,
} from "../shared/metlifeProfile";

const camel = (row: Record<string, unknown>) => Object.fromEntries(Object.entries(row)
  .map(([key, value]) => [key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase()), value]));

/** Replace an old project name, and truncated word-prefixes of it (3+ words), inside generated text. */
export function renameInText(text: string, oldName: string, newName: string): string {
  if (!text) return text;
  let out = text.split(oldName).join(newName);
  const words = oldName.split(/\s+/);
  for (let n = words.length - 1; n >= 3; n--) {
    const prefix = words.slice(0, n).join(" ");
    out = out.replace(new RegExp(`${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[.\\s,;:)]|$)`, "g"), newName);
  }
  return out;
}

function projectDescription(p: (typeof METLIFE_PROJECTS)[number]) {
  const label = p.basis === "reported" ? "Reported initiative (delivery plan modeled)" : "Modeled proposal (not company-reported)";
  return `${p.summary}\nBasis: ${label}. Source: ${p.source}.`;
}

const CHILD_TABLES = ["business_cases", "projects", "milestones", "stories", "interventions", "dependencies", "resources", "features"] as const;
const SKIP_COLUMNS = new Set(["id", "config_id", "project_id", "feature_id", "name", "description"]);

/**
 * Carry a project rename through every generated text column of the project's
 * own row and its child rows, keeping ids. Names and descriptions of the
 * project and features are set by the caller; child names are rewritten here.
 */
export async function propagateProjectRename(client: PoolClient, C: string, slug: string, oldName: string, newName: string,
  featureRenames: Array<[string, string]>) {
  const id = `${C}-${slug}`;
  const short = oldName.split(/\s+/)[0], shortNew = newName.split(/[\s:&]+/)[0];
  const swap = (text: string) => {
    let out = renameInText(text, oldName, newName);
    for (const [from, to] of featureRenames) out = out.split(from).join(to);
    return out;
  };
  for (const table of CHILD_TABLES) {
    const { rows: columns } = await client.query(`SELECT column_name FROM information_schema.columns
      WHERE table_name=$1 AND table_schema='public' AND data_type IN ('text','character varying','jsonb')`, [table]);
    const cols = columns.map(c => c.column_name as string)
      .filter(c => !SKIP_COLUMNS.has(c) || (!["projects", "features", "business_cases"].includes(table) && (c === "name" || c === "description")));
    if (!cols.length) continue;
    const scope = table === "features" || table === "business_cases" || table === "projects" ? "id" : "project_id";
    const key = table === "business_cases" ? `${C}-bc-${slug}` : table === "features" ? `${id}-feat-%` : id;
    const rows = (await client.query(`SELECT id, ${cols.map(c => `"${c}"`).join(",")} FROM "${table}" WHERE ${scope} LIKE $1 AND config_id=$2`, [key, C])).rows;
    for (const row of rows) {
      const patch: Record<string, string> = {};
      for (const c of cols) {
        if (row[c] === null || row[c] === undefined) continue;
        const original = typeof row[c] === "string" ? row[c] : JSON.stringify(row[c]);
        let v = swap(original);
        if (table === "resources" && c === "name") v = v.replace(new RegExp(` - ${short}$`), ` - ${shortNew}`);
        if (v !== original) patch[c] = v;
      }
      const keys = Object.keys(patch);
      if (keys.length) await client.query(`UPDATE "${table}" SET ${keys.map((k, i) => `"${k}"=$${i + 3}`).join(",")} WHERE id=$1 AND config_id=$2`,
        [row.id, C, ...keys.map(k => patch[k])]);
    }
  }
}

/** Put a project on its segment's ART/team and replace the generic provenance note. */
export async function alignProjectStructure(client: PoolClient, C: string, p: (typeof METLIFE_PROJECTS)[number]) {
  const id = `${C}-${p.slug}`, vsId = `${C}-vs-${p.segment}`;
  const { rows: [current] } = await client.query(`SELECT art_id FROM projects WHERE id=$1 AND config_id=$2`, [id, C]);
  const { rows: arts } = await client.query(`SELECT id, name FROM arts WHERE config_id=$1 AND value_stream_id=$2 AND id NOT LIKE '%-delivery-scope' ORDER BY id`, [C, vsId]);
  const art = arts.find(a => a.id === current?.art_id) ?? arts[0];
  if (!art) throw new Error(`No ART for ${p.segment}`);
  const { rows: [team] } = await client.query(`SELECT id FROM teams WHERE config_id=$1 AND art_id=$2 ORDER BY id LIMIT 1`, [C, art.id]);
  const insight = p.basis === "reported"
    ? `Reported initiative; source: ${p.source}. Budget, dates, velocity and progress are modeled planning data, not company-reported actuals.`
    : `Modeled proposal, not company-reported; context source: ${p.source}. Budget, dates, velocity and progress are modeled planning data.`;
  await client.query(`UPDATE projects SET business_unit_id=$3, art_id=$4, art_name=$5, team_id=$6, epic_name=$7, ai_insight=$8 WHERE id=$1 AND config_id=$2`,
    [id, C, `${C}-${p.segment}`, art.id, art.name, team?.id ?? null, p.features[0], insight]);
  await client.query(`UPDATE resources SET team=$3 WHERE config_id=$1 AND project_id=$2`, [C, id, `${p.name.split(":")[0].split(" (")[0]} Team`]);
}

/**
 * Explicit, tenant-locked MetLife enrichment. Rebuilds generic projects in
 * place (IDs kept), names MetLife value streams, writes reported segment KPIs,
 * risk factors, dated news/M&A and a grounded executive overview. Never runs
 * at startup and never touches other tenants.
 */
export async function enrichMetlife(configId: string) {
  if (configId !== METLIFE_CONFIG_ID) throw new Error("MetLife tenant scope is required.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [config] } = await client.query("SELECT * FROM white_label_configs WHERE id=$1 FOR UPDATE", [configId]);
    if (!config || config.company_name !== METLIFE_COMPANY_NAME) throw new Error("MetLife identity mismatch.");
    const facts = JSON.parse(config.grounded_facts || "{}");
    if (facts.metlifeProfile?.version === METLIFE_PROFILE_VERSION) { await client.query("COMMIT"); return { applied: false }; }
    const result = await applyProfile(client, configId, facts, JSON.parse(config.ai_research_data || "{}"));
    await client.query("COMMIT");
    return { applied: true, ...result };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

async function applyProfile(client: PoolClient, C: string, facts: any, research: any) {
  const q = (sql: string, params: unknown[]) => client.query(sql, params);
  const read = async (table: string) => (await q(`SELECT * FROM "${table}" WHERE config_id=$1 ORDER BY id`, [C])).rows;
  const projects = await read("projects");
  const divisions = await read("divisions");
  const divisionName = (seg: string) => divisions.find(d => d.id === `${C}-${seg}`)?.name;
  for (const seg of Object.keys(METLIFE_VALUE_STREAMS)) if (!divisionName(seg)) throw new Error(`Missing MetLife segment ${seg}`);

  // Value streams: rename in place, keeping ids (ART/epic links stay intact).
  for (const [seg, vs] of Object.entries(METLIFE_VALUE_STREAMS)) {
    const r = await q(`UPDATE value_streams SET name=$3, description=$4, value_proposition=$5, customer_segment=$6, updated_at=NOW()
      WHERE id=$1 AND config_id=$2`, [`${C}-vs-${seg}`, C, vs.name, vs.description, vs.valueProposition, vs.customerSegment]);
    if (r.rowCount !== 1) throw new Error(`Missing MetLife value stream for ${seg}`);
  }

  const epics = await read("epics");
  const realism = facts.projectRealism ?? {};
  let renamed = 0, created = 0;
  for (const p of METLIFE_PROJECTS) {
    const id = `${C}-${p.slug}`, divisionId = `${C}-${p.segment}`, vsId = `${C}-vs-${p.segment}`;
    const description = projectDescription(p);
    const existing = projects.find(r => r.id === id);
    if (p.isNew && !existing) {
      const plan = p.plan!;
      await q(`INSERT INTO projects (id, config_id, name, description, status, priority, start_date, end_date, budget_total, budget_spent, budget_unit,
          division_id, value_stream_id, okr_objective, okr_key_result, okr_progress, project_type, predictability, velocity, flow_efficiency,
          scope_delivered, scope_total, timeline_elapsed, timeline_total, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'$m',$11,$12,$13,$14,$15,'business',$16,$17,$18,$19,$20,$21,$22,NOW())`,
        [id, C, p.name, description, plan.status, plan.priority, plan.start, plan.end, String(plan.budget),
          String(Math.round(plan.budget * (plan.status === "planning" ? 0.02 : 0.18) * 10) / 10),
          divisionId, vsId, p.okrObjective, p.okrKeyResult, plan.status === "planning" ? 0 : 15,
          plan.status === "planning" ? null : "74%", plan.status === "planning" ? null : "12", plan.status === "planning" ? null : "52%",
          plan.status === "planning" ? 0 : 3, 18, plan.status === "planning" ? 0 : 2, 12]);
      await q(`INSERT INTO project_financials (id, project_id, config_id, capitalex, opex, contingency, npv, irr, payback_months, created_at)
        VALUES (gen_random_uuid(), $1, $2, $3, $3, $3, $4, $4, $4, NOW())`,
        [id, C, "Not disclosed — owner confirmation required", "Not valued — source-backed cash-flow inputs unavailable"]);
      for (const [i, name] of p.features.entries()) {
        await q(`INSERT INTO features (id, project_id, name, description, status, story_points, completed_points, priority, config_id, created_at)
          VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8,NOW()) ON CONFLICT (id) DO NOTHING`,
          [`${id}-feat-${i + 1}`, id, name, `${name} for ${p.name}. Modeled planning scope.`, i === 0 && plan.status !== "planning" ? "in-progress" : "planned", 13, plan.priority, C]);
      }
      await alignProjectStructure(client, C, p);
      created++;
      continue;
    }
    if (!existing) throw new Error(`Expected existing MetLife project ${p.slug}`);
    const oldName: string = existing.name;
    await q(`UPDATE projects SET name=$3, description=$4, division_id=$5, value_stream_id=$6, okr_objective=$7, okr_key_result=$8
      WHERE id=$1 AND config_id=$2`, [id, C, p.name, description, divisionId, vsId, p.okrObjective, p.okrKeyResult]);
    // Generated child records repeat the project/feature names; carry the rename through without changing ids.
    const features = (await q(`SELECT id, name FROM features WHERE project_id=$1 AND config_id=$2 ORDER BY id`, [id, C])).rows;
    const featureRenames: Array<[string, string]> = [];
    for (const f of features) {
      const n = Number(f.id.match(/-feat-(\d+)$/)?.[1]);
      const next = p.features[n - 1];
      if (!next) continue;
      featureRenames.push([f.name, next]);
      await q(`UPDATE features SET name=$3, description=$4 WHERE id=$1 AND config_id=$2`, [f.id, C, next, `${next} for ${p.name}. Modeled planning scope.`]);
    }
    await propagateProjectRename(client, C, p.slug, oldName, p.name, featureRenames);
    await alignProjectStructure(client, C, p);
    // Other projects' dependency text may name this project by slug or old name.
    await q(`UPDATE dependencies SET name=replace(replace(name,$3,$4),$5,$4), description=replace(replace(description,$3,$4),$5,$4)
      WHERE config_id=$1 AND project_id<>$2 AND (name LIKE '%'||$3||'%' OR name LIKE '%'||$5||'%' OR description LIKE '%'||$3||'%' OR description LIKE '%'||$5||'%')`,
      [C, id, p.slug, p.name, oldName]);
    await q(`UPDATE business_cases SET name=$3, description=$4, division_id=$5, division_name=$6 WHERE id=$1 AND config_id=$2`,
      [`${C}-bc-${p.slug}`, C, p.name, description, divisionId, divisionName(p.segment)]);
    const aliases = [oldName, oldName.replace("Retirement Income", "Retirement and Income")];
    for (const e of epics) {
      const base = e.name.replace(/ Delivery Epic$/, "");
      if (!aliases.includes(base)) continue;
      await q(`UPDATE epics SET name=$3, description=$4, value_stream_id=$5, hypothesis=$6, expected_outcome=$7, owner='Portfolio Product Management',
          mvp=$8, acceptance_criteria=$9, updated_at=NOW() WHERE id=$1 AND config_id=$2`,
        [e.id, C, e.name.endsWith(" Delivery Epic") ? `${p.name} Delivery Epic` : p.name, p.summary, vsId,
          `If ${p.name} is delivered, then MetLife advances: ${p.okrObjective}.`, p.okrKeyResult,
          `First production release of ${p.features[0].toLowerCase()} for ${p.name}.`, `${p.okrKeyResult}. Delivery plan is modeled.`]);
    }
    const key = oldName.toLowerCase();
    if (realism[key]) { realism[p.name.toLowerCase()] = { ...realism[key], okrObjective: p.okrObjective, okrKeyResult: p.okrKeyResult }; delete realism[key]; }
    renamed++;
  }
  facts.projectRealism = realism;

  // Reported segment KPIs reuse existing scaffold rows; unverified leftovers are kept but superseded.
  const kpis = await read("division_kpis");
  let reportedKpis = 0;
  for (const [seg, list] of Object.entries(METLIFE_SEGMENT_KPIS)) {
    const divisionId = `${C}-${seg}`;
    const rows = kpis.filter(k => k.division_id === divisionId);
    const reusable = rows.filter(k => !k.evidence_verified);
    const used = new Set<string>();
    for (const [i, k] of list.entries()) {
      // Re-runs reuse the row already written for this KPI; first runs reuse scaffold rows.
      const prior = rows.find(r => r.name === k.name && r.evidence_verified && !used.has(r.id))
        ?? reusable.filter(r => !used.has(r.id))[0];
      if (prior) used.add(prior.id);

      const values = [k.name, String(k.prior), String(k.current), k.unit, k.current >= k.prior ? "up" : "down", "reported",
        cite(k.doc, k.page), k.period === "3Q26" ? "3Q26 (three months to 30 Sep 2026) vs 3Q25" : `${k.period} vs ${k.priorPeriod}`, divisionName(seg)];
      if (prior) {
        await q(`UPDATE division_kpis SET name=$3, value_2023=$4, value_2024=$5, unit=$6, trend=$7, status=$8, source=$9, reporting_period=$10,
          measured_scope=$11, target_2025=NULL, evidence_verified=true WHERE id=$1 AND config_id=$2`, [prior.id, C, ...values]);
      } else {
        await q(`INSERT INTO division_kpis (id, config_id, division_id, name, value_2023, value_2024, unit, trend, status, source, reporting_period, measured_scope, evidence_verified, created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,NOW()) ON CONFLICT (id) DO NOTHING`, [`${divisionId}-report-${k.key}`, C, divisionId, ...values]);
      }
      reportedKpis++;
    }
    for (const stale of reusable.filter(r => !used.has(r.id))) {
      await q(`UPDATE division_kpis SET status='superseded' WHERE id=$1 AND config_id=$2 AND evidence_verified=false`, [stale.id, C]);
    }
  }

  for (const risk of await read("enterprise_risks")) {
    const key = Object.keys(METLIFE_RISKS).find(k => risk.name.startsWith(k));
    if (!key) continue;
    const r = METLIFE_RISKS[key];
    await q(`UPDATE enterprise_risks SET name=$3, description=$4, severity='unrated' WHERE id=$1 AND config_id=$2`,
      [risk.id, C, `${key}: ${r.name}`, `${r.description}\nSource: ${cite("ar", r.page)} (Risk Factors).`]);
  }

  // Dated news, M&A and risk-transfer transactions shown in the company profile.
  const source = (key: string) => METLIFE_NEWS.find(n => n.key === key)!;
  const deal = (key: string) => { const n = source(key); return `${n.summary} Source: ${n.url}`; };
  facts.acquisitions = [
    { name: "PineBridge Investments", completed: "2025-12-30", location: "Global", description: deal("pinebridge"),
      rationale: "Adds scale and broadens MIM's global products and distribution (New Frontier: accelerate growth in asset management)." },
    { name: "Mesirow fixed income and equity portfolio management teams (~$6B)", announced: "2025-01-08", location: "Chicago, U.S.", description: deal("mesirow"),
      rationale: "Expands MIM's third-party fixed income and equity capabilities." },
  ];
  facts.divestitures = [
    { name: "Variable annuity risk transfer to Talcott", date: "Completed 2025-12-01", value: "$10B", description: deal("talcott") },
    { name: "Chariot Re reinsurance (initial transaction)", date: "2025-07-01", value: "~$10B", description: deal("chariot-launch") },
    { name: "Chariot Re — Japanese USD policies", date: "2026-10-13", value: "~US$1.6B", description: deal("chariot-japan") },
  ];
  facts.additionalExecutives = METLIFE_EXECUTIVES;
  facts.metlifeNews = METLIFE_NEWS;
  const vsNames = Array.isArray(facts.valueStreamNames) ? facts.valueStreamNames : [];
  for (const entry of vsNames) {
    const seg = Object.keys(METLIFE_VALUE_STREAMS).find(s => entry.id === `${C}-vs-${s}`);
    if (seg) Object.assign(entry, { name: METLIFE_VALUE_STREAMS[seg].name, description: METLIFE_VALUE_STREAMS[seg].description });
  }
  facts.metlifeProfile = {
    version: METLIFE_PROFILE_VERSION, reviewedAt: METLIFE_REVIEWED_AT, sources: METLIFE_SOURCES,
    note: "Reported figures cite document, printed page and period. Project budgets, dates, status and OKR progress are modeled planning data.",
  };

  // Keep the research seed aligned so a later re-apply does not bring back generic projects.
  const seeds: any[] = Array.isArray(research.projects) ? research.projects : [];
  for (const p of METLIFE_PROJECTS) {
    const seed = seeds.find(s => s.id === p.slug);
    const patch = { name: p.name, description: projectDescription(p), divisionId: p.segment,
      source: p.basis === "reported" ? `reported: ${p.source}` : `modeled proposal: ${p.source}` };
    if (seed) {
      Object.assign(seed, patch);
      if (Array.isArray(seed.features)) seed.features.forEach((f: any, i: number) => { if (p.features[i]) f.name = p.features[i]; });
    } else if (p.plan) {
      seeds.push({ id: p.slug, ...patch, type: "business", status: p.plan.status, priority: p.plan.priority, startDate: p.plan.start,
        endDate: p.plan.end, budgetTotal: String(p.plan.budget), budgetUnit: "$m", dependsOn: [], features: p.features.map(name => ({ name })) });
    }
  }
  research.projects = seeds;
  research.governanceData = { ...(research.governanceData ?? {}), executiveOfficersSource: cite("ar", 25) };

  await q(`INSERT INTO executive_insights (id, config_id, headline, portfolio_health, health_summary, key_risks, opportunities, recommendations, kpi_highlights, generated_at)
    VALUES (gen_random_uuid(), $1, $2, 'amber', $3, $4, $5, $6, $7, NOW())`, [C, ...metlifeInsight(C)]);

  await q("UPDATE white_label_configs SET grounded_facts=$2, ai_research_data=$3 WHERE id=$1", [C, JSON.stringify(facts), JSON.stringify(research)]);
  const current = await read("projects");
  return { renamed, created, reportedKpis, projects: current.length, research: camel({ project_count: seeds.length }) };
}

/** Executive overview built only from figures printed in the cited documents. */
export function metlifeInsight(C: string): [string, string, string, string, string, string] {
  // Only figures stored as verified segment KPIs (current and comparator) are cited,
  // so the executive narrative guard can trace every number to the database.
  const pid = (slug: string) => `${C}-${slug}`;
  const headline = "MetLife's 3Q26 segment adjusted earnings excluding notable items were led by Asia ($550M, up from $470M) and Group Benefits ($523M, up from $458M); MetLife Investment Management AUM reached $723,441M after the PineBridge acquisition.";
  const health = "Reported segment results improved year on year in 3Q26: EMEA rose to $114M from $88M and Retirement and Income Solutions to $478M from $428M. Two signals need attention: Asia sales declined on a constant-currency basis, and Latin America earnings ($229M versus $223M) declined at constant exchange rates. Project delivery figures are modeled planning data.";
  const keyRisks = [
    { title: "Asia sales momentum", severity: "medium", linkedProjectId: pid("asia-market-growth-initiative"), linkedEntity: "Asia",
      impact: "Asia sales declined on a constant-currency basis in 3Q26 even though adjusted earnings rose to $550M.",
      mitigation: "Prioritize agency and bancassurance productivity in the Asia Growth Program." },
    { title: "Latin America market sensitivity", severity: "medium", linkedProjectId: pid("latam-earnings-resilience-review"), linkedEntity: "Latin America",
      impact: "3Q26 earnings were $229M versus $223M as reported but declined at constant exchange rates, with equity markets the unfavorable driver.",
      mitigation: "Run the earnings resilience review on currency and equity sensitivity." },
    { title: "EU AI Act general application", severity: "medium", linkedProjectId: pid("emea-regulatory-compliance-transformation"), linkedEntity: "EMEA",
      impact: "The annual report notes general application of the EU AI Act from August of this year.",
      mitigation: "Complete the AI system inventory and controls in the EMEA readiness project." },
    { title: "Chile pension reform", severity: "low", linkedProjectId: pid("latam-chile-pension-reform-readiness"), linkedEntity: "Latin America",
      impact: "Competitive bidding for a share of certain pension accounts is expected to begin next year.",
      mitigation: "Prepare bidding readiness and member-retention actions." },
  ];
  const opportunities = [
    { title: "Scale MIM after PineBridge", potentialValue: "Institutional client AUM of $307,962M, up from $212,390M a year earlier",
      action: "Complete platform and distribution integration.", linkedProjectId: pid("metlife-investment-management-capability-build"), linkedEntity: "MetLife Investment Management" },
    { title: "Pension risk transfer and longevity growth", potentialValue: "Retirement and Income Solutions total adjusted revenues of $4,420M in 3Q26, up from $3,403M",
      action: "Industrialize bid-to-annuity onboarding for large transfers such as Kodak.", linkedProjectId: pid("retirement-income-solutions-expansion"), linkedEntity: "Retirement and Income Solutions" },
    { title: "Capital release through Chariot Re", potentialValue: "Chariot Re's fourth transaction, its first on Japanese U.S. dollar policies",
      action: "Use the partnership for further in-force blocks.", linkedProjectId: pid("asia-japan-usd-policy-reinsurance"), linkedEntity: "Asia" },
  ];
  const recommendations = [
    { action: "Review Asia distribution productivity with the regional leadership team", priority: "high",
      rationale: "Earnings grew while constant-currency sales declined; future earnings depend on new business." },
    { action: "Confirm Latin America currency and equity sensitivities", priority: "medium",
      rationale: "Reported earnings growth became a decline at constant exchange rates." },
    { action: "Track the enterprise direct expense ratio against its reported targets", priority: "medium",
      rationale: "The Direct Expense Ratio Efficiency Program carries the reported targets and the latest quarterly ratio." },
  ];
  const kpiHighlights = [
    { name: "Asia adjusted earnings excl. notable items", status: "on-track", delta: "$550M vs $470M (3Q26 vs 3Q25)" },
    { name: "EMEA adjusted earnings excl. notable items", status: "on-track", delta: "$114M vs $88M (3Q26 vs 3Q25)" },
    { name: "MIM total AUM", status: "on-track", delta: "$723,441M vs $632,594M (30 Sep 2026 vs 30 Sep 2025)" },
    { name: "Latin America adjusted earnings excl. notable items", status: "at-risk", delta: "$229M vs $223M; lower at constant rates" },
  ];
  return [headline, health, JSON.stringify(keyRisks), JSON.stringify(opportunities), JSON.stringify(recommendations), JSON.stringify(kpiHighlights)];
}
