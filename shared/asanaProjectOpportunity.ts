import { projectOpportunityTypeSchema } from "./businessCaseLifecycle";

export const ASANA_OPPORTUNITY_BLOCK_START = "--- ALLIANZ VRO PROJECT OPPORTUNITY v1 ---";
export const ASANA_OPPORTUNITY_BLOCK_END = "--- END ALLIANZ VRO PROJECT OPPORTUNITY ---";
export const ASANA_OPPORTUNITY_TEMPLATE_TITLE = "Project Opportunity Template — duplicate to submit";
export const ALLIANZ_ASANA_INTAKE_PROJECT_GID = "1219869751966766";
export const ASANA_OPPORTUNITY_TEMPLATE_GID = "1219846325671802";

export type AsanaProjectOpportunityFields = {
  name: string;
  description: string;
  segmentName: string;
  opportunityType: "innovation" | "revenue-generating" | "cost-reduction" | "efficiency" | null;
  isRegulatory: boolean | null;
  investment: number | null;
  indicativeReturnEstimate: string;
  valueRealizationStatement: string;
  valueMetricIdeas: string;
  documents: Array<{ title: string; url: string; note: string }>;
  recordId: string;
  stage: string;
  revision: number | null;
  investmentText: string;
};

const fieldNames = [
  "Business segment",
  "Opportunity type",
  "Regulatory",
  "Description",
  "Requested investment",
  "Indicative return / ROI",
  "Value realization statement",
  "Value metrics / KPI ideas",
  "Source documents",
  "VRO record ID",
  "VRO stage",
  "VRO revision",
] as const;

function parseOpportunityType(raw: string): AsanaProjectOpportunityFields["opportunityType"] {
  const value = raw.trim().toLowerCase().replaceAll("_", "-").replace(/\s+/g, "-");
  if (projectOpportunityTypeSchema.safeParse(value).success) {
    return value as AsanaProjectOpportunityFields["opportunityType"];
  }
  return null;
}

function parseAmount(raw: string): number | null {
  // The intake reporting currency is EUR. Never relabel dollars/pounds as euros.
  if (/[$£]|USD|GBP/i.test(raw)) return null;
  // Locale-dependent grouping/decimal commas cannot be inferred safely.
  if (raw.includes(",")) return null;
  const normalized = raw.trim().replace(/[€\s]/g, "").replace(/EUR/gi, "");
  const match = normalized.match(/^(-?\d+(?:\.\d+)?)([kmb])?$/i);
  if (!match) return null;
  if (!match[2] && (match[1].split(".")[1]?.length || 0) > 2) return null;
  const scale = ({ k: 1_000, m: 1_000_000, b: 1_000_000_000 } as Record<string, number>)[(match[2] || "").toLowerCase()] || 1;
  const amount = Number(match[1]) * scale;
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function fieldLines(notes: string): Record<string, string> {
  const start = notes.indexOf(ASANA_OPPORTUNITY_BLOCK_START);
  const end = notes.indexOf(ASANA_OPPORTUNITY_BLOCK_END, start + ASANA_OPPORTUNITY_BLOCK_START.length);
  if (start < 0 || end < 0) return {};

  const body = notes.slice(start + ASANA_OPPORTUNITY_BLOCK_START.length, end).trim();
  const values: Record<string, string[]> = {};
  let currentField = "";
  const known = new Set<string>(fieldNames);
  for (const line of body.split(/\r?\n/)) {
    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (match && known.has(match[1].trim())) {
      currentField = match[1].trim();
      values[currentField] = match[2].trim() ? [match[2].trim()] : [];
    } else if (currentField) {
      values[currentField].push(line);
    }
  }
  return Object.fromEntries(Object.entries(values).map(([key, lines]) => [key, lines.join("\n").trim()]));
}

function parsedDocuments(raw: string) {
  return raw.split(/\r?\n/).map(line => line.trim().replace(/^[-*]\s*/, "")).filter(Boolean).flatMap((line, index) => {
    const urlMatch = line.match(/https?:\/\/\S+/i);
    if (!urlMatch) return [];
    const url = urlMatch[0].replace(/[),.;]+$/, "");
    return [{ title: `Asana source ${index + 1}`, url, note: "Linked from the Project Opportunity in Asana." }];
  });
}

export function parseAsanaProjectOpportunity(task: { name: string; notes?: string | null }): AsanaProjectOpportunityFields | null {
  const notes = typeof task.notes === "string" ? task.notes : "";
  const fields = fieldLines(notes);
  if (!Object.keys(fields).length) return null;

  const regulatory = fields.Regulatory?.trim().toLowerCase();
  const isRegulatory = ["yes", "true", "y"].includes(regulatory || "")
    ? true
    : ["no", "false", "n"].includes(regulatory || "")
      ? false
      : null;
  const investmentText = fields["Requested investment"] || "";
  const revision = Number(fields["VRO revision"]);

  return {
    name: task.name.trim(),
    description: fields.Description || "",
    segmentName: fields["Business segment"] || "",
    opportunityType: parseOpportunityType(fields["Opportunity type"] || ""),
    isRegulatory,
    investment: parseAmount(investmentText),
    investmentText,
    indicativeReturnEstimate: fields["Indicative return / ROI"] || "",
    valueRealizationStatement: fields["Value realization statement"] || "",
    valueMetricIdeas: fields["Value metrics / KPI ideas"] || "",
    documents: parsedDocuments(fields["Source documents"] || ""),
    recordId: fields["VRO record ID"] || "",
    stage: fields["VRO stage"] || "",
    revision: Number.isInteger(revision) && revision > 0 ? revision : null,
  };
}

export function formatAsanaProjectOpportunityBlock(
  fields: AsanaProjectOpportunityFields,
  metadata: { recordId: string; stage: string; revision: number },
) {
  const investment = fields.investment == null ? "" : `${fields.investment} EUR`;
  const documentLines = fields.documents.map(document => `- ${document.title}: ${document.url}`).join("\n");
  return [
    ASANA_OPPORTUNITY_BLOCK_START,
    `Business segment: ${fields.segmentName}`,
    `Opportunity type: ${fields.opportunityType || ""}`,
    `Regulatory: ${fields.isRegulatory == null ? "" : fields.isRegulatory ? "yes" : "no"}`,
    "Description:",
    fields.description,
    `Requested investment: ${investment}`,
    `Indicative return / ROI: ${fields.indicativeReturnEstimate}`,
    "Value realization statement:",
    fields.valueRealizationStatement,
    "Value metrics / KPI ideas:",
    fields.valueMetricIdeas,
    "Source documents:",
    documentLines,
    `VRO record ID: ${metadata.recordId}`,
    `VRO stage: ${metadata.stage}`,
    `VRO revision: ${metadata.revision}`,
    ASANA_OPPORTUNITY_BLOCK_END,
  ].join("\n");
}

export function replaceAsanaProjectOpportunityBlock(notes: string, block: string) {
  const start = notes.indexOf(ASANA_OPPORTUNITY_BLOCK_START);
  const end = notes.indexOf(ASANA_OPPORTUNITY_BLOCK_END, start + ASANA_OPPORTUNITY_BLOCK_START.length);
  if (start >= 0 && end >= 0) {
    const after = end + ASANA_OPPORTUNITY_BLOCK_END.length;
    return `${notes.slice(0, start).trimEnd()}${notes.slice(0, start).trimEnd() ? "\n\n" : ""}${block}${notes.slice(after).trim() ? `\n\n${notes.slice(after).trim()}` : ""}`;
  }
  return `${notes.trim() ? `${notes.trim()}\n\n` : ""}${block}`;
}

export function asanaOpportunityMissingFields(fields: AsanaProjectOpportunityFields) {
  const missing: string[] = [];
  if (fields.name.trim().length < 3) missing.push("title");
  if (fields.description.trim().length < 10) missing.push("description");
  if (!fields.segmentName.trim()) missing.push("business segment");
  if (!fields.opportunityType) missing.push("opportunity type");
  if (fields.isRegulatory == null) missing.push("regulatory answer");
  if (fields.investmentText.trim() && fields.investment == null) missing.push("valid requested investment in EUR (or leave blank)");
  return missing;
}

export function asanaOpportunityTemplateNotes(segmentNames: string[]) {
  const empty: AsanaProjectOpportunityFields = {
    name: "", description: "", segmentName: "", opportunityType: null, isRegulatory: null,
    investment: null, investmentText: "", indicativeReturnEstimate: "", valueRealizationStatement: "",
    valueMetricIdeas: "", documents: [], recordId: "", stage: "", revision: null,
  };
  return [
    "Duplicate this template and give the new task an opportunity title. Do not submit the template itself.",
    "Required: title, description (at least 10 characters), business segment, opportunity type and regulatory yes/no.",
    `Business segment: use an exact current segment name: ${segmentNames.join("; ")}.`,
    "Opportunity type: innovation, revenue-generating, cost-reduction, or efficiency.",
    "Requested investment is optional; use EUR (for example 250000 EUR or 250k), not another currency. Use a decimal point, no grouping commas, and at most two decimal places without a k/m/b suffix.",
    "Optional: indicative return, value statement, KPI ideas and supporting document links.",
    "Attach supporting files to this Asana task. Their source links and contributor discussion remain traceable.",
    "Complete the fields inside the block below. Leave optional unknown values blank.",
    "VRO record ID, stage and revision are managed by VRO; changing them cannot approve or move a record.",
    "",
    formatAsanaProjectOpportunityBlock(empty, { recordId: "", stage: "opportunity", revision: 0 }),
  ].join("\n\n");
}

export function asanaOpportunitySnapshot(fields: AsanaProjectOpportunityFields) {
  return JSON.stringify({
    name: fields.name.trim(),
    description: fields.description.trim(),
    segmentName: fields.segmentName.trim(),
    opportunityType: fields.opportunityType,
    isRegulatory: fields.isRegulatory,
    investment: fields.investment,
    investmentText: fields.investmentText.trim(),
    indicativeReturnEstimate: fields.indicativeReturnEstimate.trim(),
    valueRealizationStatement: fields.valueRealizationStatement.trim(),
    valueMetricIdeas: fields.valueMetricIdeas.trim(),
    documents: fields.documents.map(document => ({ title: document.title.trim(), url: document.url.trim() })),
  });
}

export type AsanaOpportunityPreview = {
  taskGid: string; name: string; url: string | null; modifiedAt: string; fingerprint: string;
  fields: AsanaProjectOpportunityFields | null; issues: string[]; isTemplate: boolean; caseId?: string | null;
  attachments?: Array<{ gid: string; name: string; view_url?: string }>;
  discussion?: Array<{ gid: string; text?: string; created_by?: { gid: string; name?: string } }>;
  createdBy?: { gid: string; name?: string } | null;
};
