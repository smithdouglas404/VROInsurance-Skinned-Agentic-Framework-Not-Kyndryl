export type VroMappingPreviewRow = {
  rowNumber: number;
  sourceKey: string;
  title: string;
  action: string;
  before?: Record<string, unknown>;
  mapped?: Record<string, unknown>;
  errors: string[];
  warnings?: string[];
  evidence?: Record<string, unknown>;
};

export type VroMappingPreviewSummary = {
  sourceSystem: "monday" | "excel" | string;
  boardName?: string;
  totalRows: number;
  mappedRows: number;
  rejectedRows: number;
  preview: VroMappingPreviewRow[];
  limited?: boolean;
  sourceLimit?: number;
  ontologyVersion?: string;
};
