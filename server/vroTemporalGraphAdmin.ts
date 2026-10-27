import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { auditTrail } from "@shared/schema";
import { db } from "./db";
import { ensureMondayVroTemporalFactSchema } from "./mondayWebhookProcessor";
import { ensureVroTemporalGraphSchema } from "./vroTemporalGraph";

export const VRO_GRAPH_RESET_CONFIRMATION = "DELETE ALL GRAPH DATA";

export interface VroTemporalGraphCounts {
  entities: number;
  entityVersions: number;
  facts: number;
  relationships: number;
}

export interface VroTemporalGraphResetPreview {
  counts: VroTemporalGraphCounts;
  approvedReviewsToRequeue: number;
}

type GraphExecutor = Pick<Parameters<Parameters<typeof db.transaction>[0]>[0], "execute">;

export class VroTemporalGraphPreviewChangedError extends Error {
  constructor(readonly currentPreview: VroTemporalGraphResetPreview) {
    super("The graph changed after preview. Review the refreshed counts before resetting it.");
    this.name = "VroTemporalGraphPreviewChangedError";
  }
}

function samePreview(left: VroTemporalGraphResetPreview, right: VroTemporalGraphResetPreview): boolean {
  return left.approvedReviewsToRequeue === right.approvedReviewsToRequeue &&
    left.counts.entities === right.counts.entities &&
    left.counts.entityVersions === right.counts.entityVersions &&
    left.counts.facts === right.counts.facts &&
    left.counts.relationships === right.counts.relationships;
}

function countValue(value: unknown): number {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error("The graph reset preview returned an invalid row count.");
  }
  return count;
}

async function readPreview(
  executor: GraphExecutor,
  configId: string,
): Promise<VroTemporalGraphResetPreview> {
  const result = await executor.execute(sql`
    SELECT
      (SELECT count(*) FROM vro_graph_entities WHERE config_id=${configId}) AS entities,
      (SELECT count(*) FROM vro_graph_entity_versions WHERE config_id=${configId}) AS entity_versions,
      (SELECT count(*) FROM vro_graph_facts WHERE config_id=${configId}) AS facts,
      (SELECT count(*) FROM vro_graph_relationships WHERE config_id=${configId}) AS relationships,
      (SELECT count(*) FROM monday_vro_opportunity_reviews
        WHERE config_id=${configId} AND status='approved' AND approved_entity_id IS NOT NULL) AS approved_reviews_to_requeue
  `);
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new Error("The graph reset preview could not be read.");
  return {
    counts: {
      entities: countValue(row.entities),
      entityVersions: countValue(row.entity_versions),
      facts: countValue(row.facts),
      relationships: countValue(row.relationships),
    },
    approvedReviewsToRequeue: countValue(row.approved_reviews_to_requeue),
  };
}

export async function previewVroTemporalGraphReset(configId: string): Promise<VroTemporalGraphResetPreview> {
  await ensureVroTemporalGraphSchema();
  await ensureMondayVroTemporalFactSchema();
  return readPreview(db, configId);
}

export async function resetVroTemporalGraphForConfig(
  configId: string,
  expected: VroTemporalGraphResetPreview,
  actorId: string,
): Promise<VroTemporalGraphResetPreview> {
  await ensureVroTemporalGraphSchema();
  await ensureMondayVroTemporalFactSchema();
  return db.transaction(async tx => {
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL SERIALIZABLE`);
    const currentPreview = await readPreview(tx, configId);
    if (!samePreview(currentPreview, expected)) {
      throw new VroTemporalGraphPreviewChangedError(currentPreview);
    }

    const relationships = await tx.execute(sql`
      DELETE FROM vro_graph_relationships WHERE config_id=${configId} RETURNING id
    `);
    const facts = await tx.execute(sql`
      DELETE FROM vro_graph_facts WHERE config_id=${configId} RETURNING id
    `);
    const entityVersions = await tx.execute(sql`
      DELETE FROM vro_graph_entity_versions WHERE config_id=${configId} RETURNING id
    `);
    const entities = await tx.execute(sql`
      DELETE FROM vro_graph_entities WHERE config_id=${configId} RETURNING id
    `);
    const requeued = await tx.execute(sql`
      UPDATE monday_vro_opportunity_reviews
      SET graph_projection_status='pending',
        graph_projection_error='Graph data was reset by an authorized admin; retry to reproject this approved review.',
        graph_projected_at=NULL, updated_at=now()
      WHERE config_id=${configId} AND status='approved' AND approved_entity_id IS NOT NULL
      RETURNING id
    `);
    const result = {
      counts: {
        entities: entities.rows.length,
        entityVersions: entityVersions.rows.length,
        facts: facts.rows.length,
        relationships: relationships.rows.length,
      },
      approvedReviewsToRequeue: requeued.rows.length,
    };
    await tx.insert(auditTrail).values({
      confirmationCode: randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(),
      actionType: "vro_graph_reset",
      actionStatus: "completed",
      entityType: "vro_temporal_graph",
      entityId: configId,
      entityTitle: "Allianz VRO tenant graph",
      userId: actorId,
      userName: actorId,
      componentSource: "Monday VRO admin",
      metadata: JSON.stringify({
        scope: "Allianz development workspace",
        deleted: result.counts,
        approvedReviewsQueuedForReprojection: result.approvedReviewsToRequeue,
      }),
      configId,
    });
    return result;
  });
}
