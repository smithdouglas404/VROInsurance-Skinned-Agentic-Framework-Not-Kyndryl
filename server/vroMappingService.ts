import { sql } from "drizzle-orm";
import {
  VRO_ENTITY_TYPES,
  findVroRelationship,
  findVroRelationshipField,
  findVroOntologyRelationshipField,
  getVroFieldKind,
  type VroEntityType,
  type VroFieldKind,
  type VroOntologyEntityType,
  type VroOntologyRelationshipField,
  type VroRelationshipField,
} from "@shared/vroOntology";
import { db } from "./db";
import { ensureVroTemporalGraphSchema } from "./vroTemporalGraph";

export type VroMappedTarget =
  | { kind: VroFieldKind }
  | { kind: "relationship"; relationship: VroRelationshipField | VroOntologyRelationshipField };

/** Common target validation for Monday and Excel mappings. */
export function getVroMappedTarget(entityType: VroOntologyEntityType, targetField: string): VroMappedTarget | undefined {
  const legacyRelationship = VRO_ENTITY_TYPES.includes(entityType as VroEntityType)
    ? findVroRelationshipField(entityType as VroEntityType, targetField)
    : undefined;
  const relationship = legacyRelationship || findVroOntologyRelationshipField(entityType, targetField);
  if (relationship && findVroRelationship(relationship.predicate, entityType, relationship.entityType)) {
    return { kind: "relationship", relationship };
  }
  const kind = getVroFieldKind(entityType, targetField);
  return kind ? { kind } : undefined;
}

/** Relationship IDs must resolve to one explicit canonical entity in the same tenant. */
export async function resolveVroCanonicalReference(configId: string, entityType: VroOntologyEntityType, reference: string) {
  await ensureVroTemporalGraphSchema();
  const result = await db.execute(sql`SELECT canonical_key, display_name, source_identity
    FROM vro_graph_entities
    WHERE config_id=${configId} AND entity_type=${entityType}
      AND (canonical_key=${`vro:${entityType}:${reference}`}
        OR canonical_key=${reference}
        OR source_identity->>'canonicalId'=${reference}
        OR source_record_key=${reference}
        OR (source_system='monday' AND source_identity->>'itemId'=${reference}))
    ORDER BY canonical_key LIMIT 2`);
  if (result.rows.length === 0) return { status: "missing" as const };
  if (result.rows.length > 1) return { status: "ambiguous" as const };
  const entity = result.rows[0] as { canonical_key: string; display_name: string; source_identity: Record<string, unknown> };
  const prefix = `vro:${entityType}:`;
  const entityId = entity.canonical_key.startsWith(prefix)
    ? entity.canonical_key.slice(prefix.length)
    : String(entity.source_identity?.canonicalId || "");
  if (!entityId) return { status: "missing" as const };
  return { status: "resolved" as const, entityId, displayName: entity.display_name };
}
