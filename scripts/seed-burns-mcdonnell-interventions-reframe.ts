import { db } from "../server/db";
import { sql } from "drizzle-orm";

const BM_CONFIG_ID = "07b2d006-615e-48d8-a1e0-1a00951b2159";

async function main() {
  console.log(`Reframing insurance-themed interventions for B&M (config ${BM_CONFIG_ID})...`);

  await db.execute(sql`
    UPDATE interventions SET
      title='Project Contingency Reserve Below Threshold',
      description=REPLACE(REPLACE(description,
        'Bodily injury reserves trending below 90th percentile confidence. Actuarial review triggered',
        'Project contingency reserve trending below 10% threshold. Risk register review triggered'),
        'Bodily injury reserves','Contingency reserves')
    WHERE config_id=${BM_CONFIG_ID} AND title='Claims Reserve Adequacy Warning'
  `);

  await db.execute(sql`
    UPDATE interventions SET title='Project Delivery Acceleration Critical Status'
    WHERE config_id=${BM_CONFIG_ID} AND title='Claims Processing Acceleration Critical Status'
  `);

  await db.execute(sql`
    UPDATE interventions SET
      title='Working Capital Buffer Erosion',
      description=REPLACE(REPLACE(description,
        'Solvency ratio declining. Capital recalculation in progress',
        'Working capital ratio declining. Cash flow recalculation in progress'),
        'Solvency','Working capital')
    WHERE config_id=${BM_CONFIG_ID} AND title='Capital Buffer Erosion'
  `);

  await db.execute(sql`
    UPDATE interventions SET
      title='Client Engagement Platform Modernization Budget Overrun',
      description=REPLACE(description,
        'unexpected claims platform integration costs',
        'unexpected enterprise systems integration costs')
    WHERE config_id=${BM_CONFIG_ID} AND title='Agency CRM Modernization Budget Overrun'
  `);

  await db.execute(sql`
    UPDATE interventions SET title=REPLACE(title,
      'Initiated proactive reserve adequacy review',
      'Initiated proactive contingency reserve review')
    WHERE config_id=${BM_CONFIG_ID} AND title ILIKE '%reserve adequacy%'
  `);

  await db.execute(sql`
    UPDATE interventions SET description=REPLACE(description,
      'Reserves adequate at 95th percentile confidence level',
      'Contingency reserves adequate at 95th percentile confidence level')
    WHERE config_id=${BM_CONFIG_ID} AND description ILIKE '%Reserves adequate at 95th percentile%'
  `);

  await db.execute(sql`
    UPDATE interventions SET title='[Agent Self Approved] Rebalanced project staffing capacity across practices'
    WHERE config_id=${BM_CONFIG_ID} AND title='[Agent Self Approved] Rebalanced claims handler capacity across divisions'
  `);

  await db.execute(sql`
    UPDATE interventions SET title='[Agent Self Approved] Updated working capital reserve parameters'
    WHERE config_id=${BM_CONFIG_ID} AND title='[Agent Self Approved] Updated solvency capital requirement parameters'
  `);

  await db.execute(sql`
    UPDATE interventions SET description=REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(description,
      'claims handler','project staff'),
      'solvency capital requirement','working capital reserve'),
      'Combined Ratio','Project Margin'),
      'combined ratio','project margin'),
      'actuarial review','risk register review'),
      'Actuarial review','Risk register review'),
      'bodily injury reserves','contingency reserves')
    WHERE config_id=${BM_CONFIG_ID}
      AND (description ILIKE '%claims handler%' OR description ILIKE '%solvency%'
        OR description ILIKE '%combined ratio%' OR description ILIKE '%actuarial%'
        OR description ILIKE '%bodily injury%')
  `);

  await db.execute(sql`
    UPDATE interventions SET title=REPLACE(title,'Combined Ratio','Project Margin')
    WHERE config_id=${BM_CONFIG_ID} AND title ILIKE '%combined ratio%'
  `);

  await db.execute(sql`
    UPDATE interventions SET impact=REPLACE(REPLACE(REPLACE(REPLACE(impact,
      'claims settlement','project delivery'),
      'claims processing','project execution'),
      'claim handler','project staff'),
      'policyholder','client')
    WHERE config_id=${BM_CONFIG_ID}
      AND impact IS NOT NULL
      AND impact ~* 'claim|polic.holder|premium|actuari|solvency|underwrit|broker|bodily|combined ratio'
  `);

  await db.execute(sql`
    UPDATE interventions SET impact='Project Margin reached target — ahead of quarterly goal'
    WHERE config_id=${BM_CONFIG_ID} AND impact='Combined Ratio reached target — ahead of quarterly goal'
  `);

  await db.execute(sql`
    UPDATE interventions SET impact='Identified contingency reserve strengthening need in delivery risk segment'
    WHERE config_id=${BM_CONFIG_ID} AND impact='Identified reserve strengthening need in bodily injury claims segment'
  `);

  await db.execute(sql`
    UPDATE interventions SET suggested_action=REPLACE(REPLACE(REPLACE(suggested_action,
      'claims handler','project staff'),
      'actuarial','risk'),
      'underwriting','engineering review')
    WHERE config_id=${BM_CONFIG_ID}
      AND suggested_action IS NOT NULL
      AND suggested_action ~* 'claim|polic.holder|actuari|underwrit'
  `);

  const leakCheck = await db.execute(sql`
    SELECT COUNT(*)::int AS n FROM interventions
    WHERE config_id=${BM_CONFIG_ID}
      AND (title ~* 'claim|polic.holder|premium|actuari|solvency|underwrit|broker|bodily|combined ratio'
        OR description ~* 'claim|polic.holder|premium|actuari|solvency|underwrit|broker|bodily|combined ratio'
        OR impact ~* 'claim|polic.holder|premium|actuari|solvency|underwrit|broker|bodily|combined ratio'
        OR suggested_action ~* 'claim|polic.holder|actuari|underwrit')
  `);
  const remaining = (leakCheck.rows[0] as any).n;
  console.log(`Insurance-language leakage remaining in B&M interventions: ${remaining}`);
  if (remaining > 0) {
    console.warn("Some insurance terms remain — review manually.");
  } else {
    console.log("✓ Zero insurance-language leakage in B&M interventions.");
  }
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
