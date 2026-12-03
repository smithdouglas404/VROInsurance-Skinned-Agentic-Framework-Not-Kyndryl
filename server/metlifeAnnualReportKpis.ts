import type { PoolClient } from "pg";
import { pool } from "./db";
import {
  METLIFE_2025_ANNUAL_REPORT_URL,
  METLIFE_COMPANY_NAME,
  METLIFE_CONFIG_ID,
  METLIFE_RIS_ANNUAL_REPORT_KPI_REPLACEMENTS,
  METLIFE_RIS_ANNUAL_REPORT_PERIOD,
  METLIFE_RIS_ANNUAL_REPORT_SCOPE,
  METLIFE_RIS_ANNUAL_REPORT_SOURCE,
} from "../shared/metlifeProfile";

/**
 * Replace only the three known stale/unverified RIS scaffold rows with facts
 * from the 2025 10-K. The expected old values are preconditions so this cannot
 * overwrite a later owner edit or a different tenant's data.
 */
export async function applyMetlifeRisAnnualReportKpis(configId: string) {
  if (configId !== METLIFE_CONFIG_ID) throw new Error("MetLife tenant scope is required.");

  const client = await pool.connect();
  let updated = 0;
  let unchanged = 0;
  try {
    await client.query("BEGIN");
    const { rows: [config] } = await client.query(
      "SELECT company_name FROM white_label_configs WHERE id=$1 FOR UPDATE",
      [configId],
    );
    if (!config || config.company_name !== METLIFE_COMPANY_NAME) {
      throw new Error("MetLife identity mismatch.");
    }

    const divisionId = `${configId}-seg-retirement-income`;
    for (const fact of METLIFE_RIS_ANNUAL_REPORT_KPI_REPLACEMENTS) {
      const { rows } = await client.query(
        `SELECT id, name, value_2023, value_2024, unit, source, source_url, reporting_period,
                measured_scope, evidence_verified, status
           FROM division_kpis
          WHERE config_id=$1 AND division_id=$2 AND (name=$3 OR name=$4)
          FOR UPDATE`,
        [configId, divisionId, fact.oldName, fact.name],
      );
      if (rows.length !== 1) {
        throw new Error(`Expected one RIS KPI row for "${fact.oldName}" or "${fact.name}", found ${rows.length}.`);
      }

      const row = rows[0];
      const isAlreadyApplied = row.name === fact.name
        && row.value_2023 === fact.value2023
        && row.value_2024 === fact.value2024
        && row.unit === fact.unit
        && row.source_url === METLIFE_2025_ANNUAL_REPORT_URL
        && row.reporting_period === METLIFE_RIS_ANNUAL_REPORT_PERIOD
        && row.measured_scope === METLIFE_RIS_ANNUAL_REPORT_SCOPE
        && row.evidence_verified === true;
      if (isAlreadyApplied) {
        unchanged++;
        continue;
      }

      const matchesExpectedScaffold = row.name === fact.oldName
        && row.value_2023 === fact.expectedValue2023
        && row.value_2024 === fact.expectedValue2024
        && row.source === fact.expectedSource
        && row.evidence_verified === false;
      if (!matchesExpectedScaffold) {
        throw new Error(`RIS KPI "${fact.oldName}" no longer matches its expected unverified scaffold values.`);
      }

      await client.query(
        `UPDATE division_kpis
            SET name=$3, value_2023=$4, value_2024=$5, target_2025=NULL, unit=$6,
                trend='up', status='reported', source=$7, source_url=$8,
                reporting_period=$9, measured_scope=$10, evidence_verified=true
          WHERE id=$1 AND config_id=$2`,
        [
          row.id,
          configId,
          fact.name,
          fact.value2023,
          fact.value2024,
          fact.unit,
          METLIFE_RIS_ANNUAL_REPORT_SOURCE,
          METLIFE_2025_ANNUAL_REPORT_URL,
          METLIFE_RIS_ANNUAL_REPORT_PERIOD,
          METLIFE_RIS_ANNUAL_REPORT_SCOPE,
        ],
      );
      updated++;
    }

    await client.query("COMMIT");
    return { updated, unchanged, period: METLIFE_RIS_ANNUAL_REPORT_PERIOD };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
