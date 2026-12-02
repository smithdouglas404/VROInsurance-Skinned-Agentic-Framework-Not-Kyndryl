import { pool } from "../server/db";
import { seedMetlifeMnaDeals } from "../server/metlifeMnaDeals";
import { METLIFE_CONFIG_ID } from "../shared/metlifeProfile";

/** Explicit one-off: MetLife M&A workspace deals. Pass --force to re-apply. */
const result = await seedMetlifeMnaDeals(METLIFE_CONFIG_ID, { force: process.argv.includes("--force") });
console.log(JSON.stringify(result));
await pool.end();
