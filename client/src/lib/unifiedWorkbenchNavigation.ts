export type UnifiedWorkbenchRecordKind = "opportunity" | "case" | "project";

const recordTabs: Record<UnifiedWorkbenchRecordKind, string> = {
  opportunity: "opportunities",
  case: "business-cases",
  project: "projects",
};

const recordParams: Record<UnifiedWorkbenchRecordKind, string> = {
  opportunity: "opportunity",
  case: "case",
  project: "project",
};

/** Build an in-workbench deep link; never send V2 record clicks to legacy detail pages. */
export function unifiedWorkbenchRecordPath(kind: UnifiedWorkbenchRecordKind, recordId: string): string {
  const id = recordId.trim();
  if (!id) throw new Error("A record ID is required.");
  return `/value-office?tab=${recordTabs[kind]}&${recordParams[kind]}=${encodeURIComponent(id)}`;
}
