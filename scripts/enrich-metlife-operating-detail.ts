import { pool } from "../server/db";
import { enrichMetlifeOperatingDetail } from "../server/metlifeOperatingDetail";
import { METLIFE_CONFIG_ID } from "../shared/metlifeProfile";

/** Explicit one-off: MetLife business cases, KPIs and focused AIOps catalog. Pass --force to re-apply. */
const result = await enrichMetlifeOperatingDetail(METLIFE_CONFIG_ID, { force: process.argv.includes("--force") });
console.log(JSON.stringify(result));
await pool.end();
