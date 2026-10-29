import { z } from "zod";
import type { BusinessCaseIntake } from "./businessCaseLifecycle";

export const BUSINESS_CASE_WORKBOOK_TARGETS = [
  { key: "name", label: "Business Case title", kind: "text" },
  { key: "problem", label: "Problem or opportunity", kind: "text" },
  { key: "intendedOutcome", label: "Intended outcome", kind: "text" },
  { key: "sponsor", label: "Business sponsor", kind: "text" },
  { key: "businessOwner", label: "Business owner", kind: "text" },
  { key: "divisionId", label: "Business segment", kind: "id" },
  { key: "portfolioId", label: "VRO portfolio", kind: "id" },
  { key: "valueStreamId", label: "Value stream", kind: "id" },
  { key: "opportunityType", label: "Opportunity type", kind: "enum", options: [
    { value: "innovation", label: "Innovation" },
    { value: "revenue-generating", label: "Revenue-generating" },
    { value: "cost-reduction", label: "Cost reduction" },
    { value: "efficiency", label: "Efficiency" },
  ] },
  { key: "isRegulatory", label: "Regulatory", kind: "boolean" },
  { key: "accountingType", label: "Accounting treatment", kind: "enum", options: [
    { value: "capex", label: "CapEx" }, { value: "opex", label: "OpEx" },
    { value: "mixed", label: "Mixed" }, { value: "undecided", label: "Undecided" },
  ] },
  { key: "investment", label: "Requested investment", kind: "number" },
  { key: "currency", label: "Reporting currency", kind: "enum" },
  { key: "indicativeReturnEstimate", label: "Indicative return estimate", kind: "text" },
  { key: "valueRealizationStatement", label: "Value realization statement", kind: "text" },
  { key: "valueMetricIdeas", label: "Value metrics or KPI ideas", kind: "text" },
  { key: "scope", label: "Scope and exclusions", kind: "text" },
  { key: "alternatives", label: "Alternatives", kind: "text" },
  { key: "dependencies", label: "Dependencies", kind: "text" },
  { key: "risksAndMitigations", label: "Risks and mitigations", kind: "text" },
  { key: "regulatoryContext", label: "Regulations and controls", kind: "text" },
  { key: "financials.volume", label: "Financial · annual eligible volume", kind: "number" },
  { key: "financials.unitCost", label: "Financial · value per unit", kind: "number" },
  { key: "financials.expectedBenefitPct", label: "Financial · expected benefit rate (%)", kind: "number" },
  { key: "financials.operatingCost", label: "Financial · annual operating cost", kind: "number" },
  { key: "financials.cashConversionPct", label: "Financial · cash conversion (%)", kind: "number" },
  { key: "financials.implementationCost", label: "Financial · implementation cost", kind: "number" },
  { key: "financials.adoptionPct", label: "Financial · adoption (%)", kind: "number" },
  { key: "financials.containmentPct", label: "Financial · containment (%)", kind: "number" },
  { key: "financials.handlingReductionPct", label: "Financial · handling reduction (%)", kind: "number" },
  { key: "financials.aiRunCostPerUnit", label: "Financial · AI run cost per unit", kind: "number" },
  { key: "financials.monthsToLaunch", label: "Financial · months to launch", kind: "number" },
  { key: "financials.period", label: "Financial · period", kind: "text" },
  { key: "measures.objective", label: "Primary measure · objective", kind: "text" },
  { key: "measures.keyResult", label: "Primary measure · key result", kind: "text" },
  { key: "measures.kpi", label: "Primary measure · KPI", kind: "text" },
  { key: "measures.baseline", label: "Primary measure · baseline", kind: "number" },
  { key: "measures.baselinePeriod", label: "Primary measure · baseline period", kind: "text" },
  { key: "measures.baselineReference", label: "Primary measure · baseline source", kind: "text" },
  { key: "measures.current", label: "Primary measure · current value", kind: "number" },
  { key: "measures.target", label: "Primary measure · target", kind: "number" },
  { key: "measures.targetDate", label: "Primary measure · target date", kind: "text" },
  { key: "measures.unit", label: "Primary measure · unit", kind: "text" },
  { key: "measures.period", label: "Primary measure · reporting period", kind: "text" },
  { key: "measures.category", label: "Primary measure · category", kind: "enum", options: [
    { value: "financial", label: "Financial" }, { value: "capacity", label: "Capacity" },
    { value: "customer", label: "Customer" }, { value: "regulatory", label: "Regulatory" },
    { value: "resilience", label: "Resilience" }, { value: "strategic", label: "Strategic" },
    { value: "delivery", label: "Delivery" },
  ] },
  { key: "measures.improvementDirection", label: "Primary measure · direction", kind: "enum", options: [
    { value: "higher", label: "Higher is better" }, { value: "lower", label: "Lower is better" },
  ] },
  { key: "measures.cadence", label: "Primary measure · update cadence", kind: "enum", options: [
    { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" },
    { value: "quarterly", label: "Quarterly" }, { value: "annual", label: "Annual" },
  ] },
  { key: "measures.owner", label: "Primary measure · owner", kind: "text" },
  { key: "measures.formula", label: "Primary measure · calculation rule", kind: "text" },
] as const;

export type BusinessCaseWorkbookTarget = typeof BUSINESS_CASE_WORKBOOK_TARGETS[number];
export type BusinessCaseWorkbookFieldPath = BusinessCaseWorkbookTarget["key"];
export const businessCaseWorkbookFieldSchema = z.enum(
  BUSINESS_CASE_WORKBOOK_TARGETS.map(target => target.key) as [BusinessCaseWorkbookFieldPath, ...BusinessCaseWorkbookFieldPath[]],
);
export const businessCaseWorkbookMappingSchema = z.object({
  sourceColumn: z.string().trim().min(1).max(200),
  targetField: businessCaseWorkbookFieldSchema,
  cellAddress: z.string().trim().min(1).max(20),
  value: z.unknown(),
  appliedValue: z.unknown().optional(),
}).strict();
export type BusinessCaseWorkbookCellMapping = z.infer<typeof businessCaseWorkbookMappingSchema>;

export type WorkbookLookup = { id: string; name: string };
export type BusinessCaseWorkbookLookups = {
  divisions: WorkbookLookup[];
  portfolios: WorkbookLookup[];
  valueStreams: WorkbookLookup[];
};

export type BusinessCaseWorkbookMerge = {
  intake: BusinessCaseIntake;
  mappings: BusinessCaseWorkbookCellMapping[];
  errors: string[];
};

function asText(value: unknown) {
  return value == null ? "" : String(value).trim();
}

function normalizeValue(
  field: BusinessCaseWorkbookFieldPath,
  value: unknown,
  intake: BusinessCaseIntake,
  lookups: BusinessCaseWorkbookLookups,
): { value?: unknown; error?: string } {
  if (value == null || (typeof value === "string" && !value.trim())) return {};
  const target = BUSINESS_CASE_WORKBOOK_TARGETS.find(item => item.key === field)!;
  if (target.kind === "text") return { value: asText(value) };
  if (target.kind === "number") {
    const number = typeof value === "number" ? value : Number(String(value).replaceAll(",", "").trim());
    return Number.isFinite(number) ? { value: number } : { error: "Enter a valid number." };
  }
  if (field === "isRegulatory") {
    if (typeof value === "boolean") return { value };
    const normalized = asText(value).toLowerCase();
    if (["true", "yes", "1", "y"].includes(normalized)) return { value: true };
    if (["false", "no", "0", "n"].includes(normalized)) return { value: false };
    return { error: "Use true/false, yes/no, or 1/0." };
  }
  if (field === "opportunityType") {
    const normalized = asText(value).toLowerCase().replaceAll(" ", "-");
    const item = BUSINESS_CASE_WORKBOOK_TARGETS.find(target => target.key === field);
    const option = item?.options?.find(choice => choice.value === normalized || choice.label.toLowerCase() === asText(value).toLowerCase());
    return option ? { value: option.value } : { error: "Choose a supported Opportunity type." };
  }
  if (field === "accountingType") {
    const normalized = asText(value).toLowerCase();
    const aliases: Record<string, string> = { capex: "capex", "cap ex": "capex", opex: "opex", "op ex": "opex", mixed: "mixed", undecided: "undecided" };
    return aliases[normalized] ? { value: aliases[normalized] } : { error: "Use CapEx, OpEx, Mixed, or Undecided." };
  }
  if (field === "currency") {
    const normalized = asText(value).toUpperCase();
    return normalized === intake.currency ? { value: normalized } : { error: `Use the workspace reporting currency (${intake.currency}).` };
  }
  if (target.kind === "enum") {
    const normalized = asText(value).toLowerCase();
    const options = "options" in target ? target.options : [];
    const option = options.find(choice =>
      choice.value.toLowerCase() === normalized || choice.label.toLowerCase() === normalized);
    return option ? { value: option.value } : { error: "Choose one of the listed values." };
  }
  if (field === "divisionId" || field === "portfolioId" || field === "valueStreamId") {
    const choices = field === "divisionId" ? lookups.divisions
      : field === "portfolioId" ? lookups.portfolios : lookups.valueStreams;
    const normalized = asText(value).toLowerCase();
    const matches = choices.filter(choice =>
      choice.id.toLowerCase() === normalized || choice.name.trim().toLowerCase() === normalized);
    if (matches.length !== 1) return { error: matches.length ? "The name is ambiguous; map the exact ID." : "This value does not match a current record in the workspace." };
    return { value: matches[0].id };
  }
  return { error: "This workbook field is not supported." };
}

/** Apply only nonblank mapped cells. Unmapped/blank cells preserve Opportunity-prefilled draft values. */
export function applyBusinessCaseWorkbookMappings(
  intake: BusinessCaseIntake,
  mappings: BusinessCaseWorkbookCellMapping[],
  lookups: BusinessCaseWorkbookLookups,
): BusinessCaseWorkbookMerge {
  const next = structuredClone(intake);
  const normalized: BusinessCaseWorkbookCellMapping[] = [];
  const errors: string[] = [];
  const targets = new Set<string>();
  for (const mapping of mappings) {
    if (targets.has(mapping.targetField)) {
      errors.push(`${mapping.sourceColumn}: a target field can be mapped only once.`);
      continue;
    }
    targets.add(mapping.targetField);
    const result = normalizeValue(mapping.targetField, mapping.value, intake, lookups);
    if (result.error) {
      errors.push(`${mapping.sourceColumn} → ${BUSINESS_CASE_WORKBOOK_TARGETS.find(target => target.key === mapping.targetField)?.label}: ${result.error}`);
      continue;
    }
    if (result.value === undefined) continue;
    const value = result.value;
    normalized.push({ ...mapping, value });
    const field = mapping.targetField;
    if (field === "name" || field === "problem" || field === "intendedOutcome" || field === "sponsor" ||
        field === "businessOwner" || field === "divisionId" || field === "portfolioId" || field === "valueStreamId" ||
        field === "opportunityType" || field === "isRegulatory" || field === "accountingType" ||
        field === "investment" || field === "currency" || field === "indicativeReturnEstimate" ||
        field === "valueRealizationStatement" || field === "valueMetricIdeas" || field === "scope" ||
        field === "alternatives" || field === "dependencies" || field === "risksAndMitigations") {
      (next as unknown as Record<string, unknown>)[field] = value;
    } else if (field === "regulatoryContext") {
      next.regulatoryContext = asText(value).split(/[,;\n]/).map(item => item.trim()).filter(Boolean);
    } else if (field.startsWith("financials.")) {
      const key = field.slice("financials.".length) as keyof NonNullable<BusinessCaseIntake["financials"]>;
      next.financials ||= {
        volume: 0, unitCost: 0, expectedBenefitPct: 0, operatingCost: 0, cashConversionPct: 0,
        implementationCost: next.investment ?? 0, currency: next.currency, period: "Annual",
      };
      (next.financials as unknown as Record<string, unknown>)[key] = value;
    } else if (field.startsWith("measures.")) {
      const key = field.slice("measures.".length);
      const measure = next.measures[0];
      if (!measure) {
        errors.push(`${mapping.sourceColumn}: the Business Case has no measure to update.`);
        continue;
      }
      (measure as unknown as Record<string, unknown>)[key] = value;
    }
  }
  return { intake: next, mappings: normalized, errors };
}

export function businessCaseWorkbookIntakeValue(
  intake: BusinessCaseIntake,
  field: BusinessCaseWorkbookFieldPath,
): unknown {
  if (field === "regulatoryContext") return intake.regulatoryContext || [];
  if (field.startsWith("financials.")) {
    const key = field.slice("financials.".length) as keyof NonNullable<BusinessCaseIntake["financials"]>;
    return intake.financials?.[key] ?? "";
  }
  if (field.startsWith("measures.")) {
    const key = field.slice("measures.".length);
    return (intake.measures[0] as unknown as Record<string, unknown> | undefined)?.[key] ?? "";
  }
  return (intake as unknown as Record<string, unknown>)[field] ?? "";
}
