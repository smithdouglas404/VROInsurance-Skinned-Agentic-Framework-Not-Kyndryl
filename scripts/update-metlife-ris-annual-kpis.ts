import { pool } from "../server/db";
import { applyMetlifeRisAnnualReportKpis } from "../server/metlifeAnnualReportKpis";
import { METLIFE_CONFIG_ID } from "../shared/metlifeProfile";

if (process.env.NODE_ENV === "production") {
  throw new Error("This targeted KPI update is development-only.");
}

try {
  const result = await applyMetlifeRisAnnualReportKpis(METLIFE_CONFIG_ID);
  console.log(JSON.stringify(result));
} finally {
  await pool.end();
}
