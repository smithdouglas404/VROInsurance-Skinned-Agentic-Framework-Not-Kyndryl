import { formatAsanaProjectOpportunityBlock, replaceAsanaProjectOpportunityBlock, parseAsanaProjectOpportunity,
  type AsanaProjectOpportunityFields } from "./asanaProjectOpportunity";
import type { BusinessCaseIntake, BusinessCaseLifecycle } from "./businessCaseLifecycle";

export const asanaSharedKeys = ["name", "description", "segmentName", "opportunityType", "isRegulatory",
  "investment", "indicativeReturnEstimate", "valueRealizationStatement", "valueMetricIdeas", "documents"] as const;
export type AsanaSharedFields = Pick<AsanaProjectOpportunityFields, typeof asanaSharedKeys[number]>;
export const canonicalAsanaValue = (value: unknown): string => JSON.stringify(value, (_key, item) =>
  item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : item);
export function asanaSharedFields(fields: AsanaProjectOpportunityFields): AsanaSharedFields {
  return { ...Object.fromEntries(asanaSharedKeys.map(key => [key, fields[key]])) as AsanaSharedFields,
    // The approved scope is document links, not VRO-only document annotations.
    documents: [...new Set(fields.documents.map(doc => doc.url))].sort().map(url => ({ title: "", url, note: "" })) };
}
export function vroAsanaFields(record: BusinessCaseLifecycle, segmentName: string): AsanaProjectOpportunityFields {
  const i = record.intake;
  return { name: i.name, description: i.problem, segmentName, opportunityType: i.opportunityType ?? null,
    isRegulatory: i.isRegulatory, investment: i.investment, indicativeReturnEstimate: i.indicativeReturnEstimate,
    valueRealizationStatement: i.valueRealizationStatement, valueMetricIdeas: i.valueMetricIdeas, documents: i.documents,
    recordId: record.caseId, stage: record.stage, revision: record.revision, investmentText: "" };
}
export function asanaSyncPlan(base: AsanaSharedFields, local: AsanaSharedFields, remote: AsanaSharedFields) {
  const different = (a: unknown, b: unknown) => canonicalAsanaValue(a) !== canonicalAsanaValue(b);
  const localChanges = asanaSharedKeys.filter(key => different(base[key], local[key]));
  const remoteChanges = asanaSharedKeys.filter(key => different(base[key], remote[key]));
  const conflicts = remoteChanges.filter(key => localChanges.includes(key) && different(local[key], remote[key]));
  const equal = asanaSharedKeys.every(key => !different(local[key], remote[key]));
  return { action: equal ? "settled" as const : remoteChanges.length ? "review" as const :
    localChanges.length ? "send" as const : "settled" as const, localChanges, remoteChanges, conflicts };
}
export function asanaSyncNotes(fields: AsanaProjectOpportunityFields, sourceNotes: string, revision: number) {
  const notes = replaceAsanaProjectOpportunityBlock(sourceNotes, formatAsanaProjectOpportunityBlock(fields,
    { recordId: fields.recordId, stage: fields.stage, revision }));
  const parsed = parseAsanaProjectOpportunity({ name: fields.name, notes });
  if (!parsed || canonicalAsanaValue(asanaSharedFields(parsed)) !== canonicalAsanaValue(asanaSharedFields(fields)))
    throw new Error("Planning text cannot be represented safely in the Asana field block. Review reserved field headings or document links; VRO data has not been changed.");
  return notes;
}
export function applyAsanaPlanningFields(intake: BusinessCaseIntake, fields: AsanaSharedFields, divisionId: string): BusinessCaseIntake {
  return { ...intake, name: fields.name, problem: fields.description, divisionId,
    opportunityType: fields.opportunityType, isRegulatory: fields.isRegulatory === true,
    investment: fields.investment, indicativeReturnEstimate: fields.indicativeReturnEstimate,
    valueRealizationStatement: fields.valueRealizationStatement, valueMetricIdeas: fields.valueMetricIdeas,
    documents: fields.documents.map(doc => ({ ...doc,
      title: intake.documents.find(item => item.url === doc.url)?.title || doc.title || "Supporting document",
      note: intake.documents.find(item => item.url === doc.url)?.note || doc.note })) };
}
export type AsanaSyncReview = {
  id: string; caseId: string; taskGid: string; caseVersion: number; sourceFingerprint: string;
  status: "pending" | "applied" | "rejected" | "superseded";
  view: "opportunities" | "business-cases"; editable: boolean;
  local: AsanaSharedFields; proposed: AsanaSharedFields; conflicts: string[]; at: string;
  decision?: { actor: string; at: string; note: string; intake?: BusinessCaseIntake };
};
