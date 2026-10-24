import { z } from "zod";

const citedStatementModelSchema = z.object({
  statement: z.string(),
  sourceReferences: z.array(z.string()),
}).strict();

export const productDefinitionModelSchema = z.object({
  summary: z.string(),
  inScope: z.array(citedStatementModelSchema),
  outOfScope: z.array(citedStatementModelSchema),
  requirements: z.array(citedStatementModelSchema),
  assumptionsRisksDependencies: z.array(citedStatementModelSchema),
  acceptanceCriteria: z.array(citedStatementModelSchema),
  openQuestions: z.array(z.string()),
}).strict();

const citedStatementOutputSchema = z.object({
  statement: z.string().trim().min(8).max(1200),
  sourceReferences: z.array(z.string().trim().min(1).max(300)).max(8),
}).strict();

export const productDefinitionOutputSchema = z.object({
  summary: z.string().trim().max(2000),
  inScope: z.array(citedStatementOutputSchema).max(12),
  outOfScope: z.array(citedStatementOutputSchema).max(12),
  requirements: z.array(citedStatementOutputSchema).max(20),
  assumptionsRisksDependencies: z.array(citedStatementOutputSchema).max(16),
  acceptanceCriteria: z.array(citedStatementOutputSchema).max(20),
  openQuestions: z.array(z.string().trim().min(8).max(500)).max(12),
}).strict();
export type ProductDefinitionOutput = z.infer<typeof productDefinitionOutputSchema>;

// The managed Anthropic structured-output endpoint rejects JSON Schema
// maxItems. Keep transport constraints simple, then validate the saved result.
export const discoveryModelSchema = z.object({
  questions: z.array(z.object({ question: z.string(), required: z.boolean() }).strict()),
  summary: z.string(),
  findings: z.array(z.string()),
  recommendations: z.array(z.string()),
  proposedChanges: z.array(z.object({
    field: z.enum(["problem", "intendedOutcome", "scope", "alternatives", "dependencies", "risksAndMitigations", "indicativeReturnEstimate", "valueRealizationStatement", "valueMetricIdeas"]),
    value: z.string(),
    rationale: z.string(),
    sourceReferences: z.array(z.string()),
  }).strict()),
  productDefinition: productDefinitionModelSchema,
}).strict();

export const discoveryOutputSchema = z.object({
  questions: z.array(z.object({
    question: z.string().trim().min(8).max(500),
    required: z.boolean(),
  }).strict()).max(8),
  summary: z.string().trim().min(8).max(2000),
  findings: z.array(z.string().trim().min(8).max(1000)).max(8),
  recommendations: z.array(z.string().trim().min(8).max(1000)).max(8),
  proposedChanges: z.array(z.object({
    field: z.enum(["problem", "intendedOutcome", "scope", "alternatives", "dependencies", "risksAndMitigations", "indicativeReturnEstimate", "valueRealizationStatement", "valueMetricIdeas"]),
    value: z.string().trim().min(1).max(3000),
    rationale: z.string().trim().min(8).max(1000),
    sourceReferences: z.array(z.string().trim().min(1).max(300)).max(8),
  }).strict()).max(10),
  productDefinition: productDefinitionOutputSchema,
}).strict();
