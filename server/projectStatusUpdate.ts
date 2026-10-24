import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { auditTrail, projects } from "@shared/schema";
import type { EditableProjectStatus } from "@shared/projectStatus";
import { db } from "./db";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function updateProjectStatusTx(
  tx: Tx,
  input: {
    configId: string;
    projectId: string;
    projectName: string;
    previousStatus: string | null;
    status: EditableProjectStatus;
    actorId: string | null;
  },
) {
  const [project] = await tx.update(projects).set({ status: input.status })
    .where(and(eq(projects.id, input.projectId), eq(projects.configId, input.configId)))
    .returning();
  if (!project) return undefined;

  await tx.insert(auditTrail).values({
    confirmationCode: randomUUID().replace(/-/g, "").slice(0, 12),
    actionType: "project.status.changed",
    actionStatus: "completed",
    entityType: "project",
    entityId: project.id,
    entityTitle: input.projectName,
    agentSource: "user",
    projectId: project.id,
    projectName: input.projectName,
    userId: input.actorId,
    componentSource: "ProjectDetailPage",
    metadata: JSON.stringify({ previousStatus: input.previousStatus, status: input.status }),
    configId: input.configId,
  });
  return project;
}
