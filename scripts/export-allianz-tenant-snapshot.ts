import { writeFile } from "node:fs/promises";
import { createAllianzTenantSnapshot, snapshotDigest } from "../server/allianzTenantTransfer";
import { pool } from "../server/db";

try {
  const snapshot = await createAllianzTenantSnapshot();
  const digest = snapshotDigest(snapshot);
  const payload = { snapshot, digest };
  const serialized = JSON.stringify(payload);
  const outputPath = "/tmp/allianz-tenant-snapshot.json";
  await writeFile(outputPath, serialized, { mode: 0o600 });
  const directRows = Object.values(snapshot.tables).reduce((sum, rows) => sum + rows.length, 0);
  const extraRows = Object.values(snapshot.extraRows).reduce((sum, rows) => sum + rows.length, 0);
  console.log(JSON.stringify({
    outputPath,
    digest,
    configId: snapshot.configId,
    companyName: snapshot.config.company_name,
    appliedAt: snapshot.config.applied_at,
    tableCount: Object.keys(snapshot.tables).length,
    directRows,
    relatedUnscopedRows: extraRows,
    bytes: Buffer.byteLength(serialized),
  }));
} finally {
  await pool.end();
}
