export type EvidenceKind = "recorded" | "modeled" | "derived" | "unavailable";
export interface FieldLineage {
  path: string;
  value: string;
  kind: EvidenceKind;
  basis: string;
  formula?: string;
  records: { table: string; id: string; href?: string }[];
}
export interface DataLineage {
  scope: string;
  description: string;
  fields: FieldLineage[];
}
export interface TenantDataAudit {
  configId: string;
  company: string;
  assessedAt: string;
  rowsChecked: number;
  fieldsChecked: number;
  numericFieldsChecked: number;
  tables: {
    name: string; rows: number; fields: number; numericFields: number;
    unavailableFields: number; provenance: string;
  }[];
  findings: {
    severity: "high" | "medium" | "info"; table: string; id?: string;
    field: string; issue: string; href?: string;
  }[];
  limitations: string[];
}