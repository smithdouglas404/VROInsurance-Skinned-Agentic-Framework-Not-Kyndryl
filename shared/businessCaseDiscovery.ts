import { z } from "zod";

// The managed Anthropic structured-output endpoint rejects JSON Schema
// maxItems. Keep transport constraints simple, then validate the saved result.
export const discoveryModelSchema = z.object({
  questions: z.array(z.object({ question: z.string(), required: z.boolean() }).strict()),
  summary: z.string(),
}).strict();

export const discoveryOutputSchema = z.object({
  questions: z.array(z.object({
    question: z.string().trim().min(8).max(500),
    required: z.boolean(),
  }).strict()).max(8),
  summary: z.string().trim().min(8).max(2000),
}).strict();
