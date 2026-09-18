import type { RequestHandler } from "express";
import multer from "multer";
import {
  DOCUMENT_MAX_SIZE_BYTES, DOCUMENT_MAX_FILES, DOCUMENT_SIZE_ERROR, DOCUMENT_COUNT_ERROR,
} from "../shared/documentUpload";

const receiveDocuments = multer({
  storage: multer.memoryStorage(),
  // Busboy signals its limit at equality; allow a file exactly at the advertised cap.
  limits: { fileSize: DOCUMENT_MAX_SIZE_BYTES + 1, files: DOCUMENT_MAX_FILES },
  fileFilter: (_req, file, cb) => {
    const isPdf = file.mimetype === "application/pdf";
    const isPptx = file.mimetype === "application/vnd.openxmlformats-officedocument.presentationml.presentation"
      || /\.pptx$/i.test(file.originalname || "");
    if (isPdf || isPptx) cb(null, true);
    else cb(new Error("Only PDF and PPTX files are allowed"));
  },
}).array("documents", DOCUMENT_MAX_FILES);

/** Keep multipart errors on the same JSON contract as document processing errors. */
export const uploadCompanyDocuments: RequestHandler = (req, res, next) => {
  receiveDocuments(req, res, (error: unknown) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({ error: DOCUMENT_SIZE_ERROR });
        return;
      }
      if (error.code === "LIMIT_FILE_COUNT" || (error.code === "LIMIT_UNEXPECTED_FILE" && error.field === "documents")) {
        res.status(400).json({ error: DOCUMENT_COUNT_ERROR });
        return;
      }
    }
    res.status(400).json({ error: error instanceof Error ? error.message : "Document upload failed. Please try again." });
  });
};