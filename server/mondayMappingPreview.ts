import { VRO_ONTOLOGY_VERSION, type VroOntologyEntityType, type VroImportableEntityType } from "@shared/vroOntology";
import type { VroMappingPreviewRow, VroMappingPreviewSummary } from "@shared/vroMappingPreview";
import type { MondayBoardColumn, MondayItem } from "./mondayClient";
import { mapMondayValue, mondaySourceRecordKey } from "./mondayWebhookProcessor";
import { getVroMappedTarget, validateVroMappedMeasureContext } from "./vroMappingService";

type MondayMethodology = "waterfall" | "safe";
type CanonicalResolution =
  | { status: "resolved"; entityId: string; displayName: string }
  | { status: "missing" }
  | { status: "ambiguous" };
type ResolveCanonicalReference = (entityType: VroOntologyEntityType, reference: string) => Promise<CanonicalResolution>;

export type MondayMappingPreviewInput = {
  boardId: string;
  boardName: string;
  entityType: VroImportableEntityType;
  methodology?: MondayMethodology;
  columns: Record<string, { targetField: string }>;
  mondayColumns: MondayBoardColumn[];
  items: MondayItem[];
  limited: boolean;
  sourceLimit?: number;
};

export async function buildMondayMappingPreview(
  input: MondayMappingPreviewInput,
  resolveReference: ResolveCanonicalReference,
): Promise<VroMappingPreviewSummary> {
  const knownColumns = new Map(input.mondayColumns.map(column => [column.id, column]));
  const resolutionCache = new Map<string, Promise<CanonicalResolution>>();
  const resolveCached = (entityType: VroOntologyEntityType, reference: string) => {
    const key = `${entityType}\u0000${reference}`;
    let pending = resolutionCache.get(key);
    if (!pending) {
      pending = resolveReference(entityType, reference);
      resolutionCache.set(key, pending);
    }
    return pending;
  };

  const preview: VroMappingPreviewRow[] = [];
  for (const [index, item] of input.items.entries()) {
    const errors: string[] = [];
    const warnings: string[] = [];
    const mapped: Record<string, unknown> = { title: item.name?.trim() || "" };
    const evidenceColumns: Array<Record<string, unknown>> = [];
    if (!item.id?.trim()) errors.push("The Monday item has no stable source ID.");
    if (!item.name?.trim()) errors.push("The Monday item has no title.");

    for (const [columnId, mapping] of Object.entries(input.columns)) {
      const column = knownColumns.get(columnId);
      const source = item.column_values?.find(value => value.id === columnId);
      if (!column || !source) {
        warnings.push(`Mapped source column "${column?.title || columnId}" has no value on this item.`);
        continue;
      }
      let value: unknown;
      try {
        value = mapMondayValue(item, columnId, mapping.targetField, input.entityType);
      } catch (error) {
        errors.push(error instanceof Error ? error.message : `Could not read mapped column "${column.title}".`);
        evidenceColumns.push({
          sourceColumnId: columnId,
          sourceColumnTitle: column.title,
          targetField: mapping.targetField,
          rawText: source.text,
          rawValue: source.value,
          conversionError: true,
        });
        continue;
      }
      evidenceColumns.push({
        sourceColumnId: columnId,
        sourceColumnTitle: column.title,
        sourceColumnType: column.type,
        targetField: mapping.targetField,
        rawText: source.text,
        rawValue: source.value,
      });
      if (value === null || value === undefined || value === "") {
        warnings.push(`No value was supplied for mapped field "${mapping.targetField}"; no value will be written for it.`);
        continue;
      }
      if (mapping.targetField === "currency" && typeof value === "string") {
        value = value.trim().toUpperCase();
      }

      const target = getVroMappedTarget(input.entityType, mapping.targetField);
      if (target?.kind === "relationship") {
        const references = String(value).split(/[;,]/).map(reference => reference.trim()).filter(Boolean);
        if (!target.relationship.multiple && references.length > 1) {
          errors.push(`"${column.title}" provides multiple IDs for single relationship "${mapping.targetField}".`);
          continue;
        }
        const resolvedValues: Array<{ id: string; name: string }> = [];
        for (const reference of references) {
          const result = await resolveCached(target.relationship.entityType, reference);
          if (result.status === "missing") {
            errors.push(`"${column.title}" references unknown ${target.relationship.label} ID "${reference}".`);
          } else if (result.status === "ambiguous") {
            errors.push(`"${column.title}" references ambiguous ${target.relationship.label} ID "${reference}".`);
          } else {
            resolvedValues.push({ id: result.entityId, name: result.displayName });
          }
        }
        if (resolvedValues.length === references.length && references.length > 0) {
          mapped[mapping.targetField] = target.relationship.multiple
            ? resolvedValues.map(result => result.id)
            : resolvedValues[0].id;
          evidenceColumns[evidenceColumns.length - 1].resolvedCanonicalReferences = resolvedValues;
        }
      } else {
        mapped[mapping.targetField] = value;
      }
    }

    errors.push(...validateVroMappedMeasureContext(mapped, {
      fields: Object.values(input.columns).map(({ targetField }) => ({ targetField })),
    }));
    preview.push({
      rowNumber: index + 1,
      sourceKey: item.id ? mondaySourceRecordKey(input.boardId, item.id) : "",
      title: item.name?.trim() || "",
      action: errors.length ? "quarantined" : "mapped",
      before: {},
      mapped,
      errors: [...new Set(errors)],
      warnings: [...new Set(warnings)],
      evidence: {
        sourceSystem: "monday",
        boardId: input.boardId,
        boardName: input.boardName,
        itemId: item.id,
        itemUpdatedAt: item.updated_at || null,
        group: item.group?.title || null,
        methodology: input.methodology || null,
        ontologyVersion: VRO_ONTOLOGY_VERSION,
        columns: evidenceColumns,
      },
    });
  }

  const mappedRows = preview.filter(row => row.action === "mapped").length;
  const rejectedRows = preview.length - mappedRows;
  return {
    sourceSystem: "monday",
    boardName: input.boardName,
    totalRows: input.items.length,
    mappedRows,
    rejectedRows,
    preview: preview.slice(0, 25),
    limited: input.limited,
    sourceLimit: input.sourceLimit,
    ontologyVersion: VRO_ONTOLOGY_VERSION,
  };
}
