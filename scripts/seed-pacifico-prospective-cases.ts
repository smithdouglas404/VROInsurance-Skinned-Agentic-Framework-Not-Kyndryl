import { seedPacificoProspectiveCases } from "../server/pacificoProspectiveCases";
import { pool } from "../server/db";

try {
  const result = await seedPacificoProspectiveCases();
  console.log(JSON.stringify(result, null, 2));
} finally {
  await pool.end();
}
