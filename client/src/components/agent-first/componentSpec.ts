import { z } from 'zod';

/**
 * Per-widget grid placement. `colSpan` lets a block claim 1 (narrow) or 2
 * (wide) of the section's two columns. `rowSpan` lets a block claim two rows
 * for tall visualisations. Both default to 1 (narrow / single row) when
 * unset. Optional everywhere so existing layouts and the agent's basic
 * one-per-row outputs keep working unchanged.
 */
export const blockLayoutSchema = z
  .object({
    colSpan: z.union([z.literal(1), z.literal(2)]).optional(),
    rowSpan: z.union([z.literal(1), z.literal(2)]).optional(),
  })
  .optional();

export type BlockLayout = z.infer<typeof blockLayoutSchema>;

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
          layout: blockLayoutSchema,
          label: z.string(),
          value: z.string(),
          delta: z.string().optional(),
          direction: z.enum(['up', 'down', 'flat']).optional(),
          tone: z.enum(['positive', 'negative', 'neutral']).optional(),
          caption: z.string().optional(),
        }),
        z.object({
          component: z.literal('BarChart'),
          layout: blockLayoutSchema,
          title: z.string(),
          unit: z.string().optional(),
          series: z
            .array(z.object({ label: z.string(), value: z.number(), color: z.string().optional() }))
            .max(20),
        }),
        z.object({
          component: z.literal('LineChart'),
          layout: blockLayoutSchema,
          title: z.string(),
          unit: z.string().optional(),
          series: z.array(z.object({ label: z.string(), value: z.number() })).max(40),
        }),
        z.object({
          component: z.literal('AlertList'),
          layout: blockLayoutSchema,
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
          layout: blockLayoutSchema,
          tone: z.enum(['positive', 'negative', 'neutral']).default('neutral'),
          title: z.string().optional(),
          body: z.string(),
          confidence: z.number().min(0).max(1).optional(),
        }),
        z.object({
          component: z.literal('RecommendationList'),
          layout: blockLayoutSchema,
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
        z.object({
          component: z.literal('DataTable'),
          layout: blockLayoutSchema,
          title: z.string(),
          columns: z.array(z.string()).min(1).max(6),
          rows: z.array(z.array(z.string())).max(20),
        }),
        z.object({
          component: z.literal('Timeline'),
          layout: blockLayoutSchema,
          title: z.string(),
          items: z
            .array(
              z.object({
                date: z.string(),
                title: z.string(),
                detail: z.string().optional(),
                status: z.enum(['done', 'in-progress', 'planned', 'at-risk']).default('planned'),
              }),
            )
            .max(12),
        }),
        z.object({
          component: z.literal('ComparisonGrid'),
          layout: blockLayoutSchema,
          title: z.string(),
          leftLabel: z.string(),
          rightLabel: z.string(),
          rows: z
            .array(z.object({ left: z.string(), right: z.string(), category: z.string().optional() }))
            .max(10),
        }),
        z.object({
          component: z.literal('FunnelChart'),
          layout: blockLayoutSchema,
          title: z.string(),
          unit: z.string().optional(),
          stages: z
            .array(z.object({ label: z.string(), value: z.number() }))
            .min(2)
            .max(8),
        }),
        z.object({
          component: z.literal('ProjectCard'),
          layout: blockLayoutSchema,
          name: z.string(),
          status: z.enum(['on-track', 'at-risk', 'off-track', 'on-hold', 'done']).default('on-track'),
          owner: z.string().optional(),
          budget: z.string().optional(),
          spent: z.string().optional(),
          progressPct: z.number().min(0).max(100).optional(),
          okrPct: z.number().min(0).max(100).optional(),
          highlight: z.string().optional(),
        }),
      ]),
    )
    .min(1)
    .max(12),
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
  'DataTable',
  'Timeline',
  'ComparisonGrid',
  'FunnelChart',
  'ProjectCard',
] as const;

export type RegisteredComponent = (typeof COMPONENT_REGISTRY)[number];

/**
 * Client mirror of `layoutSpecSchema` (server/agentTools.ts). A LayoutSpec
 * is the agent-composed multi-WIDGET surface: a list of titled SECTIONS
 * (each a small ComponentSpec) that we persist to `dashboard_layouts` so
 * users can pin and revisit them.
 */
export const layoutSpecSchema = z.object({
  title: z.string().min(2),
  subtitle: z.string().optional(),
  intent: z.string().min(2),
  sections: z
    .array(
      z.object({
        id: z.string().min(1),
        title: z.string(),
        blocks: componentSpecSchema.shape.blocks,
        width: z.enum(['full', 'half']).default('full'),
      }),
    )
    .min(1)
    .max(12),
  commentary: z.string().optional(),
  confidence: z.number().min(0).max(1).optional(),
  sources: z
    .array(z.object({ label: z.string(), href: z.string().optional(), caption: z.string().optional() }))
    .optional(),
});

export type LayoutSpec = z.infer<typeof layoutSpecSchema>;
export type LayoutSection = LayoutSpec['sections'][number];
