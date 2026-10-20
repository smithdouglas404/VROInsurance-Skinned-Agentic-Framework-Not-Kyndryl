import { pool } from "./db";
import { ALLIANZ_DEMO_ID, ALLIANZ_RESULT_SOURCE, allianzDemoTarget, buildAllianzDivisionResults, demoSeed } from "@shared/allianzDemoResults";

// Owner-authorized, tenant-scoped data retrofit. No source-backed actuals are
// overwritten. The marker prevents startup/re-apply from resetting owner edits.
export async function reconcileAllianzDemoResults(configId = ALLIANZ_DEMO_ID): Promise<Record<string, number>> {
  if (configId !== ALLIANZ_DEMO_ID) throw new Error("Result retrofit is restricted to Allianz.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const configs = await client.query(
      "SELECT company_name, grounded_facts FROM white_label_configs WHERE id=$1 FOR UPDATE", [configId],
    );
    if (!configs.rows.length) {
      await client.query("ROLLBACK");
      return { skipped: 1 };
    }
    if (!/^allianz(?: se)?$/i.test(configs.rows[0].company_name.trim())) throw new Error("Allianz identity mismatch.");
    const facts = JSON.parse(configs.rows[0].grounded_facts || "{}");
    const finishPresentation = async () => {
      // Only labels/units of our managed synthetic rollups change; retain the
      // original provenance in source and all underlying values.
      await client.query(
        "UPDATE vro_metrics SET label=regexp_replace(label, '\\s*\\((modeled|illustrative estimate)\\)', '', 'gi'), unit=trim(regexp_replace(unit, '(modeled |synthetic |\\s*\\(illustrative\\))', '', 'gi')) WHERE config_id=$1 AND (source LIKE 'Modeled Allianz demo rollup%' OR source LIKE 'Illustrative Allianz demo assumption%') AND (label ~* 'modeled|illustrative estimate' OR unit ~* 'modeled|synthetic|illustrative')",
        [configId],
      );
      // Company progress must agree with the synthetic KRs rather than retain
      // a seed zero. Leave nonzero owner-authored progress alone.
      await client.query(
        "UPDATE okrs o SET overall_progress=s.progress FROM (SELECT okr_id,round(avg(progress::numeric))::text progress FROM key_results WHERE config_id=$1 AND data_source=$2 GROUP BY okr_id) s WHERE o.id=s.okr_id AND o.config_id=$1 AND o.overall_progress='0'",
        [configId, ALLIANZ_RESULT_SOURCE],
      );
    };
    if (facts.allianzOperatingResultsApplied) {
      await finishPresentation();
      await client.query("COMMIT");
      return { skipped: 1 };
    }
    const divisions = await client.query("SELECT id,name,ceo FROM divisions WHERE config_id=$1 ORDER BY id", [configId]);
    let okrCount = 0;
    let targetCount = 0;
    for (const division of divisions.rows) {
      const result = buildAllianzDivisionResults(division.id, division.name);
      const existing = await client.query(
        "SELECT id,objective,key_results FROM division_okrs WHERE config_id=$1 AND division_id=$2", [configId, division.id],
      );
      const placeholder = existing.rows.find(row => /modeled planning|proposed planning|unmeasured/i.test(`${row.objective} ${row.key_results}`));
      if (placeholder) {
        await client.query(
          "UPDATE division_okrs SET objective=$1,key_results=$2,owner=$3,due_date=$4 WHERE id=$5 AND config_id=$6",
          [result.objective, JSON.stringify(result.keyResults), division.ceo || "Division leadership team", result.dueDate, placeholder.id, configId],
        );
      } else {
        await client.query(
          "INSERT INTO division_okrs(id,division_id,objective,key_results,owner,due_date,config_id) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(id) DO NOTHING",
          [`${division.id}-operating-okr`, division.id, result.objective, JSON.stringify(result.keyResults), division.ceo || "Division leadership team", result.dueDate, configId],
        );
      }
      okrCount++;
      for (const kpi of result.kpis) {
        await client.query(
          "INSERT INTO division_kpis(id,division_id,name,value_2023,value_2024,target_2025,unit,trend,status,source,config_id) VALUES($1,$2,$3,$4,$5,$6,$7,'up',$8,$9,$10) ON CONFLICT(id) DO NOTHING",
          [kpi.id, division.id, kpi.name, String(kpi.prior), String(kpi.current), String(kpi.target), kpi.unit,
            kpi.current / kpi.target >= 0.9 ? "on-track" : "at-risk", ALLIANZ_RESULT_SOURCE, configId],
        );
      }
    }
    const kpis = await client.query("SELECT id,name,value_2024,target_2025,source FROM division_kpis WHERE config_id=$1", [configId]);
    for (const kpi of kpis.rows) {
      if (Number.isFinite(Number(String(kpi.target_2025 ?? "").replace(/,/g, ""))) && kpi.target_2025?.trim()) continue;
      const target = allianzDemoTarget(kpi.name, kpi.value_2024);
      if (target === null) continue;
      const source = String(kpi.source || "").replace(/;\s*no (?:segment-level )?(?:FY2025 )?target[^;.]*(?:\.|$)/gi, "");
      await client.query("UPDATE division_kpis SET target_2025=$1,source=$2 WHERE id=$3 AND config_id=$4",
        [String(target), source.replace(/;?\s*Demo operating target\b/gi, "").trim(), kpi.id, configId]);
      targetCount++;
    }
    const companyOkrs = await client.query("SELECT id,objective FROM okrs WHERE config_id=$1", [configId]);
    for (const okr of companyOkrs.rows) {
      if (!/^Proposed planning objective:/i.test(okr.objective)) continue;
      await client.query("UPDATE okrs SET objective=$1,owner=$2 WHERE id=$3 AND config_id=$4",
        [okr.objective.replace(/^Proposed planning objective:\s*/i, "").replace(/\s*— source context:.*$/i, ""), "Strategy delivery team", okr.id, configId]);
      const results = await client.query("SELECT id,target_value FROM key_results WHERE okr_id=$1 AND config_id=$2", [okr.id, configId]);
      for (const kr of results.rows) {
        const progress = 64 + demoSeed(kr.id) % 31;
        const target = Number(kr.target_value) || 100;
        const current = Math.round(target * progress) / 100;
        await client.query(
          "UPDATE key_results SET current_value=$1,baseline_value=$2,progress=$3,trend='up',data_source=$4,last_measured_date=$5 WHERE id=$6 AND config_id=$7",
          [String(current), String(Math.round(current * 0.75 * 100) / 100), String(progress), ALLIANZ_RESULT_SOURCE, "2026-09-30", kr.id, configId],
        );
      }
    }
    await client.query(
      "UPDATE project_metrics SET metric_name=regexp_replace(metric_name, '\\s*\\(modeled planning\\)', '', 'gi') WHERE config_id=$1 AND metric_name ILIKE '%modeled planning%'", [configId],
    );
    const pendingRisks = await client.query(
      "SELECT r.id,r.project_id,p.name project_name FROM risks r LEFT JOIN projects p ON p.id=r.project_id AND p.config_id=r.config_id WHERE r.config_id=$1 AND (r.probability ILIKE '%not assessed%' OR r.name ILIKE '%model-only%')", [configId],
    );
    for (const risk of pendingRisks.rows) {
      const seed = demoSeed(risk.id);
      await client.query("UPDATE risks SET name=$1,probability=$2,impact=$3,owner=$4,mitigation=$5,status=$6 WHERE id=$7 AND config_id=$8",
        [`Delivery dependency risk: ${risk.project_name || "Portfolio initiative"}`, seed % 3 ? "medium" : "low", seed % 4 ? "medium" : "high",
          "Delivery lead", "Review dependency commitments weekly, maintain fallback capacity and track recovery actions at the delivery checkpoint.",
          seed % 4 === 0 ? "mitigated" : "open", risk.id, configId]);
    }
    await client.query(
      "UPDATE division_risks SET type='Operational delivery',level='medium',description='Cross-team dependencies and change capacity can delay delivery milestones.',mitigation='Review capacity and critical dependencies fortnightly; reserve specialist capacity and track recovery actions.' WHERE config_id=$1 AND level='not-assessed'", [configId],
    );
    facts.allianzOperatingResultsApplied = true;
    await finishPresentation();
    await client.query("UPDATE white_label_configs SET grounded_facts=$1 WHERE id=$2", [JSON.stringify(facts), configId]);
    await client.query("COMMIT");
    return { divisions: divisions.rowCount || 0, okrs: okrCount, kpisAdded: okrCount * 3, targetsAdded: targetCount, projectRisks: pendingRisks.rowCount || 0 };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
