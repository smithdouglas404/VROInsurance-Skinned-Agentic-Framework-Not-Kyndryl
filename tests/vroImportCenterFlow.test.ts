import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Express } from "express";
import XLSX from "xlsx";
import { sql } from "drizzle-orm";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";
import { db } from "../server/db";
import { registerVroImportCenterRoutes } from "../server/vroImportCenter";

const databaseAvailable = Boolean(process.env.DATABASE_URL);

function makeWorkbook(sourceKey: string, phase: string): Buffer {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["Project ID", "Project name", "Methodology", "Waterfall phase"],
    [sourceKey, "Import Center flow test", "Waterfall", phase],
  ]), "Projects");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

function createImportRoutes() {
  const routes = new Map<string, Array<(...args: any[]) => unknown>>();
  const app = {
    get(path: string, ...handlers: Array<(...args: any[]) => unknown>) {
      routes.set(`GET ${path}`, handlers);
      return this;
    },
    post(path: string, ...handlers: Array<(...args: any[]) => unknown>) {
      routes.set(`POST ${path}`, handlers);
      return this;
    },
  };
  registerVroImportCenterRoutes(app as unknown as Express);

  return async (method: "GET" | "POST", path: string, input: {
    body?: Record<string, unknown>;
    params?: Record<string, string>;
    user?: { id: string; role: string };
    file?: { originalname: string; buffer: Buffer };
  } = {}) => {
    const actualSegments = path.split("/");
    const match = [...routes.entries()].find(([key]) => {
      const [registeredMethod, registeredPath] = key.split(" ", 2);
      if (registeredMethod !== method) return false;
      const registeredSegments = registeredPath.split("/");
      return registeredSegments.length === actualSegments.length &&
        registeredSegments.every((segment, index) =>
          segment.startsWith(":") || segment === actualSegments[index],
        );
    });
    const handlers = match?.[1];
    assert.ok(handlers?.length, `Expected route ${method} ${path} to be registered`);
    const handler = handlers.at(-1)!;
    const registeredSegments = match![0].split(" ", 2)[1].split("/");
    const params = Object.fromEntries(registeredSegments.flatMap((segment, index) =>
      segment.startsWith(":") ? [[segment.slice(1), actualSegments[index]]] : [],
    ));
    const request = {
      headers: { "x-config-id": ALLIANZ_VRO_CONFIG_ID },
      params: { ...params, ...input.params },
      body: input.body || {},
      user: input.user || { id: "import-flow-editor", role: "editor" },
      file: input.file,
    };
    let statusCode = 200;
    let responseBody: unknown;
    const response = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: unknown) {
        responseBody = body;
        return this;
      },
    };

    await handler(request, response);
    return { statusCode, body: responseBody as Record<string, any> };
  };
}

test("Import Center applies workbook revisions to the temporal graph only after approval", {
  skip: !databaseAvailable,
}, async () => {
  const invoke = createImportRoutes();
  const tag = randomUUID();
  const sourceKey = `FLOW-${tag}`;
  const mappingName = `Import flow ${tag}`;
  const sourceKeyPattern = `excel:${ALLIANZ_VRO_CONFIG_ID}:project:%:${sourceKey}`;
  const batchIds: string[] = [];
  const mappingIds: string[] = [];

  async function importRevision(phase: string, expectedAction: "create" | "unchanged" | "update", first = false) {
    const upload = await invoke("POST", "/api/vro/import-center/uploads", {
      body: { sheetName: "Projects", headerRow: "1", dataStartRow: "2", dataEndRow: "2" },
      file: { originalname: `import-${tag}.xlsx`, buffer: makeWorkbook(sourceKey, phase) },
    });
    assert.equal(upload.statusCode, 201);
    const batchId = upload.body.batch.id as string;
    batchIds.push(batchId);

    const mapping = await invoke("POST", "/api/vro/import-center/mappings", {
      body: {
        batchId,
        name: mappingName,
        entityType: "project",
        sourceKeyColumn: "Project ID",
        displayNameColumn: "Project name",
        methodology: "waterfall",
        fields: [
          { sourceColumn: "Project name", targetField: "title" },
          { sourceColumn: "Methodology", targetField: "methodology" },
          { sourceColumn: "Waterfall phase", targetField: "waterfall_phase" },
        ],
      },
      user: { id: "import-flow-admin", role: first ? "editor" : "admin" },
    });
    assert.equal(mapping.statusCode, 201);
    const mappingId = mapping.body.mapping.id as string;
    mappingIds.push(mappingId);

    if (first) {
      const pendingPreview = await invoke("POST", `/api/vro/import-center/batches/${batchId}/preview`, {
        body: { mappingId },
      });
      assert.equal(pendingPreview.statusCode, 200);
      assert.equal(pendingPreview.body.status, "awaiting_mapping_approval");
      assert.equal(pendingPreview.body.actions.create, 1);

      const prematureApply = await invoke("POST", `/api/vro/import-center/batches/${batchId}/apply`);
      assert.equal(prematureApply.statusCode, 409);
      const prematureGraph = await db.execute(sql`SELECT id FROM vro_graph_entities
        WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND source_record_key LIKE ${sourceKeyPattern}`);
      assert.equal(prematureGraph.rows.length, 0, "pending mappings must not write graph nodes");

      const approved = await invoke("POST", `/api/vro/import-center/mappings/${mappingId}/approve`, {
        params: { id: mappingId },
        user: { id: "import-flow-admin", role: "admin" },
      });
      assert.equal(approved.statusCode, 200);
      assert.equal(approved.body.mapping.status, "approved");
    }

    const preview = await invoke("POST", `/api/vro/import-center/batches/${batchId}/preview`, {
      body: { mappingId },
    });
    assert.equal(preview.statusCode, 200);
    assert.equal(preview.body.status, "previewed");
    assert.equal(preview.body.actions[expectedAction], 1);
    assert.equal(preview.body.actions.quarantined, 0);

    const applied = await invoke("POST", `/api/vro/import-center/batches/${batchId}/apply`, {
      params: { id: batchId },
    });
    assert.equal(applied.statusCode, 200);
    assert.equal(applied.body.status, "applied");
    assert.equal(applied.body.appliedRows, expectedAction === "unchanged" ? 0 : 1);
    assert.equal(applied.body.unchangedRows, expectedAction === "unchanged" ? 1 : 0);
  }

  try {
    await importRevision("Execution", "create", true);
    await importRevision("Execution", "unchanged");
    await importRevision("Closeout", "update");

    const graphEntities = await db.execute(sql`SELECT id, entity_type, source_system, source_record_key
      FROM vro_graph_entities
      WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND entity_type='project'
        AND source_record_key LIKE ${sourceKeyPattern}`);
    assert.equal(graphEntities.rows.length, 1);
    const entity = graphEntities.rows[0];
    assert.equal(entity.entity_type, "project");
    assert.equal(entity.source_system, "excel");

    const phaseFacts = await db.execute(sql`SELECT value, evidence, supersedes_fact_id
      FROM vro_graph_facts
      WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND entity_id=${entity.id}
        AND property_key='waterfall_phase'
      ORDER BY recorded_at, id`);
    assert.equal(phaseFacts.rows.length, 2, "the changed workbook value should append a new temporal fact");
    assert.equal(phaseFacts.rows[0].value, "Execution");
    assert.equal(phaseFacts.rows[1].value, "Closeout");
    assert.equal(phaseFacts.rows[1].supersedes_fact_id, phaseFacts.rows[0].id);
    const source = (phaseFacts.rows[1].evidence as Record<string, any>).source;
    assert.equal(source.sheetName, "Projects");
    assert.equal(source.rowNumber, 2);
    assert.equal(source.cells.find((cell: { sourceColumnTitle: string }) =>
      cell.sourceColumnTitle === "Waterfall phase")?.cellAddress, "D2");
  } finally {
    await db.execute(sql`DELETE FROM vro_graph_relationships
      WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND source_record_key LIKE ${sourceKeyPattern}`);
    await db.execute(sql`DELETE FROM vro_graph_facts
      WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND source_record_key LIKE ${sourceKeyPattern}`);
    await db.execute(sql`DELETE FROM vro_graph_entities
      WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND source_record_key LIKE ${sourceKeyPattern}`);
    for (const batchId of batchIds) {
      await db.execute(sql`DELETE FROM vro_import_batches
        WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND id=${batchId}`);
    }
    for (const mappingId of mappingIds) {
      await db.execute(sql`DELETE FROM vro_import_mappings
        WHERE config_id=${ALLIANZ_VRO_CONFIG_ID} AND id=${mappingId}`);
    }
  }
});
