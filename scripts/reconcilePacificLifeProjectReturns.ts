import { db, pool } from "../server/db";
import { sql } from "drizzle-orm";
import { reconcilePacificLifeProjectReturns } from "../server/pacificLifeProjectReturns";
import { PACIFIC_RETURN_CONFIG_ID, getPacificLifeReturnModel } from "../shared/pacificLifeProjectReturns";

async function main() {
  const active = await db.execute(sql`
    SELECT id, company_name FROM white_label_configs
    WHERE applied_at IS NOT NULL AND id NOT LIKE 'wl-int-%'
    ORDER BY applied_at DESC LIMIT 1
  `);
  if (active.rows[0]?.id !== PACIFIC_RETURN_CONFIG_ID || active.rows[0]?.company_name !== "Pacific Life")
    throw new Error("Refusing update: the active company is not the expected Pacific Life configuration");
  const audit = async () => {
    const result = await db.execute(sql`
      SELECT md5(COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.id)::text, '[]')) AS fingerprint
      FROM projects p WHERE config_id IS DISTINCT FROM ${PACIFIC_RETURN_CONFIG_ID}
    `);
    const finances = await db.execute(sql`
      SELECT md5(COALESCE(jsonb_agg(to_jsonb(f) ORDER BY f.id)::text, '[]')) AS fingerprint
      FROM project_financials f WHERE config_id IS DISTINCT FROM ${PACIFIC_RETURN_CONFIG_ID}
    `);
    return `${result.rows[0].fingerprint}:${finances.rows[0].fingerprint}`;
  };
  const before = await audit();
  console.log(await reconcilePacificLifeProjectReturns(PACIFIC_RETURN_CONFIG_ID));
  if (before !== await audit()) throw new Error("Other-tenant audit changed; investigate concurrent updates");
  const result = await db.execute(sql`
    SELECT p.id, p.name, p.budget_total, p.expected_roi, f.irr, f.payback_months
    FROM projects p LEFT JOIN project_financials f ON f.project_id=p.id AND f.config_id=p.config_id
    WHERE p.config_id=${PACIFIC_RETURN_CONFIG_ID} ORDER BY p.name
  `);
  const rois = new Set<string>();
  for (const row of result.rows) {
    const model = getPacificLifeReturnModel({ id: String(row.id), budgetTotal: row.budget_total });
    if (!model || row.expected_roi !== `${model.roiPercent}%`) throw new Error(`Missing or inconsistent model: ${row.name}`);
    rois.add(String(row.expected_roi));
    console.log(`${row.name} | ROI ${row.expected_roi} | IRR ${row.irr ?? "N/A"} | payback ${row.payback_months ?? ">60"} months`);
  }
  if (rois.size !== result.rows.length) throw new Error("Expected distinct project-specific ROI values");
  console.log(`Verified ${result.rows.length} distinct modeled returns; other-tenant projects/financials unchanged.`);
  console.log("Replay check:", await reconcilePacificLifeProjectReturns(PACIFIC_RETURN_CONFIG_ID));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => pool.end());