import { z } from 'zod';

/**
 * Mirrored from `server/agentTools.ts` so `useObject` can incrementally
 * validate streamed JSON from `/api/agent/insight`. Keep these in sync.
 */
export const insightSpecSchema = z.object({
  headline: z.string(),
  summary: z.string(),
  highlights: z
    .array(
      z.object({
        label: z.string(),
        value: z.string(),
        delta: z.string().optional(),
        tone: z.enum(['positive', 'negative', 'neutral']).optional(),
      }),
    )
    .max(6)
    .optional(),
  recommendations: z
    .array(
      z.object({
        title: z.string(),
        rationale: z.string(),
        priority: z.enum(['critical', 'high', 'medium', 'low']).optional(),
      }),
    )
    .max(5)
    .optional(),
  confidence: z.number().min(0).max(1).optional(),
  sources: z
    .array(z.object({ label: z.string(), href: z.string().optional(), caption: z.string().optional() }))
    .optional(),
});

export type InsightSpec = z.infer<typeof insightSpecSchema>;
