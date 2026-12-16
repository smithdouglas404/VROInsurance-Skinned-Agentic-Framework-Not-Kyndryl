import { refreshPacificoExecutiveBrief } from "../server/pacificoExecutiveBrief";
import { refreshPacificoProspectiveAssessments } from "../server/pacificoProspectiveCases";
import { pool } from "../server/db";

try {
  const cases = await refreshPacificoProspectiveAssessments();
  const executive = await refreshPacificoExecutiveBrief();
  console.log(JSON.stringify({ cases, executive }, null, 2));
} finally {
  await pool.end();
}
