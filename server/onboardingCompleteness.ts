import { sql } from "drizzle-orm";
import { db } from "./db";

const MIN_PROJECTS_PER_LEAF = 3;

export interface TenantOnboardingSnapshot {
  configExists: boolean;
  governanceDataDefined: boolean;
  ocmDataDefined: boolean;
  corporateProblems: string[];
  divisionCount: number;
  leafDivisionProblems: string[];
  projectCount: number;
  projectProblems: string[];
  featureProblems: string[];
  storyProblems: string[];
  sprintCount: number;
  sprintProblems: number;
  companyOkrCount: number;
  companyOkrProblems: string[];
  interventionCount: number;
  hierarchyCounts: { portfolios: number; valueStreams: number; arts: number; teams: number };
  hierarchyProblems: string[];
}

export interface TenantOnboardingQualityResult {
  fullOnboardingComplete: boolean;
  fullOnboardingFindings: string[];
}

/** Keep partial activation distinct from passing the full-onboarding quality bar. */
export function summarizeTenantOnboardingQuality(findings: string[]): TenantOnboardingQualityResult {
  const fullOnboardingFindings = [...new Set(findings)];
  return { fullOnboardingComplete: fullOnboardingFindings.length === 0, fullOnboardingFindings };
}

const rowArray = (result: unknown): Record<string, any>[] =>
  Array.isArray(result) ? result : ((result as { rows?: Record<string, any>[] }).rows ?? []);
const count = (value: unknown): number => Number(value ?? 0);
const labelProblems = (rows: Record<string, any>[], label: string): string[] =>
  rows.map((row) => `${label} ${String(row.id)}: ${String(row.problem)}`);

function parseObject(value: unknown): Record<string, any> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, any>;
  if (typeof value !== "string" || !value.trim()) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function meaningful(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value) && value > 0;
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 && !["unknown", "n/a", "na", "none", "null", "tbd"].includes(normalized);
}

function hasExplicitNonDisclosure(payload: unknown, field: string): boolean {
  const aliases = new Set([field.toLowerCase(), field.toLowerCase().replaceAll("_", "")]);
  const visit = (value: unknown, key = ""): boolean => {
    if (value == null) return false;
    if (typeof value === "string") {
      const normalized = value.toLowerCase();
      return aliases.has(key.toLowerCase().replaceAll("_", "")) &&
        /\b(not disclosed|not publicly disclosed|not reported|not available)\b/.test(normalized);
    }
    if (Array.isArray(value)) return value.some((item) => visit(item, key));
    if (typeof value === "object") {
      return Object.entries(value as Record<string, unknown>).some(([childKey, child]) => visit(child, childKey));
    }
    return false;
  };
  return visit(payload);
}

function payloadIndicatesPrivateCompany(payload: unknown): boolean {
  const privatePattern = /\b(privately held|private company|not publicly traded|mutual insurance company|mutual holding company|policyholder-owned|member-owned)\b/i;
  const visit = (value: unknown, key = ""): boolean => {
    if (typeof value === "string") {
      return privatePattern.test(value) &&
        (!key || /(type|ownership|listing|public|company)/i.test(key));
    }
    if (Array.isArray(value)) return value.some((item) => visit(item, key));
    if (value && typeof value === "object") {
      return Object.entries(value as Record<string, unknown>).some(([childKey, child]) => visit(child, childKey));
    }
    return false;
  };
  return visit(payload);
}

/**
 * Pure policy evaluation. It intentionally reports every failing prerequisite in
 * one concise error instead of stopping at the first thin table.
 */
export function validateTenantOnboardingSnapshot(snapshot: TenantOnboardingSnapshot): string[] {
  const problems: string[] = [];
  if (!snapshot.configExists) problems.push("white-label config does not exist");
  if (!snapshot.governanceDataDefined) problems.push("aiResearchData.governanceData is undefined");
  if (!snapshot.ocmDataDefined) problems.push("aiResearchData.ocmData is undefined");
  problems.push(...snapshot.corporateProblems);
  if (snapshot.divisionCount < 1) problems.push(`divisions: ${snapshot.divisionCount}, require >=1`);
  problems.push(...snapshot.leafDivisionProblems);
  if (snapshot.projectCount < 1) problems.push(`projects: ${snapshot.projectCount}, require >=1`);
  problems.push(...snapshot.projectProblems, ...snapshot.featureProblems, ...snapshot.storyProblems);
  if (snapshot.sprintCount < 5) problems.push(`sprints: ${snapshot.sprintCount}, require >=5`);
  if (snapshot.sprintProblems) problems.push(`sprints with missing/invalid fields or cross-tenant links: ${snapshot.sprintProblems}`);
  if (snapshot.companyOkrCount < 5) problems.push(`company OKRs: ${snapshot.companyOkrCount}, require >=5`);
  problems.push(...snapshot.companyOkrProblems);
  if (snapshot.interventionCount < 100) problems.push(`interventions: ${snapshot.interventionCount}, require >=100`);
  for (const [entity, total] of Object.entries(snapshot.hierarchyCounts)) {
    if (total < 1) problems.push(`${entity}: ${total}, require >=1`);
  }
  problems.push(...snapshot.hierarchyProblems);
  return problems;
}

/**
 * Activation only requires usable tenant identity and safe tenant-local links.
 * Density and optional source coverage remain visible through the full
 * completeness audit, but do not prevent a partially populated company from
 * appearing in the app.
 */
export function validateTenantActivationSnapshot(snapshot: TenantOnboardingSnapshot): string[] {
  const problems: string[] = [];
  if (!snapshot.configExists) problems.push("white-label config does not exist");
  if (snapshot.divisionCount < 1) problems.push(`divisions: ${snapshot.divisionCount}, require >=1`);
  if (snapshot.projectCount < 1) problems.push(`projects: ${snapshot.projectCount}, require >=1`);

  problems.push(...snapshot.corporateProblems.filter((problem) =>
    /company overview rows:|white-label config company_name|company overview company_name/i.test(problem)
  ));

  const tenantBoundaryIssue = (problem: string) =>
    /cross-tenant|mismatched|same-division hierarchy chain/i.test(problem);
  for (const entityProblems of [
    snapshot.leafDivisionProblems,
    snapshot.projectProblems,
    snapshot.featureProblems,
    snapshot.storyProblems,
    snapshot.hierarchyProblems,
  ]) {
    problems.push(...entityProblems.filter(tenantBoundaryIssue));
  }

  return [...new Set(problems)];
}

/**
 * Read-only, tenant-scoped activation gate for white-label onboarding.
 * Full density findings are logged as non-blocking warnings; broken tenant
 * identity or cross-tenant links still block activation.
 */
export async function assertTenantOnboardingComplete(configId: string): Promise<TenantOnboardingQualityResult> {
  if (!configId?.trim()) throw new Error("Onboarding completeness failed: configId is required");

  const [
    configResult,
    corporateResult,
    leafResult,
    projectResult,
    featureResult,
    storyResult,
    sprintResult,
    okrResult,
    hierarchyResult,
    globalResult,
  ] = await Promise.all([
    db.execute(sql`
      SELECT id, company_name, industry, ticker, currency, locale, headquarters,
             ai_research_data, grounded_facts
      FROM white_label_configs WHERE id = ${configId} LIMIT 1
    `),
    db.execute(sql`
      SELECT company_name, employees, ceo, cfo, source
      FROM company_overview WHERE config_id = ${configId}
    `),
    db.execute(sql`
      WITH leaves AS (
        SELECT d.id, d.name, d.ceo, d.description, d.color
        FROM divisions d
        WHERE d.config_id = ${configId}
          AND NOT EXISTS (
            SELECT 1 FROM divisions child
            WHERE child.config_id = ${configId} AND child.parent_id = d.id
          )
      )
      SELECT l.id,
        concat_ws('; ',
          CASE WHEN btrim(coalesce(l.name,'')) = '' THEN 'missing name' END,
          CASE WHEN btrim(coalesce(l.ceo,'')) = '' OR lower(btrim(l.ceo)) IN ('unknown','n/a','tbd') THEN 'missing meaningful CEO' END,
          CASE WHEN btrim(coalesce(l.description,'')) = '' THEN 'missing description' END,
          CASE WHEN btrim(coalesce(l.color,'')) = '' THEN 'missing color' END,
          CASE WHEN (SELECT count(*) FROM projects p WHERE p.config_id=${configId} AND p.division_id=l.id) < ${MIN_PROJECTS_PER_LEAF} THEN
            'projects=' || (SELECT count(*) FROM projects p WHERE p.config_id=${configId} AND p.division_id=l.id) || ', require >=3' END,
          CASE WHEN (SELECT count(*) FROM division_kpis k WHERE k.config_id=${configId} AND k.division_id=l.id
            AND btrim(coalesce(k.name,''))<>'' AND btrim(coalesce(k.value_2023,''))<>'' AND btrim(coalesce(k.value_2024,''))<>''
            AND btrim(coalesce(k.target_2025,''))<>'' AND btrim(coalesce(k.unit,''))<>'' AND btrim(coalesce(k.trend,''))<>''
            AND btrim(coalesce(k.status,''))<>'' AND btrim(coalesce(k.source,''))<>'') < 3 THEN 'complete KPIs <3' END,
          CASE WHEN NOT EXISTS (SELECT 1 FROM division_okrs o WHERE o.config_id=${configId} AND o.division_id=l.id
            AND btrim(coalesce(o.objective,''))<>'' AND btrim(coalesce(o.owner,''))<>'' AND btrim(coalesce(o.key_results,'')) NOT IN ('','[]','{}')) THEN 'no complete division OKR' END,
          CASE WHEN NOT EXISTS (SELECT 1 FROM division_risks r WHERE r.config_id=${configId} AND r.division_id=l.id
            AND btrim(coalesce(r.type,''))<>'' AND btrim(coalesce(r.level,''))<>'' AND btrim(coalesce(r.description,''))<>'' AND btrim(coalesce(r.mitigation,''))<>'') THEN 'no complete division risk' END
        ) problem
      FROM leaves l
    `),
    db.execute(sql`
      SELECT p.id,
        concat_ws('; ',
          CASE WHEN btrim(coalesce(p.name,''))='' OR btrim(coalesce(p.description,''))='' OR btrim(coalesce(p.status,''))=''
            OR btrim(coalesce(p.priority,''))='' OR btrim(coalesce(p.safe_stage,''))=''
            OR btrim(coalesce(p.budget_total,''))='' OR btrim(coalesce(p.budget_unit,''))='' OR p.start_date IS NULL OR p.end_date IS NULL OR p.end_date <= p.start_date
            THEN 'missing/invalid mandatory project text, budget, source or dates' END,
          CASE WHEN d.id IS NULL THEN 'division missing or cross-tenant' END,
          CASE WHEN e.id IS NULL THEN 'epic missing or cross-tenant' END,
            CASE WHEN a.id IS NULL OR t.id IS NULL
              OR (p.portfolio_id IS NOT NULL AND pf.id IS NULL)
              OR a.portfolio_id<>p.portfolio_id OR t.art_id<>p.art_id
              OR a.value_stream_id<>(${configId} || '-vs-' || replace(p.division_id, ${configId} || '-', ''))
              OR e.portfolio_id<>p.portfolio_id
              OR (p.value_stream_id IS NOT NULL AND (
                vs.id IS NULL OR vs.portfolio_id<>p.portfolio_id
                OR a.value_stream_id<>p.value_stream_id
              ))
              OR (e.value_stream_id IS NOT NULL AND e.value_stream_id<>a.value_stream_id)
             THEN 'project/epic not on one same-division hierarchy chain' END,
          CASE WHEN (SELECT count(*) FROM features f WHERE f.config_id=${configId} AND f.project_id=p.id) < 3 THEN 'features <3' END,
          CASE WHEN (SELECT count(*) FROM resources r WHERE r.config_id=${configId} AND r.project_id=p.id
            AND btrim(coalesce(r.name,''))<>'' AND btrim(coalesce(r.role,''))<>'' AND btrim(coalesce(r.allocation,''))<>'' AND btrim(coalesce(r.team,''))<>'') < 6 THEN 'complete resources <6' END,
          CASE WHEN (SELECT count(*) FROM milestones m WHERE m.config_id=${configId} AND m.project_id=p.id
            AND btrim(coalesce(m.name,''))<>'' AND m.target_date IS NOT NULL AND btrim(coalesce(m.status,''))<>'' AND btrim(coalesce(m.pi_number,''))<>'') < 3 THEN 'complete milestones <3' END,
          CASE WHEN (SELECT count(*) FROM project_financials pf WHERE pf.config_id=${configId} AND pf.project_id=p.id) <> 1 THEN 'financial rows !=1' END,
          CASE WHEN coalesce((SELECT ai_research_data::jsonb->>'businessCaseMode'
            FROM white_label_configs WHERE id=${configId}), '') <> 'not-valued'
            AND NOT EXISTS (SELECT 1 FROM project_financials pf WHERE pf.config_id=${configId} AND pf.project_id=p.id
            AND CASE WHEN btrim(coalesce(pf.capitalex,'')) ~ '^[0-9]+([.][0-9]+)?$' THEN pf.capitalex::numeric ELSE 0 END > 0
            AND CASE WHEN btrim(coalesce(pf.opex,'')) ~ '^[0-9]+([.][0-9]+)?$' THEN pf.opex::numeric ELSE 0 END > 0
            AND btrim(coalesce(pf.npv,'')) ~ '^-?[0-9]+([.][0-9]+)?$'
            AND (btrim(coalesce(pf.irr,'')) ~ '^-?[0-9]+([.][0-9]+)?%?$' OR pf.irr='No cashflow return')
            AND (CASE WHEN btrim(coalesce(pf.payback_months,'')) ~ '^[0-9]+([.][0-9]+)?$' THEN pf.payback_months::numeric ELSE 0 END > 0
              OR pf.payback_months='Beyond 60 months')) THEN 'financial fields missing/invalid' END,
          CASE WHEN NOT EXISTS (SELECT 1 FROM project_metrics pm WHERE pm.config_id=${configId} AND pm.project_id=p.id) THEN 'project metrics missing' END,
          CASE WHEN EXISTS (SELECT 1 FROM project_metrics pm WHERE pm.config_id=${configId} AND pm.project_id=p.id AND (
            btrim(pm.current_value) !~ '^-?[0-9]+([.][0-9]+)?$'
            OR (lower(coalesce(pm.unit,'')) IN ('%','percentage','percent') AND
              CASE WHEN btrim(pm.current_value) ~ '^-?[0-9]+([.][0-9]+)?$' THEN pm.current_value::numeric ELSE -1 END NOT BETWEEN 0 AND 100)
            OR (lower(pm.metric_key) IN ('spi','cpi') AND
              CASE WHEN btrim(pm.current_value) ~ '^-?[0-9]+([.][0-9]+)?$' THEN pm.current_value::numeric ELSE -1 END NOT BETWEEN 0 AND 2)
            OR (lower(pm.metric_key) IN ('okr_progress','change_adoption') AND
              CASE WHEN btrim(pm.current_value) ~ '^-?[0-9]+([.][0-9]+)?$' THEN pm.current_value::numeric ELSE -1 END NOT BETWEEN 0 AND 100)
          )) THEN 'project metrics non-numeric/out of bounds' END,
          CASE WHEN lower(coalesce(p.status,'')) IN ('active','at-risk','delayed','planning','in-progress','implementing')
            AND NOT EXISTS (SELECT 1 FROM risks r WHERE r.config_id=${configId} AND r.project_id=p.id
              AND btrim(coalesce(r.name,''))<>'' AND btrim(coalesce(r.probability,''))<>'' AND btrim(coalesce(r.impact,''))<>''
              AND btrim(coalesce(r.status,''))<>'' AND btrim(coalesce(r.mitigation,''))<>'' AND btrim(coalesce(r.owner,''))<>'')
            THEN 'active project has no complete risk' END
        ) problem
      FROM projects p
      LEFT JOIN divisions d ON d.id=p.division_id AND d.config_id=${configId}
      LEFT JOIN epics e ON e.id=p.epic_id AND e.config_id=${configId}
       LEFT JOIN portfolios pf ON pf.id=p.portfolio_id AND pf.config_id=${configId}
       LEFT JOIN value_streams vs ON vs.id=p.value_stream_id AND vs.config_id=${configId}
         AND vs.id=${configId} || '-vs-' || replace(p.division_id, ${configId} || '-', '')
       LEFT JOIN arts a ON a.id=p.art_id AND a.config_id=${configId}
       LEFT JOIN teams t ON t.id=p.team_id AND t.config_id=${configId}
      WHERE p.config_id=${configId}
    `),
    db.execute(sql`
      SELECT f.id,
        concat_ws('; ',
          CASE WHEN p.id IS NULL THEN 'project missing or cross-tenant' END,
          CASE WHEN btrim(coalesce(f.name,''))='' OR btrim(coalesce(f.story_points,''))='' OR btrim(coalesce(f.target_pi,''))='' THEN 'missing name/story points/target PI' END,
          CASE WHEN (SELECT count(*) FROM stories s WHERE s.config_id=${configId} AND s.feature_id=f.id AND s.project_id=f.project_id) < 3 THEN 'matching stories <3' END
        ) problem
      FROM features f LEFT JOIN projects p ON p.id=f.project_id AND p.config_id=${configId}
      WHERE f.config_id=${configId}
    `),
    db.execute(sql`
      SELECT s.id,
        concat_ws('; ',
          CASE WHEN f.id IS NULL OR p.id IS NULL OR f.project_id<>s.project_id THEN 'feature/project missing, cross-tenant or mismatched' END,
          CASE WHEN btrim(coalesce(s.name,''))='' OR btrim(coalesce(s.story_points,''))='' OR btrim(coalesce(s.sprint,''))='' THEN 'missing name/story points/sprint' END,
          CASE WHEN (SELECT count(*) FROM tasks t WHERE t.config_id=${configId} AND t.story_id=s.id AND t.feature_id=s.feature_id AND t.project_id=s.project_id
            AND btrim(coalesce(t.name,''))<>'' AND btrim(coalesce(t.assignee,''))<>'' AND btrim(coalesce(t.effort_hours,''))<>'') < 2 THEN 'complete matching tasks <2' END
        ) problem
      FROM stories s
      LEFT JOIN features f ON f.id=s.feature_id AND f.config_id=${configId}
      LEFT JOIN projects p ON p.id=s.project_id AND p.config_id=${configId}
      WHERE s.config_id=${configId}
    `),
    db.execute(sql`
      SELECT count(*)::int total,
        count(*) FILTER (WHERE btrim(coalesce(s.name,''))='' OR s.start_date IS NULL OR s.end_date IS NULL OR s.end_date<=s.start_date
          OR pi.id IS NULL OR t.id IS NULL)::int problems
      FROM sprints s
      LEFT JOIN program_increments pi ON pi.id=s.program_increment_id AND pi.config_id=${configId}
      LEFT JOIN teams t ON t.id=s.team_id AND t.config_id=${configId}
      WHERE s.config_id=${configId}
    `),
    db.execute(sql`
      SELECT o.id,
        concat_ws('; ',
          CASE WHEN btrim(coalesce(o.objective,''))='' OR btrim(coalesce(o.owner,''))='' THEN 'missing objective/owner' END,
          CASE WHEN (SELECT count(*) FROM key_results kr WHERE kr.config_id=${configId} AND kr.okr_id=o.id
            AND btrim(coalesce(kr.description,''))<>'' AND btrim(coalesce(kr.metric_name,''))<>''
            AND btrim(coalesce(kr.current_value,'')) ~ '^-?[0-9]+([.][0-9]+)?$'
            AND btrim(coalesce(kr.target_value,'')) ~ '^-?[0-9]+([.][0-9]+)?$'
            AND btrim(coalesce(kr.unit,''))<>'') < 3 THEN 'numeric complete key results <3' END
        ) problem
      FROM okrs o WHERE o.config_id=${configId}
    `),
    db.execute(sql`
      SELECT 'portfolio' kind, p.id,
        concat_ws('; ', CASE WHEN btrim(coalesce(p.name,''))='' OR btrim(coalesce(p.description,''))='' OR btrim(coalesce(p.owner,''))='' THEN 'missing name/description/owner' END) problem
      FROM portfolios p WHERE p.config_id=${configId}
      UNION ALL
      SELECT 'value stream', v.id, concat_ws('; ', CASE WHEN btrim(coalesce(v.name,''))='' OR btrim(coalesce(v.description,''))='' OR (v.portfolio_id IS NOT NULL AND p.id IS NULL) THEN 'missing fields or portfolio cross-tenant' END)
      FROM value_streams v LEFT JOIN portfolios p ON p.id=v.portfolio_id AND p.config_id=${configId} WHERE v.config_id=${configId}
      UNION ALL
      SELECT 'ART', a.id, concat_ws('; ', CASE WHEN btrim(coalesce(a.name,''))='' OR vs.id IS NULL OR (a.portfolio_id IS NOT NULL AND p.id IS NULL) THEN 'missing fields or hierarchy cross-tenant' END)
      FROM arts a LEFT JOIN value_streams vs ON vs.id=a.value_stream_id AND vs.config_id=${configId}
      LEFT JOIN portfolios p ON p.id=a.portfolio_id AND p.config_id=${configId} WHERE a.config_id=${configId}
      UNION ALL
      SELECT 'team', t.id, concat_ws('; ', CASE WHEN btrim(coalesce(t.name,''))='' OR a.id IS NULL THEN 'missing name or ART cross-tenant' END)
      FROM teams t LEFT JOIN arts a ON a.id=t.art_id AND a.config_id=${configId} WHERE t.config_id=${configId}
      UNION ALL
      SELECT 'PI', pi.id, concat_ws('; ', CASE WHEN btrim(coalesce(pi.name,''))='' OR pi.start_date IS NULL OR pi.end_date IS NULL OR pi.end_date<=pi.start_date OR a.id IS NULL THEN 'missing/invalid fields or ART cross-tenant' END)
      FROM program_increments pi LEFT JOIN arts a ON a.id=pi.art_id AND a.config_id=${configId} WHERE pi.config_id=${configId}
       UNION ALL
       SELECT 'intervention', i.id, concat_ws('; ', CASE
          WHEN i.project_id IS NOT NULL AND p.id IS NULL
            THEN 'project reference missing or cross-tenant'
          WHEN i.project_id IS NULL AND coalesce(i.description,'') NOT LIKE '[scope:company]%'
            AND coalesce(i.description,'') NOT LIKE '[scope:portfolio]%'
            AND coalesce(i.description,'') NOT LIKE '[scope:unassigned; reason:insufficient-context]%'
            THEN 'unassigned intervention lacks explicit scope' END)
       FROM interventions i
       LEFT JOIN projects p ON p.id=i.project_id AND p.config_id=${configId}
       WHERE i.config_id=${configId}
    `),
    db.execute(sql`
      SELECT
        (SELECT count(*) FROM divisions WHERE config_id=${configId})::int divisions,
        (SELECT count(*) FROM projects WHERE config_id=${configId})::int projects,
        (SELECT count(*) FROM interventions WHERE config_id=${configId})::int interventions,
        (SELECT count(*) FROM portfolios WHERE config_id=${configId})::int portfolios,
        (SELECT count(*) FROM value_streams WHERE config_id=${configId})::int value_streams,
        (SELECT count(*) FROM arts WHERE config_id=${configId})::int arts,
        (SELECT count(*) FROM teams WHERE config_id=${configId})::int teams
    `),
  ]);

  const config = rowArray(configResult)[0];
  const research = parseObject(config?.ai_research_data);
  const grounded = parseObject(config?.grounded_facts);
  const corporateRows = rowArray(corporateResult);
  const corporateProblems: string[] = [];
  if (config) {
    for (const field of ["company_name", "industry", "currency", "locale", "headquarters"]) {
      if (!meaningful(config[field]) &&
          !hasExplicitNonDisclosure(research, field) &&
          !hasExplicitNonDisclosure(grounded, field)) {
        corporateProblems.push(`white-label config ${field} missing/invalid without explicit non-disclosure`);
      }
    }
    const isPrivate = payloadIndicatesPrivateCompany(research) || payloadIndicatesPrivateCompany(grounded);
    if (!meaningful(config.ticker) && !isPrivate &&
        !hasExplicitNonDisclosure(research, "ticker") &&
        !hasExplicitNonDisclosure(grounded, "ticker")) {
      corporateProblems.push("white-label config ticker missing without private-company or explicit non-disclosure evidence");
    }
  }
  if (corporateRows.length !== 1) {
    corporateProblems.push(`company overview rows: ${corporateRows.length}, require exactly 1`);
  } else {
    const corporate = corporateRows[0];
    for (const field of ["company_name", "employees", "ceo", "cfo", "source"]) {
      if (!meaningful(corporate[field]) &&
          !hasExplicitNonDisclosure(research, field) &&
          !hasExplicitNonDisclosure(grounded, field)) {
        corporateProblems.push(`company overview ${field} missing/invalid without explicit non-disclosure`);
      }
    }
  }
  const nonempty = (r: Record<string, any>) => String(r.problem ?? "").trim().length > 0;
  const hierarchyRows = rowArray(hierarchyResult);
  const globals = rowArray(globalResult)[0] ?? {};
  const sprint = rowArray(sprintResult)[0] ?? {};
  const okrRows = rowArray(okrResult);
  const snapshot: TenantOnboardingSnapshot = {
    configExists: Boolean(config),
    governanceDataDefined: research.governanceData != null,
    ocmDataDefined: research.ocmData != null,
    corporateProblems,
    divisionCount: count(globals.divisions),
    leafDivisionProblems: labelProblems(rowArray(leafResult).filter(nonempty), "leaf division"),
    projectCount: count(globals.projects),
    projectProblems: labelProblems(rowArray(projectResult).filter(nonempty), "project"),
    featureProblems: labelProblems(rowArray(featureResult).filter(nonempty), "feature"),
    storyProblems: labelProblems(rowArray(storyResult).filter(nonempty), "story"),
    sprintCount: count(sprint.total),
    sprintProblems: count(sprint.problems),
    companyOkrCount: okrRows.length,
    companyOkrProblems: labelProblems(okrRows.filter(nonempty), "company OKR"),
    interventionCount: count(globals.interventions),
    hierarchyCounts: {
      portfolios: count(globals.portfolios),
      valueStreams: count(globals.value_streams),
      arts: count(globals.arts),
      teams: count(globals.teams),
    },
    hierarchyProblems: hierarchyRows.filter(nonempty).map((r) => `${r.kind} ${r.id}: ${r.problem}`),
  };
  const completenessFindings = validateTenantOnboardingSnapshot(snapshot);
  if (completenessFindings.length) {
    console.warn(
      `[Onboarding] Activating ${configId} with ${completenessFindings.length} non-blocking completeness finding(s): ` +
      completenessFindings.slice(0, 8).join(" | "),
    );
  }

  const activationProblems = validateTenantActivationSnapshot(snapshot);
  if (activationProblems.length) {
    const shown = activationProblems.slice(0, 40);
    const remainder = activationProblems.length - shown.length;
    throw new Error(
      `Onboarding activation safety failed for config ${configId}: ${activationProblems.length} problem(s): ` +
      shown.join(" | ") +
      (remainder > 0 ? ` | … ${remainder} more` : ""),
    );
  }

  return summarizeTenantOnboardingQuality(completenessFindings);
}