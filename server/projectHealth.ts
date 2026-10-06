import { eq } from "drizzle-orm";
import { db } from "./db";
import { services, incidents, deployGates } from "@shared/schema";
import { projectHealth } from "@shared/projectHealth";

/** Scope every evidence query before resolving links; never use the active tenant. */
export async function withProjectHealth<T extends { id: string; status: string | null; configId: string | null }>(rows: T[], configId: string | null): Promise<T[]> {
  if (!configId || !rows.length) return rows;
  if (rows.some(row => row.configId !== configId)) {
    throw new Error("Project health requires projects from one explicit tenant.");
  }
  const [serviceRows, incidentRows, gateRows] = await Promise.all([
    db.select().from(services).where(eq(services.configId, configId)),
    db.select().from(incidents).where(eq(incidents.configId, configId)),
    db.select().from(deployGates).where(eq(deployGates.configId, configId)),
  ]);
  return rows.map(row => row.configId === configId
    ? { ...row, ...projectHealth(row, serviceRows, incidentRows, gateRows) } : row);
}
