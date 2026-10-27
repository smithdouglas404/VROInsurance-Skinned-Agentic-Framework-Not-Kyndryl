import assert from "node:assert/strict";
import test from "node:test";
import {
  VRO_ONTOLOGY_VERSION,
  listVroOntologyRelationshipFields,
} from "@shared/vroOntology";
import { buildMondayMappingPreview } from "../server/mondayMappingPreview";
import { sourceCellEvidence, validateFieldMapping } from "../server/vroImportCenter";
import type { MondayItem } from "../server/mondayClient";

const methodologyCases = [
  {
    entityType: "waterfall_phase" as const,
    methodology: "waterfall" as const,
    relationship: ["has_milestone", "waterfall_milestone"] as const,
  },
  {
    entityType: "safe_feature" as const,
    methodology: "safe" as const,
    relationship: ["decomposes_into", "safe_story"] as const,
  },
];

test("Monday and workbook mapping share typed Waterfall and SAFe ontology contracts", async () => {
  for (const [index, example] of methodologyCases.entries()) {
    const relationship = listVroOntologyRelationshipFields(example.entityType)
      .find(field => field.predicate === example.relationship[0] && field.entityType === example.relationship[1]);
    assert.ok(relationship, `${example.entityType} exposes its native typed relationship`);

    const mapping = {
      batchId: "345e563e-344b-49d7-8544-9d827d4be8fe",
      name: `${example.methodology} plan export`,
      entityType: example.entityType,
      methodology: example.methodology,
      sourceKeyColumn: "Source ID",
      displayNameColumn: "Title",
      fields: [
        { sourceColumn: "Title", targetField: "title" },
        { sourceColumn: "Related IDs", targetField: relationship.field },
      ],
    };
    const headers = ["Source ID", "Title", "Related IDs"];
    assert.deepEqual(validateFieldMapping(mapping, headers), []);

    const sourceId = `source-${index + 1}`;
    const canonicalId = `vro:${example.relationship[1]}:${index + 1}`;
    const item: MondayItem = {
      id: sourceId,
      name: `${example.methodology} plan item`,
      updated_at: "2026-10-27T12:00:00Z",
      column_values: [{
        id: "related",
        title: "Related IDs",
        type: "text",
        text: "related-source-id",
        value: "related-source-id",
      }],
    };
    const preview = await buildMondayMappingPreview({
      boardId: `board-${index + 1}`,
      boardName: `${example.methodology} plan`,
      entityType: example.entityType,
      methodology: example.methodology,
      columns: { related: { targetField: relationship.field } },
      mondayColumns: [{ id: "related", title: "Related IDs", type: "text" }],
      items: [item],
      limited: false,
    }, async (entityType, reference) => {
      assert.equal(entityType, example.relationship[1]);
      assert.equal(reference, "related-source-id");
      return { status: "resolved", entityId: canonicalId, displayName: "Resolved linked record" };
    });

    assert.equal(preview.ontologyVersion, VRO_ONTOLOGY_VERSION);
    assert.equal(preview.preview[0].action, "mapped");
    assert.deepEqual(
      preview.preview[0].mapped?.[relationship.field],
      relationship.multiple ? [canonicalId] : canonicalId,
    );
    assert.equal(preview.preview[0].evidence?.methodology, example.methodology);
    assert.equal(preview.preview[0].evidence?.itemId, sourceId);
    const mondayColumns = preview.preview[0].evidence?.columns as Array<Record<string, unknown>>;
    assert.equal(mondayColumns[0].sourceColumnId, "related");
    assert.equal(mondayColumns[0].targetField, relationship.field);

    const workbookEvidence = sourceCellEvidence(
      headers,
      mapping,
      { "Source ID": sourceId, Title: "Workbook plan item", "Related IDs": "related-source-id" },
      12,
      "project-plan.xlsx",
      `sha256-${index + 1}`,
      "Plan",
      1,
    );
    assert.equal(workbookEvidence.sourceSystem, "excel");
    assert.equal(workbookEvidence.sheetName, "Plan");
    assert.equal(workbookEvidence.rowNumber, 12);
    assert.deepEqual(workbookEvidence.cells.map(cell => cell.sourceColumn), ["Title", "Related IDs"]);
    assert.deepEqual(workbookEvidence.cells.map(cell => cell.cellAddress), ["C12", "D12"]);
  }
});
