import { z } from 'zod';

/**
 * Client mirror of `componentSpecSchema` from `server/agentTools.ts` (kept
 * in sync with the server, which is authoritative). Used by `useObject`
 * to validate streamed deltas in `<AgentSurface>`.
 */
export const componentSpecSchema = z.object({
  intent: z.string().min(2),
  blocks: z
    .array(
      z.discriminatedUnion('component', [
        z.object({
          component: z.literal('KpiTile'),
          label: z.string(),
          value: z.string(),
          delta: z.string().optional(),
          direction: z.enum(['up', 'down', 'flat']).optional(),
          tone: z.enum(['positive', 'negative', 'neutral']).optional(),
          caption: z.string().optional(),
        }),
        z.object({
          component: z.literal('BarChart'),
          title: z.string(),
          unit: z.string().optional(),
          series: z
            .array(z.object({ label: z.string(), value: z.number(), color: z.string().optional() }))
            .max(20),
        }),
        z.object({
          component: z.literal('LineChart'),
          title: z.string(),
          unit: z.string().optional(),
          series: z.array(z.object({ label: z.string(), value: z.number() })).max(40),
        }),
        z.object({
          component: z.literal('AlertList'),
          title: z.string(),
          items: z
            .array(
              z.object({
                title: z.string(),
                severity: z.enum(['critical', 'high', 'medium', 'low']).default('medium'),
                detail: z.string().optional(),
                projectName: z.string().optional(),
              }),
            )
            .max(8),
        }),
        z.object({
          component: z.literal('CommentaryBlock'),
          tone: z.enum(['positive', 'negative', 'neutral']).default('neutral'),
          title: z.string().optional(),
          body: z.string(),
          confidence: z.number().min(0).max(1).optional(),
        }),
        z.object({
          component: z.literal('RecommendationList'),
          title: z.string(),
          items: z
            .array(
              z.object({
                title: z.string(),
                rationale: z.string(),
                priority: z.enum(['critical', 'high', 'medium', 'low']).default('medium'),
              }),
            )
            .max(6),
        }),
      ]),
    )
    .min(1)
    .max(8),
  commentary: z.string().optional(),
  confidence: z.number().min(0).max(1).optional(),
  sources: z
    .array(z.object({ label: z.string(), href: z.string().optional(), caption: z.string().optional() }))
    .optional(),
});

export type ComponentSpec = z.infer<typeof componentSpecSchema>;
export type ComponentBlock = ComponentSpec['blocks'][number];

export const COMPONENT_REGISTRY = [
  'KpiTile',
  'BarChart',
  'LineChart',
  'AlertList',
  'CommentaryBlock',
  'RecommendationList',
] as const;

export type RegisteredComponent = (typeof COMPONENT_REGISTRY)[number];
