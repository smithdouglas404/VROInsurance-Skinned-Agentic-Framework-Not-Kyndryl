import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { db } from "./db";
import {
  businessOutcomeRecords,
  keyResults,
  okrs,
  projects,
  tenantUserRoles,
  type BusinessOutcomeRecordRow,
  type KeyResult,
  type Okr,
  type Project,
} from "@shared/schema";
import type { OutcomeRecordInput } from "@shared/businessOutcomeRecords";

export type StoredTenantRole = "admin" | "editor" | "viewer";
export type OwnedOkr = Okr & { keyResults: KeyResult[] };

export interface BusinessOutcomeRecordRepository {
  getTenantRole(configId: string, userId: string): Promise<StoredTenantRole | undefined>;
  listProjects(configId: string): Promise<Project[]>;
  listOkrs(configId: string): Promise<OwnedOkr[]>;
  list(configId: string): Promise<BusinessOutcomeRecordRow[]>;
  get(configId: string, id: string): Promise<BusinessOutcomeRecordRow | undefined>;
  create(configId: string, userId: string, input: OutcomeRecordInput): Promise<BusinessOutcomeRecordRow>;
  update(configId: string, id: string, input: OutcomeRecordInput): Promise<BusinessOutcomeRecordRow | undefined>;
  delete(configId: string, id: string): Promise<boolean>;
}

let tableReady: Promise<void> | null = null;

export function ensureBusinessOutcomeRecordTable(): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS tenant_user_roles (
          id varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          config_id text NOT NULL,
          user_id varchar NOT NULL,
          role text DEFAULT 'viewer' NOT NULL,
          created_at timestamp DEFAULT now() NOT NULL,
          updated_at timestamp DEFAULT now() NOT NULL
        )
      `);
      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS tenant_user_roles_config_user_idx
        ON tenant_user_roles (config_id, user_id)
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS business_outcome_records (
          id varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
          config_id text NOT NULL,
          kind text NOT NULL,
          subject_id text NOT NULL,
          period_start text NOT NULL,
          period_end text NOT NULL,
          payload jsonb NOT NULL,
          created_by varchar NOT NULL,
          created_at timestamp DEFAULT now() NOT NULL,
          updated_at timestamp DEFAULT now() NOT NULL
        )
      `);
      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS business_outcome_records_scope_period_idx
        ON business_outcome_records (config_id, kind, subject_id, period_start, period_end)
      `);
    })().catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  return tableReady;
}

export const databaseBusinessOutcomeRecordRepository: BusinessOutcomeRecordRepository = {
  async getTenantRole(configId, userId) {
    const [row] = await db.select({ role: tenantUserRoles.role }).from(tenantUserRoles)
      .where(and(eq(tenantUserRoles.configId, configId), eq(tenantUserRoles.userId, userId))).limit(1);
    return row?.role as StoredTenantRole | undefined;
  },
  listProjects(configId) {
    return db.select().from(projects).where(eq(projects.configId, configId)).orderBy(asc(projects.name));
  },
  async listOkrs(configId) {
    const ownedOkrs = await db.select().from(okrs).where(eq(okrs.configId, configId)).orderBy(asc(okrs.objective));
    if (!ownedOkrs.length) return [];
    // Parent OKR ownership is authoritative; older key-result rows may not have
    // config_id populated even though their parent is correctly tenant scoped.
    const results = await db.select().from(keyResults)
      .where(inArray(keyResults.okrId, ownedOkrs.map((okr) => okr.id)));
    return ownedOkrs.map((okr) => ({
      ...okr,
      keyResults: results.filter((result) => result.okrId === okr.id),
    }));
  },
  list(configId) {
    return db.select().from(businessOutcomeRecords)
      .where(eq(businessOutcomeRecords.configId, configId))
      .orderBy(asc(businessOutcomeRecords.periodStart), asc(businessOutcomeRecords.createdAt));
  },
  async get(configId, id) {
    const [row] = await db.select().from(businessOutcomeRecords)
      .where(and(eq(businessOutcomeRecords.configId, configId), eq(businessOutcomeRecords.id, id))).limit(1);
    return row;
  },
  async create(configId, userId, input) {
    const [row] = await db.insert(businessOutcomeRecords).values({
      configId, createdBy: userId, kind: input.kind, subjectId: input.subjectId,
      periodStart: input.periodStart, periodEnd: input.periodEnd, payload: input,
    }).returning();
    return row;
  },
  async update(configId, id, input) {
    const [row] = await db.update(businessOutcomeRecords).set({
      periodStart: input.periodStart, periodEnd: input.periodEnd, payload: input, updatedAt: new Date(),
    }).where(and(eq(businessOutcomeRecords.configId, configId), eq(businessOutcomeRecords.id, id))).returning();
    return row;
  },
  async delete(configId, id) {
    const rows = await db.delete(businessOutcomeRecords)
      .where(and(eq(businessOutcomeRecords.configId, configId), eq(businessOutcomeRecords.id, id)))
      .returning({ id: businessOutcomeRecords.id });
    return rows.length > 0;
  },
};