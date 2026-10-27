import { z } from "zod";

export const DASHBOARD_SECTIONS = ["delivery", "value-streams", "unified-workbench"] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];

export interface SectionWidgetDefinition {
  id: string;
  name: string;
  description: string;
}

export const SECTION_WIDGETS: Record<DashboardSection, SectionWidgetDefinition[]> = {
  delivery: [
    { id: "delivery-risk", name: "Delivery Risk", description: "Open delivery risks across the portfolio." },
    { id: "delivery-budget", name: "Delivery Budget", description: "Budget health for active delivery work." },
    { id: "business-benefits", name: "Benefits Realization", description: "Benefits being realized across the portfolio." },
    { id: "business-return", name: "Investment Return", description: "Return on strategic investment." },
    { id: "business-goals", name: "Strategic Goal Progress", description: "Progress against strategic goals." },
    { id: "business-customer-impact", name: "Customer Impact", description: "Customer outcomes from delivery work." },
    { id: "dash-cycle-time", name: "Cycle Time", description: "Average time for work to move through delivery." },
    { id: "dash-flow-efficiency", name: "Flow Efficiency", description: "Active time as a share of total elapsed time." },
    { id: "dash-throughput", name: "Throughput", description: "Completed work over the reporting period." },
    { id: "dash-wip-items", name: "Work in Progress", description: "Items currently in progress." },
  ],
  "value-streams": [
    { id: "stream-summary", name: "Value Stream Summary", description: "Headline value-stream health and performance." },
    { id: "stream-drivers", name: "Value Stream Drivers", description: "Key drivers influencing value-stream outcomes." },
  ],
  "unified-workbench": [
    { id: "stream-health", name: "Named value streams", description: "Source-linked streams and project counts." },
    { id: "financial-benefit", name: "Finance-validated actual", description: "Available stream-level realized value." },
    { id: "project-count", name: "Linked projects", description: "Projects assigned to named source streams." },
    { id: "projects-to-start", name: "Projects to start next", description: "Up to three created Draft or Pending Approval projects." },
    { id: "selected-measures", name: "Selected measures", description: "User-selected VRO KPIs with source and period details." },
    { id: "operational-quality", name: "Stream benefit targets", description: "Targets present in source records." },
    { id: "ai-unit", name: "Objective allocation", description: "Portfolio objective allocation by stream." },
  ],
};

export const DEFAULT_SECTION_WIDGETS: Record<DashboardSection, string[]> = {
  delivery: ["delivery-risk", "delivery-budget", "business-benefits", "business-return", "business-goals", "business-customer-impact"],
  "value-streams": ["stream-summary", "stream-drivers"],
  "unified-workbench": ["stream-health", "financial-benefit", "project-count"],
};

export const dashboardSectionSchema = z.enum(DASHBOARD_SECTIONS);
export const sectionWidgetIds = (section: DashboardSection): string[] =>
  SECTION_WIDGETS[section].map((widget) => widget.id);

export const personalSectionLayoutBodySchema = z.object({
  widgets: z.array(z.string()),
  featuredProjectIds: z.array(z.string().min(1)).max(3).optional(),
  selectedMeasureIds: z.array(z.string().min(1)).max(100).optional(),
}).strict().superRefine((body, context) => {
  for (const field of ["widgets", "featuredProjectIds", "selectedMeasureIds"] as const) {
    const values = body[field];
    if (values && new Set(values).size !== values.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [field],
        message: `${field} cannot contain duplicate ids`,
      });
    }
  }
});

export const companySectionLayoutBodySchema = z.object({
  availableWidgets: z.array(z.string()),
  defaultWidgets: z.array(z.string()),
}).strict();

export const reservedSectionLayoutSpecSchema = z.discriminatedUnion("scope", [
  z.object({
    kind: z.literal("dashboard-section-layout"),
    version: z.literal(1),
    section: dashboardSectionSchema,
    scope: z.literal("company"),
    availableWidgets: z.array(z.string()),
    defaultWidgets: z.array(z.string()),
  }).strict(),
  z.object({
    kind: z.literal("dashboard-section-layout"),
    version: z.literal(1),
    section: dashboardSectionSchema,
    scope: z.literal("user"),
    mode: z.enum(["custom", "company"]),
    widgets: z.array(z.string()).optional(),
    featuredProjectIds: z.array(z.string().min(1)).max(3).optional(),
    selectedMeasureIds: z.array(z.string().min(1)).max(100).optional(),
  }).strict(),
]);
export type ReservedSectionLayoutSpec = z.infer<typeof reservedSectionLayoutSpecSchema>;

export interface SectionLayoutResponse {
  section: DashboardSection;
  availableWidgets: string[];
  defaultWidgets: string[];
  effectiveWidgets: string[] | null;
  customized: boolean;
  featuredProjectIds: string[];
  selectedMeasureIds: string[];
}

export function validateUniqueKnownWidgets(
  section: DashboardSection,
  widgets: string[],
  approvedWidgets: string[] = sectionWidgetIds(section),
): string | null {
  const known = new Set(sectionWidgetIds(section));
  const approved = new Set(approvedWidgets);
  const seen = new Set<string>();
  for (const id of widgets) {
    if (!known.has(id)) return `Unknown widget id: ${id}`;
    if (seen.has(id)) return `Duplicate widget id: ${id}`;
    if (!approved.has(id)) return `Widget is not approved by the current company policy: ${id}`;
    seen.add(id);
  }
  return null;
}

export function resolveSectionLayout(
  section: DashboardSection,
  companySpec: ReservedSectionLayoutSpec | null,
  userSpec: ReservedSectionLayoutSpec | null,
): SectionLayoutResponse {
  const all = sectionWidgetIds(section);
  const company = companySpec?.scope === "company" && companySpec.section === section
    ? companySpec
    : null;
  const availableWidgets = company?.availableWidgets ?? all;
  const allowed = new Set(availableWidgets);
  const defaultWidgets = (company?.defaultWidgets ?? DEFAULT_SECTION_WIDGETS[section]).filter((id) => allowed.has(id));
  const user = userSpec?.scope === "user" && userSpec.section === section ? userSpec : null;
  if (!user) {
    return {
      section, availableWidgets, defaultWidgets, effectiveWidgets: null, customized: false,
      featuredProjectIds: [], selectedMeasureIds: [],
    };
  }
  if (user.mode === "company") {
    return {
      section, availableWidgets, defaultWidgets, effectiveWidgets: company ? defaultWidgets : null, customized: false,
      featuredProjectIds: [], selectedMeasureIds: [],
    };
  }
  return {
    section,
    availableWidgets,
    defaultWidgets,
    effectiveWidgets: (user.widgets ?? []).filter((id) => allowed.has(id)),
    customized: true,
    featuredProjectIds: section === "unified-workbench" ? user.featuredProjectIds ?? [] : [],
    selectedMeasureIds: section === "unified-workbench" ? user.selectedMeasureIds ?? [] : [],
  };
}