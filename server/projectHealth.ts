import { eq } from "drizzle-orm";
import { db } from "./db";
import { services, incidents, deployGates } from "@shared/schema";
import { ALLIANZ_DEMO_ID } from "@shared/allianzDemoResults";
import { projectHealth } from "@shared/projectHealth";

/** Scope every evidence query before resolving links; never use the active tenant. */
export async function withProjectHealth<T extends { id: string; status: string | null; configId: string | null }>(rows: T[], configId: string | null): Promise<T[]> {
  if (configId !== ALLIANZ_DEMO_ID || !rows.length) return rows;
  const [serviceRows, incidentRows, gateRows] = await Promise.all([
    db.select().from(services).where(eq(services.configId, configId)),
    db.select().from(incidents).where(eq(incidents.configId, configId)),
    db.select().from(deployGates).where(eq(deployGates.configId, configId)),
  ]);
  return rows.map(row => row.configId === configId
    ? { ...row, ...projectHealth(row, serviceRows, incidentRows, gateRows) } : row);
}
