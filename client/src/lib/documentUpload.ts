import { DOCUMENT_SIZE_ERROR, validateDocumentUploads } from "@shared/documentUpload";
import type { PublicDocumentAnalysisJob } from "@shared/documentAnalysis";
import { tenantFetch } from "./queryClient";
export type { PublicDocumentAnalysisJob } from "@shared/documentAnalysis";

export interface DocumentAnalysisResponse {
  job: PublicDocumentAnalysisJob;
}

export interface DocumentAnalysisStatusResponse {
  job: PublicDocumentAnalysisJob | null;
}

export class DocumentAnalysisAccessError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "DocumentAnalysisAccessError";
  }
}

export function isDocumentAnalysisAccessError(error: unknown): error is DocumentAnalysisAccessError {
  return error instanceof DocumentAnalysisAccessError && (error.status === 401 || error.status === 403);
}

async function readError(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}));
  return data.error || data.message || fallback;
}

export async function uploadWhiteLabelDocuments(
  files: File[],
  configId?: string | null,
): Promise<DocumentAnalysisResponse> {
  const error = validateDocumentUploads(files);
  if (error) throw new Error(error);
  const formData = new FormData();
  files.forEach(file => formData.append("documents", file));
  if (configId) formData.append("configId", configId);
  const res = await tenantFetch("/api/white-label/upload-documents", { method: "POST", body: formData });
  if (!res.ok) {
    throw new Error(await readError(res, res.status === 413
      ? DOCUMENT_SIZE_ERROR
      : "Document upload failed. Please check that the files are readable PDFs or PPTX presentations and try again."));
  }
  return res.json();
}

export async function getWhiteLabelDocumentAnalysis(configId: string): Promise<DocumentAnalysisStatusResponse> {
  const res = await tenantFetch(`/api/white-label/document-analysis/${encodeURIComponent(configId)}`);
  if (!res.ok) throw new DocumentAnalysisAccessError(res.status, await readError(res, "Could not check document analysis status."));
  return res.json();
}

export async function retryWhiteLabelDocumentAnalysis(configId: string): Promise<DocumentAnalysisResponse> {
  const res = await tenantFetch(`/api/white-label/document-analysis/${encodeURIComponent(configId)}/retry`, {
    method: "POST",
  });
  if (!res.ok) throw new Error(await readError(res, "Could not retry document analysis."));
  return res.json();
}