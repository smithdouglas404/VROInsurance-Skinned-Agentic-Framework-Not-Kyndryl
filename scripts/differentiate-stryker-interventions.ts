import { db } from "../server/db";
import { sql } from "drizzle-orm";

// One-time, idempotent back-fill that differentiates the Stryker tenant's
// existing simulation interventions. The agent simulator historically drew
// every intervention's title/suggestedAction/impact from a small fixed pool,
// so ~99% of Stryker's 6k+ interventions read word-for-word identical across
// projects (and the pool was insurance-themed, wrong for a medical-device co.).
//
// This rewrites the presentational text to embed each row's OWN project name
// and signal type, using deterministic hashtext(id) buckets so rows vary both
// across AND within a project. Wording is industry-neutral SAFe/PPM language
// (no fabricated company facts).
//
// Safe to re-run: output depends only on id/type/project_name, so a second run
// produces byte-identical text (idempotent). Scope is pinned to the Stryker
// config and excludes the already-differentiated '-dfintv-' density rows.
const STRYKER_CONFIG_ID = "731fc615-0484-4e5a-9f6f-75fc48d66108";

async function main() {
  console.log(
    `Differentiating existing interventions for Stryker (config ${STRYKER_CONFIG_ID})...`,
  );

  const res = await db.execute(sql`
    UPDATE interventions SET
      suggested_action = (CASE abs(hashtext(id)) % 6
         WHEN 0 THEN 'Re-baseline and resolve the '||type||' signal on '||p.pn||'; assign an owner and track to closure'
         WHEN 1 THEN 'Escalate the '||type||' issue on '||p.pn||' at the next ART sync and agree a recovery plan'
         WHEN 2 THEN 'Convene a focused review of the '||type||' risk on '||p.pn||' and drive mitigation to done'
         WHEN 3 THEN 'Prioritise the '||type||' workstream on '||p.pn||' and rebalance capacity to recover'
         WHEN 4 THEN 'Add monitoring and a corrective action for the '||type||' trend on '||p.pn
         ELSE 'Coordinate a cross-team response to the '||type||' issue on '||p.pn||' and report status weekly'
       END),
      impact = (CASE abs(hashtext(id||':imp')) % 5
         WHEN 0 THEN 'Protects '||p.pn||' delivery and keeps its '||type||' exposure within appetite'
         WHEN 1 THEN 'Reduces '||type||' risk on '||p.pn||' and avoids downstream rework'
         WHEN 2 THEN 'Keeps '||p.pn||' on track for its committed PI objectives'
         WHEN 3 THEN 'Improves predictability of '||p.pn||' and protects delivery margin'
         ELSE 'Prevents the '||type||' issue on '||p.pn||' from cascading into dependent work'
       END),
      title = (CASE WHEN self_approved='true' THEN '[Agent Self Approved] ' ELSE '' END) || (CASE abs(hashtext(id||':ttl')) % 5
         WHEN 0 THEN initcap(type)||' signal — '||p.pn
         WHEN 1 THEN initcap(type)||' attention needed on '||p.pn
         WHEN 2 THEN p.pn||': '||initcap(type)||' review'
         WHEN 3 THEN initcap(type)||' watch — '||p.pn
         ELSE p.pn||' — '||initcap(type)||' action'
       END)
    FROM (
      SELECT id AS rid, COALESCE(NULLIF(project_name,''),'the transformation portfolio') AS pn
      FROM interventions WHERE config_id=${STRYKER_CONFIG_ID}
    ) p
    WHERE interventions.id = p.rid
      AND interventions.config_id=${STRYKER_CONFIG_ID}
      AND interventions.id NOT LIKE '%-dfintv-%'
  `);

  console.log(`Done. Rows affected: ${res.rowCount ?? "n/a"}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
