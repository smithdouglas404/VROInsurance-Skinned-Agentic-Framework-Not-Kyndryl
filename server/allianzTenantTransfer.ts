import { createHash } from "node:crypto";
import { pool } from "./db";
import { invalidateConfigCache } from "./storage";

export const ALLIANZ_TRANSFER_CONFIG_ID = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
export const ALLIANZ_TRANSFER_EXPECTED_SHA256 = "d0e6f2ab638bde68d3bc9e291178c240090b7c2c51c14df5dd8bd755d58f52ba";

const EXTRA_TABLES = [
  "agent_task_queue",
  "vro_metrics",
  "notifications",
  "agent_activity_log",
  "agent_memory",
] as const;

type Row = Record<string, unknown>;
type Column = {
  column_name: string;
  data_type: string;
  udt_name: string;
  is_nullable: string;
  is_generated: string;
  identity_generation: string | null;
  column_default?: string | null;
  ordinal_position?: number;
};

export type AllianzTenantSnapshot = {
  version: 1;
  configId: string;
  exportedAt: string;
  config: Row;
  columns: Record<string, Column[]>;
  tables: Record<string, Row[]>;
  extraRows: Record<string, Row[]>;
};

const quoteIdentifier = (value: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error(`Unsafe database identifier: ${value}`);
  return `"${value}"`;
};

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map(key => [key, canonical(record[key])]));
  }
  return value;
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(canonical(value));
}

export function snapshotDigest(snapshot: AllianzTenantSnapshot): string {
  return createHash("sha256").update(stableStringify(snapshot)).digest("hex");
}

async function getColumns(client: any, tableNames: string[]): Promise<Record<string, Column[]>> {
  const result = await client.query(
    `SELECT table_name, column_name, data_type, udt_name, is_nullable,
            is_generated, identity_generation, column_default, ordinal_position
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])
      ORDER BY table_name, ordinal_position`,
    [tableNames],
  );
  const columns: Record<string, Column[]> = Object.fromEntries(tableNames.map(name => [name, []]));
  for (const row of result.rows as Array<Column & { table_name: string }>) {
    columns[row.table_name].push({
      column_name: row.column_name,
      data_type: row.data_type,
      udt_name: row.udt_name,
      is_nullable: row.is_nullable,
      is_generated: row.is_generated,
      identity_generation: row.identity_generation,
      column_default: row.column_default,
      ordinal_position: row.ordinal_position,
    });
  }
  if (tableNames.some(name => columns[name].length === 0)) {
    throw new Error("Development and production must have the same tenant tables before transfer.");
  }
  return columns;
}

async function readExtraRows(client: any, configId: string): Promise<Record<string, Row[]>> {
  const patterns = [`%"configId":"${configId}"%`];
  const result: Record<string, Row[]> = {};
  const queries: Record<(typeof EXTRA_TABLES)[number], { text: string; values: unknown[] }> = {
    agent_task_queue: {
      text: `SELECT to_jsonb(t) AS row FROM public.agent_task_queue t
        WHERE t.config_id IS NULL AND (
          t.target_id::text = $1
          OR t.target_id::text IN (SELECT id::text FROM public.projects WHERE config_id = $1)
          OR t.target_id::text IN (SELECT id::text FROM public.portfolios WHERE config_id = $1)
        ) ORDER BY to_jsonb(t)::text`,
      values: [configId],
    },
    vro_metrics: {
      text: `SELECT to_jsonb(t) AS row FROM public.vro_metrics t
        WHERE t.config_id IS NULL AND t.metric_key LIKE $1 ORDER BY to_jsonb(t)::text`,
      values: [`dash-${configId}-%`],
    },
    notifications: {
      text: `SELECT to_jsonb(t) AS row FROM public.notifications t
        WHERE t.config_id IS NULL AND t.source_id::text = $1 ORDER BY to_jsonb(t)::text`,
      values: [configId],
    },
    agent_activity_log: {
      text: `SELECT to_jsonb(t) AS row FROM public.agent_activity_log t
        WHERE t.config_id IS NULL AND t.details::text LIKE $1 ORDER BY to_jsonb(t)::text`,
      values: patterns,
    },
    agent_memory: {
      text: `SELECT to_jsonb(t) AS row FROM public.agent_memory t
        WHERE t.config_id IS NULL AND t.metadata::text LIKE $1 ORDER BY to_jsonb(t)::text`,
      values: patterns,
    },
  };
  for (const table of EXTRA_TABLES) {
    result[table] = (await client.query(queries[table].text, queries[table].values)).rows.map((row: { row: Row }) => row.row);
  }
  return result;
}

export async function createAllianzTenantSnapshot(): Promise<AllianzTenantSnapshot> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const configResult = await client.query(
      "SELECT to_jsonb(c) AS row FROM public.white_label_configs c WHERE c.id::text = $1",
      [ALLIANZ_TRANSFER_CONFIG_ID],
    );
    if (configResult.rows.length !== 1) throw new Error("The explicit Allianz Development config was not found.");
    const config = configResult.rows[0].row as Row;
    if (String(config.company_name ?? "").trim().toLowerCase().indexOf("allianz") < 0 || config.status !== "applied") {
      throw new Error("The source config must be the applied Allianz tenant.");
    }

    const tableResult = await client.query(
      `SELECT table_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'config_id'
        ORDER BY table_name`,
    );
    const tableNames = tableResult.rows.map((row: { table_name: string }) => String(row.table_name));
    if (!tableNames.length || tableNames.some(name => !/^[a-z_][a-z0-9_]*$/.test(name))) {
      throw new Error("Unexpected tenant table list.");
    }
    const columns = await getColumns(client, [...tableNames, "white_label_configs"]);
    const tables: Record<string, Row[]> = {};
    for (const name of tableNames) {
      const rows = await client.query(
        `SELECT to_jsonb(t) AS row FROM public.${quoteIdentifier(name)} t
          WHERE t.config_id::text = $1 ORDER BY to_jsonb(t)::text`,
        [ALLIANZ_TRANSFER_CONFIG_ID],
      );
      tables[name] = rows.rows.map((row: { row: Row }) => row.row);
    }
    const extraRows = await readExtraRows(client, ALLIANZ_TRANSFER_CONFIG_ID);
    await client.query("COMMIT");
    return {
      version: 1,
      configId: ALLIANZ_TRANSFER_CONFIG_ID,
      exportedAt: String(config.updated_at ?? config.applied_at ?? ""),
      config,
      columns,
      tables,
      extraRows,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function dependencyOrder(client: any, tableNames: string[]): Promise<string[]> {
  const result = await client.query(
    `SELECT child.relname AS child, parent.relname AS parent
       FROM pg_constraint con
       JOIN pg_class child ON child.oid = con.conrelid
       JOIN pg_namespace child_ns ON child_ns.oid = child.relnamespace
       JOIN pg_class parent ON parent.oid = con.confrelid
       JOIN pg_namespace parent_ns ON parent_ns.oid = parent.relnamespace
      WHERE con.contype = 'f' AND child_ns.nspname = 'public' AND parent_ns.nspname = 'public'`,
  );
  const names = new Set(tableNames);
  const parents = new Map(tableNames.map(name => [name, new Set<string>()]));
  for (const row of result.rows as Array<{ child: string; parent: string }>) {
    if (names.has(row.child) && names.has(row.parent)) parents.get(row.child)!.add(row.parent);
  }
  const remaining = new Set(tableNames);
  const ordered: string[] = [];
  while (remaining.size) {
    const ready = [...remaining].filter(name => [...parents.get(name)!].every(parent => !remaining.has(parent)));
    if (!ready.length) throw new Error("Tenant tables contain a foreign-key cycle; refusing a partial copy.");
    ready.sort();
    for (const name of ready) {
      remaining.delete(name);
      ordered.push(name);
    }
  }
  return ordered;
}

function assertShape(snapshot: AllianzTenantSnapshot) {
  if (snapshot.version !== 1 || snapshot.configId !== ALLIANZ_TRANSFER_CONFIG_ID) {
    throw new Error("Snapshot version or tenant ID does not match the approved Allianz transfer.");
  }
  if (String(snapshot.config?.company_name ?? "").trim().toLowerCase().indexOf("allianz") < 0 ||
      snapshot.config?.status !== "applied") {
    throw new Error("Snapshot must contain the applied Allianz config.");
  }
  const expectedExtraTables = [...EXTRA_TABLES].sort();
  if (stableStringify(Object.keys(snapshot.extraRows ?? {}).sort()) !== stableStringify(expectedExtraTables)) {
    throw new Error("Snapshot is missing the expected tenant-linked auxiliary rows.");
  }
  for (const [table, rows] of Object.entries(snapshot.tables ?? {})) {
    if (!/^[a-z_][a-z0-9_]*$/.test(table) || !Array.isArray(rows)) throw new Error("Invalid tenant table payload.");
    if (rows.some(row => String(row.config_id ?? "") !== snapshot.configId)) {
      throw new Error(`Snapshot contains a cross-tenant row in ${table}.`);
    }
  }
  for (const [table, rows] of Object.entries(snapshot.extraRows)) {
    if (!EXTRA_TABLES.includes(table as (typeof EXTRA_TABLES)[number]) || !Array.isArray(rows)) {
      throw new Error("Invalid auxiliary tenant row payload.");
    }
    if (rows.some(row => row.config_id != null)) throw new Error(`Auxiliary rows in ${table} must be unscoped.`);
  }
}

async function insertRows(client: any, table: string, rows: Row[], columns: Column[], explainOnly = false) {
  if (!rows.length) return;
  const insertColumns = columns.filter(column => column.is_generated !== "ALWAYS");
  const names = insertColumns.map(column => quoteIdentifier(column.column_name));
  if (!names.length) throw new Error(`No insertable columns for ${table}.`);
  const values = insertColumns.map(column => `(r).${quoteIdentifier(column.column_name)}`).join(", ");
  const overriding = insertColumns.some(column => column.identity_generation) ? "OVERRIDING SYSTEM VALUE " : "";
  const query = `INSERT INTO public.${quoteIdentifier(table)} (${names.join(", ")}) ${overriding}
     SELECT ${values} FROM jsonb_populate_recordset(NULL::public.${quoteIdentifier(table)}, $1::jsonb) AS r`;
  await client.query(explainOnly ? `EXPLAIN ${query}` : query, [JSON.stringify(rows)]);
}

async function tableFingerprint(client: any, table: string, excludedTenantIds: string[]) {
  const result = await client.query(
    `SELECT COUNT(*)::text AS count,
            md5(COALESCE(string_agg(md5(to_jsonb(t)::text), '' ORDER BY to_jsonb(t)::text), '')) AS digest
       FROM public.${quoteIdentifier(table)} t
      WHERE t.config_id IS NULL OR NOT (t.config_id::text = ANY($1::text[]))`,
    [excludedTenantIds],
  );
  return result.rows[0];
}

async function configurationFingerprint(client: any) {
  const result = await client.query(
    `SELECT COUNT(*)::text AS count,
            md5(COALESCE(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.id::text), '')) AS digest
       FROM public.white_label_configs t
      WHERE t.id::text <> $1 AND t.company_name NOT ILIKE '%allianz%'`,
    [ALLIANZ_TRANSFER_CONFIG_ID],
  );
  return result.rows[0];
}

async function assertSourceSchemaMatches(client: any, snapshot: AllianzTenantSnapshot) {
  const names = Object.keys(snapshot.columns).sort();
  const production = await getColumns(client, names);
  for (const name of names) {
    const signature = (columns: Column[]) => columns.map(column => [
      column.column_name, column.data_type, column.udt_name, column.is_nullable,
      column.is_generated, column.identity_generation,
    ]);
    if (stableStringify(signature(snapshot.columns[name])) !== stableStringify(signature(production[name]))) {
      throw new Error(`Production schema differs from Development for ${name}; publish the schema first.`);
    }
  }
  const scopedTables = await client.query(
    `SELECT table_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'config_id'
      ORDER BY table_name`,
  );
  if (stableStringify(scopedTables.rows.map((row: { table_name: string }) => row.table_name)) !==
      stableStringify(Object.keys(snapshot.tables).sort())) {
    throw new Error("Production tenant-table set differs from Development; refusing an incomplete copy.");
  }
}

async function assertCopiedRowsMatch(client: any, snapshot: AllianzTenantSnapshot) {
  const configResult = await client.query(
    "SELECT to_jsonb(t) AS row FROM public.white_label_configs t WHERE t.id::text = $1",
    [snapshot.configId],
  );
  if (configResult.rows.length !== 1 ||
      stableStringify(configResult.rows[0].row) !== stableStringify(snapshot.config)) {
    throw new Error("Post-insert verification failed for white_label_configs.");
  }
  for (const [table, rows] of Object.entries(snapshot.tables)) {
    const result = await client.query(
      `SELECT to_jsonb(t) AS row FROM public.${quoteIdentifier(table)} t
        WHERE t.config_id::text = $1 ORDER BY to_jsonb(t)::text`,
      [snapshot.configId],
    );
    const actual = result.rows.map((row: { row: Row }) => row.row);
    if (stableStringify(actual) !== stableStringify(rows)) {
      throw new Error(`Post-insert verification failed for ${table}.`);
    }
  }
  for (const table of EXTRA_TABLES) {
    const expected = snapshot.extraRows[table];
    const actual = await readExtraRows(client, snapshot.configId);
    if (stableStringify(actual[table]) !== stableStringify(expected)) {
      throw new Error(`Post-insert verification failed for auxiliary rows in ${table}.`);
    }
  }
}

async function updateSequences(client: any, tableNames: string[], columns: Record<string, Column[]>) {
  for (const table of tableNames) {
    for (const column of columns[table]) {
      if (!["smallint", "integer", "bigint"].includes(column.data_type) ||
          !column.column_default?.startsWith("nextval(")) continue;
      const sequenceResult = await client.query(
        "SELECT pg_get_serial_sequence($1, $2) AS sequence",
        [`public.${table}`, column.column_name],
      );
      const sequence = sequenceResult.rows[0]?.sequence as string | null;
      if (!sequence) continue;
      const sequenceName = sequence.replace(/^public\./, "");
      if (!/^[a-z_][a-z0-9_]*$/.test(sequenceName)) throw new Error("Unexpected sequence identifier.");
      const lastResult = await client.query(`SELECT last_value::bigint AS value FROM public.${quoteIdentifier(sequenceName)}`);
      const maxResult = await client.query(
        `SELECT MAX(${quoteIdentifier(column.column_name)})::bigint AS value
           FROM public.${quoteIdentifier(table)}`,
      );
      const next = Math.max(Number(lastResult.rows[0].value ?? 1), Number(maxResult.rows[0].value ?? 1), 1);
      await client.query("SELECT setval($1::regclass, $2, true)", [sequence, next]);
    }
  }
}

export async function promoteAllianzTenantSnapshot(
  snapshot: AllianzTenantSnapshot,
  suppliedDigest: string,
  options: { dryRun?: boolean } = {},
) {
  assertShape(snapshot);
  const digest = snapshotDigest(snapshot);
  if (digest !== suppliedDigest || digest !== ALLIANZ_TRANSFER_EXPECTED_SHA256) {
    throw new Error("Snapshot digest does not match the pinned Development Allianz snapshot.");
  }
  const tableNames = Object.keys(snapshot.tables).sort();
  if (!tableNames.length || tableNames.length !== Object.keys(snapshot.columns).length - 1 ||
      !snapshot.columns.white_label_configs) {
    throw new Error("Snapshot does not contain the complete tenant table set.");
  }

  const client = await pool.connect();
  let committed = false;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["allianz-tenant-snapshot-transfer"]);
    await assertSourceSchemaMatches(client, snapshot);

    const existing = await client.query(
      `SELECT id::text AS id, company_name FROM public.white_label_configs
        WHERE id::text = $1 OR company_name ILIKE '%allianz%' FOR UPDATE`,
      [snapshot.configId],
    );
    const order = await dependencyOrder(client, tableNames);
    if (options.dryRun) {
      if (existing.rows.length !== 1 || existing.rows[0].id !== snapshot.configId) {
        throw new Error("Development dry run requires only the exact source Allianz config.");
      }
      await insertRows(client, "white_label_configs", [snapshot.config], snapshot.columns.white_label_configs, true);
      for (const table of order) {
        await insertRows(
          client,
          table,
          [...snapshot.tables[table], ...(snapshot.extraRows[table] ?? [])],
          snapshot.columns[table],
          true,
        );
      }
      await assertCopiedRowsMatch(client, snapshot);
      await client.query("ROLLBACK");
      return {
        success: true,
        dryRun: true,
        configId: snapshot.configId,
        companyName: snapshot.config.company_name,
        tableCount: tableNames.length,
        rowCount: Object.values(snapshot.tables).reduce((sum, rows) => sum + rows.length, 0) +
          Object.values(snapshot.extraRows).reduce((sum, rows) => sum + rows.length, 0) + 1,
        appliedAt: snapshot.config.applied_at,
      };
    }
    if (existing.rows.length) {
      throw new Error("An Allianz config already exists in Production; refusing to overwrite it automatically.");
    }

    const excludedIds = [snapshot.configId];
    const before = new Map<string, Row>();
    for (const table of tableNames) before.set(table, await tableFingerprint(client, table, excludedIds));
    const configBefore = await configurationFingerprint(client);

    await insertRows(client, "white_label_configs", [snapshot.config], snapshot.columns.white_label_configs);
    for (const table of order) {
      const rows = [...snapshot.tables[table], ...(snapshot.extraRows[table] ?? [])];
      await insertRows(client, table, rows, snapshot.columns[table]);
    }

    if (!options.dryRun) await updateSequences(client, tableNames, snapshot.columns);
    await assertCopiedRowsMatch(client, snapshot);
    for (const table of tableNames) {
      const after = await tableFingerprint(client, table, excludedIds);
      if (stableStringify(before.get(table)) !== stableStringify(after)) {
        throw new Error(`Non-Allianz records changed in ${table}; rolling back.`);
      }
    }
    if (stableStringify(configBefore) !== stableStringify(await configurationFingerprint(client))) {
      throw new Error("Non-Allianz config records changed; rolling back.");
    }

    if (options.dryRun) {
      await client.query("ROLLBACK");
    } else {
      await client.query("COMMIT");
      committed = true;
      invalidateConfigCache();
    }
    return {
      success: true,
      dryRun: Boolean(options.dryRun),
      configId: snapshot.configId,
      companyName: snapshot.config.company_name,
      tableCount: tableNames.length,
      rowCount: Object.values(snapshot.tables).reduce((sum, rows) => sum + rows.length, 0) +
        Object.values(snapshot.extraRows).reduce((sum, rows) => sum + rows.length, 0) + 1,
      appliedAt: snapshot.config.applied_at,
    };
  } catch (error) {
    if (!committed) await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
