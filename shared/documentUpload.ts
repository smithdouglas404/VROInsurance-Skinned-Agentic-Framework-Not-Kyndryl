export const DOCUMENT_MAX_SIZE_MB = 50;
export const DOCUMENT_MAX_SIZE_BYTES = DOCUMENT_MAX_SIZE_MB * 1024 * 1024;
export const DOCUMENT_MAX_FILES = 10;
export const DOCUMENT_SIZE_ERROR = `Each document must be ${DOCUMENT_MAX_SIZE_MB} MB or smaller. Please compress or split larger reports and try again.`;
export const DOCUMENT_COUNT_ERROR = `Upload no more than ${DOCUMENT_MAX_FILES} documents at a time.`;

export function validateDocumentUploads(files: readonly { name: string; size: number }[]): string | null {
  if (files.length > DOCUMENT_MAX_FILES) return DOCUMENT_COUNT_ERROR;
  const oversized = files.find(file => file.size > DOCUMENT_MAX_SIZE_BYTES);
  return oversized ? `${oversized.name} is too large. ${DOCUMENT_SIZE_ERROR}` : null;
}