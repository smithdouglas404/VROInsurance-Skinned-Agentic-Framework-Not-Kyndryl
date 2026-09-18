import { DOCUMENT_SIZE_ERROR, validateDocumentUploads } from "@shared/documentUpload";

export async function uploadWhiteLabelDocuments(files: File[], configId?: string | null) {
  const error = validateDocumentUploads(files);
  if (error) throw new Error(error);
  const formData = new FormData();
  files.forEach(file => formData.append("documents", file));
  if (configId) formData.append("configId", configId);
  const res = await fetch("/api/white-label/upload-documents", { method: "POST", body: formData });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || data.message || (res.status === 413
      ? DOCUMENT_SIZE_ERROR
      : "Document upload failed. Please check that the files are readable PDFs or PPTX presentations and try again."));
  }
  return res.json();
}