export type DocumentAnalysisStatus = "queued" | "running" | "completed" | "failed";

export interface ParsedAnalysisDocument {
  filename: string;
  text: string;
  fileSize: number;
  pageCount?: number;
  slides?: unknown[];
}

export interface DocumentAnalysisResult {
  updatedResearch: any;
  newQuestions: any;
  groundedFacts?: any;
  groundingError?: string;
  qbrRefresh?: any;
  reapplyResult?: any;
  uploadedFiles: string[];
  totalFileCount: number;
}

export interface PublicDocumentAnalysisJob {
  id: string;
  configId: string;
  status: DocumentAnalysisStatus;
  phase: string;
  progressPercent: number;
  errorMessage: string | null;
  retryable: boolean;
  result?: DocumentAnalysisResult;
}