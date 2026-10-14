import { z } from "zod";

export const RESPONSE_LIMIT_BYTES = 256 * 1024;
export const RESPONSE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export type RetainedAnalysisResponse = {
  version: 1;
  text: string;
  complete: boolean;
  overflow: boolean;
  finishReason: string;
  retainedAt: string;
};

export interface AnalysisResponseRecovery {
  retained?: RetainedAnalysisResponse;
  allowPaidRetry: boolean;
  save: (response: RetainedAnalysisResponse) => Promise<void>;
}

const questionSchema = z.object({
  id: z.string(), question: z.string(), context: z.string(), category: z.string(),
});
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
});
const effortSchema = z.union([z.string(), z.number().finite()]);
const projectSchema = z.object({
  id: z.string().min(1), name: z.string().min(1), divisionId: z.string().min(1),
  description: z.string(), status: z.string(), priority: z.string(),
  budgetTotal: z.string(), budgetUnit: z.string(),
  startDate: dateSchema, endDate: dateSchema, dependsOn: z.array(z.string()),
  type: z.string().optional(), source: z.string(),
  features: z.array(z.object({
    name: z.string(), description: z.string(), storyPoints: effortSchema,
    wsjfScore: z.string().optional(), targetPi: z.string().optional(),
    stories: z.array(z.object({
      name: z.string(), description: z.string(), storyPoints: effortSchema,
      sprint: z.string().optional(), acceptanceCriteria: z.array(z.string()).optional(),
      tasks: z.array(z.object({
        name: z.string(), description: z.string(), effortHours: effortSchema,
        assignee: z.string().optional(), skills: z.string().optional(), priority: z.string().optional(),
      })).optional(),
    })),
  })),
}).refine(project => project.endDate >= project.startDate);

export const documentAnalysisResponseSchema = z.object({
  updatedResearch: z.object({
    companyName: z.string(), industry: z.string(), headquarters: z.string(),
    ceo: z.string(), cfo: z.string(), revenue: z.string(),
    currency: z.string(), locale: z.string(), fiscalYear: z.string(),
    employees: z.number().finite(),
    brandColors: z.object({ primary: z.string(), secondary: z.string(), accent: z.string() }),
    dataSources: z.array(z.string()), confidence: z.number().finite(),
    questions: z.array(questionSchema),
    strategicPlan: z.object({
      name: z.string(), period: z.string(),
      pillars: z.array(z.object({ name: z.string(), description: z.string(), targets: z.array(z.string()) })),
      financialTargets: z.record(z.string(), z.string()),
    }),
    sustainabilityData: z.record(z.string(), z.unknown()),
    divisions: z.array(z.object({
      id: z.string().min(1), name: z.string().min(1), head: z.string(), revenue: z.string(),
      description: z.string(), color: z.string(), parentId: z.string().nullable().optional(),
      level: z.string().optional(),
      revenueLastYear: z.string().optional(), yoyChange: z.string().optional(),
      kpis: z.array(z.object({
        name: z.string(), value2024: z.string(), unit: z.string(),
        value2023: z.string().optional(), target2025: z.string().optional(),
        trend: z.enum(["up", "down", "stable"]), status: z.enum(["on-track", "at-risk", "delayed"]),
        source: z.string(),
      })),
      okrs: z.array(z.object({
        objective: z.string(), keyResults: z.array(z.string()), owner: z.string(), sourceQuote: z.string(),
        dueDate: z.string().optional(),
      })),
      risks: z.array(z.object({
        type: z.string(), level: z.enum(["high", "medium", "low"]), description: z.string(), mitigation: z.string(),
      })),
    })),
    projects: z.array(projectSchema),
    // Only compact, validated research enters completion. Unrequested
    // pre-populated hierarchy/financial arrays cannot bypass their builders.
  }).refine(research => research.projects.every(project =>
    research.divisions.some(division => division.id === project.divisionId))),
  newQuestions: z.array(questionSchema).optional(),
});

/** Never close braces, salvage prefixes, or synthesize missing fields. */
export function parseRetainedAnalysis(response: RetainedAnalysisResponse) {
  const age = Date.now() - Date.parse(response.retainedAt);
  if (response.version !== 1 || !response.complete || response.overflow ||
      !["stop", "tool-calls"].includes(response.finishReason) ||
      !Number.isFinite(age) || age < 0 || age >= RESPONSE_RETENTION_MS ||
      Buffer.byteLength(response.text, "utf8") > RESPONSE_LIMIT_BYTES) {
    throw new Error("Saved analysis response is incomplete or expired. Explicit retry may require another paid call.");
  }
  let text = response.text.trim();
  const fenced = /^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(text);
  if (fenced) text = fenced[1].trim();
  try {
    return documentAnalysisResponseSchema.parse(JSON.parse(text));
  } catch {
    // SDK and Zod errors can contain the original response. Never expose them.
    throw new Error("Saved analysis response is not valid complete research. Explicit retry may require another paid call.");
  }
}

/** Consume raw text events, not SDK partial objects (which repair partial JSON). */
export async function retainAnalysisStream(
  stream: AsyncIterable<{ type: string; text?: string; textDelta?: string; finishReason?: string }>,
  save?: AnalysisResponseRecovery["save"],
): Promise<RetainedAnalysisResponse> {
  const response: RetainedAnalysisResponse = {
    version: 1, text: "", complete: false, overflow: false,
    finishReason: "unknown", retainedAt: new Date().toISOString(),
  };
  let failed = false;
  try {
    for await (const part of stream) {
      const delta = part.text ?? part.textDelta;
      if (part.type === "text-delta" && delta && !response.overflow) {
        const next = response.text + delta;
        if (Buffer.byteLength(next, "utf8") > RESPONSE_LIMIT_BYTES) {
          response.overflow = true;
          // Do not split a UTF-8 character or retain an unbounded suffix.
        } else response.text = next;
      }
      if (part.type === "finish") {
        response.finishReason = part.finishReason || "unknown";
        response.complete = ["stop", "tool-calls"].includes(response.finishReason);
      }
      if (part.type === "error") failed = true;
    }
  } catch {
    failed = true;
  }
  if (failed) response.complete = false;
  if (save) {
    try { await save(response); }
    catch { throw new Error("Could not retain the paid analysis response. No automatic retry was started; explicit retry may repeat the call."); }
  }
  return response;
}