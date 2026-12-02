import { z } from "zod";

/**
 * Recover a COMPLETE provider JSON response that failed strict schema
 * validation (e.g. a null/number where a string was required, a missing field,
 * or a stray row shape). Only fully parseable JSON is accepted: truncated or
 * partial output is never completed or guessed. Values are coerced to the
 * schema's shape; rows with no identifying content are dropped.
 */
export function recoverGroundingResponse<T extends z.ZodTypeAny>(
  schema: T,
  rawText: unknown,
): z.infer<T> | undefined {
  if (typeof rawText !== "string" || !rawText.trim()) return undefined;
  let text = rawText.trim();
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) text = fenced[1].trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const coerced = coerceToSchema(schema, parsed);
  const result = schema.safeParse(coerced);
  return result.success ? result.data : undefined;
}

function coerceToSchema(schema: z.ZodTypeAny, value: unknown): unknown {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable || schema instanceof z.ZodDefault) {
    return value === undefined || value === null ? value : coerceToSchema((schema as any)._def.innerType, value);
  }
  if (schema instanceof z.ZodString) {
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    return "";
  }
  if (schema instanceof z.ZodArray) {
    const element = schema.element as z.ZodTypeAny;
    const rows = Array.isArray(value) ? value : [];
    return rows
      .map(row => coerceToSchema(element, row))
      .filter(row => {
        if (element instanceof z.ZodString) return typeof row === "string" && row.trim() !== "";
        if (row && typeof row === "object") {
          return Object.values(row as Record<string, unknown>).some(v => typeof v === "string" ? v.trim() !== "" : Array.isArray(v) ? v.length > 0 : v != null);
        }
        return row != null;
      });
  }
  if (schema instanceof z.ZodObject) {
    const source = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
    const out: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(schema.shape as Record<string, z.ZodTypeAny>)) {
      out[key] = coerceToSchema(field, source[key]);
    }
    return out;
  }
  if (schema instanceof z.ZodEnum) {
    const options = (schema as z.ZodEnum<[string, ...string[]]>).options;
    return typeof value === "string" && options.includes(value) ? value : options[0];
  }
  return value;
}
