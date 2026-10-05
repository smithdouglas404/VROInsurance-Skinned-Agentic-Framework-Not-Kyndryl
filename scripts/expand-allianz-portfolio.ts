import { eq, sql } from "drizzle-orm";
import { db, pool } from "../server/db";
import { whiteLabelConfigs } from "../shared/schema";
import { expandAllianzPortfolio } from "../server/allianzPortfolioExpansion";

try {
  const explicitId = process.argv[2];
  const configs = await db.select().from(whiteLabelConfigs).where(
    explicitId ? eq(whiteLabelConfigs.id, explicitId) : sql`lower(trim(${whiteLabelConfigs.companyName})) = 'allianz'`,
  );
  if (configs.length !== 1) throw new Error("Specify the exact Allianz config ID; no ambiguous or active-tenant fallback.");
  console.log(JSON.stringify(await expandAllianzPortfolio(configs[0].id), null, 2));
} finally {
  await pool.end();
}