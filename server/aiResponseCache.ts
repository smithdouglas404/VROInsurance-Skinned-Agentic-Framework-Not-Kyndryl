import { db } from "./db";
import { aiResponseCache } from "@shared/schema";
import { eq, lt, sql as dsql } from "drizzle-orm";

export async function getCached<T = any>(key: string): Promise<T | null> {
  try {
    const rows = await db.select().from(aiResponseCache).where(eq(aiResponseCache.key, key));
    const row = rows[0];
    if (!row) return null;
    if (new Date(row.expiresAt).getTime() <= Date.now()) {
      db.delete(aiResponseCache).where(eq(aiResponseCache.key, key)).catch(() => {});
      return null;
    }
    return row.value as T;
  } catch {
    return null;
  }
}

export async function setCached(key: string, value: any, ttlHours: number): Promise<void> {
  if (ttlHours <= 0) return;
  const expiresAt = new Date(Date.now() + ttlHours * 3600_000);
  try {
    await db.insert(aiResponseCache)
      .values({ key, value, expiresAt })
      .onConflictDoUpdate({
        target: aiResponseCache.key,
        set: { value, expiresAt, createdAt: new Date() },
      });
  } catch (err: any) {
    console.error("[aiResponseCache] set failed:", err?.message);
  }
}

export async function purgeExpiredCache(): Promise<number> {
  try {
    const res = await db.delete(aiResponseCache).where(lt(aiResponseCache.expiresAt, new Date())).returning({ key: aiResponseCache.key });
    return res.length;
  } catch {
    return 0;
  }
}

export async function clearCacheByPrefix(prefix: string): Promise<number> {
  try {
    const res = await db.execute(dsql`DELETE FROM ai_response_cache WHERE key LIKE ${prefix + "%"}`);
    return (res as any)?.rowCount ?? 0;
  } catch {
    return 0;
  }
}
