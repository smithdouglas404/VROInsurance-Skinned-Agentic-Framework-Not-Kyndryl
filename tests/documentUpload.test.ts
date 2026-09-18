import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { uploadCompanyDocuments } from "../server/documentUpload";
import {
  getWhiteLabelDocumentAnalysis,
  retryWhiteLabelDocumentAnalysis,
  uploadWhiteLabelDocuments,
} from "../client/src/lib/documentUpload";
import {
  DOCUMENT_MAX_SIZE_BYTES, DOCUMENT_MAX_FILES, DOCUMENT_SIZE_ERROR, DOCUMENT_COUNT_ERROR,
  validateDocumentUploads,
} from "../shared/documentUpload";

let server: Server;
let url: string;
before(async () => {
  const app = express();
  app.post("/upload", uploadCompanyDocuments, (req, res) => {
    res.json({ files: (req.files as Express.Multer.File[]).map(file => ({ size: file.size, name: file.originalname })) });
  });
  server = await new Promise<Server>(resolve => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/upload`;
});
after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

async function sendFile(size: number, name = "annual.pdf", type = "application/pdf") {
  const body = new FormData();
  body.append("documents", new Blob([new Uint8Array(size)], { type }), name);
  return fetch(url, { method: "POST", body });
}

test("multipart accepts a 16 MB annual report and the exact 50 MB boundary", async () => {
  for (const size of [16 * 1024 * 1024, DOCUMENT_MAX_SIZE_BYTES]) {
    const response = await sendFile(size);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { files: [{ size, name: "annual.pdf" }] });
  }
});

test("multipart rejects one byte above 50 MB with an actionable JSON 413", async () => {
  const response = await sendFile(DOCUMENT_MAX_SIZE_BYTES + 1);
  assert.equal(response.status, 413);
  assert.match(response.headers.get("content-type") || "", /application\/json/);
  assert.deepEqual(await response.json(), { error: DOCUMENT_SIZE_ERROR });
});

test("multipart preserves PPTX support and rejects unsupported file types", async () => {
  assert.equal((await sendFile(20, "strategy.pptx", "application/octet-stream")).status, 200);
  const response = await sendFile(20, "notes.txt", "text/plain");
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Only PDF and PPTX files are allowed" });
});

test("multipart allows ten documents but rejects eleven with a clear error", async () => {
  for (const count of [DOCUMENT_MAX_FILES, DOCUMENT_MAX_FILES + 1]) {
    const body = new FormData();
    for (let i = 0; i < count; i++) {
      body.append("documents", new Blob(["report"], { type: "application/pdf" }), `report-${i}.pdf`);
    }
    const response = await fetch(url, { method: "POST", body });
    assert.equal(response.status, count === DOCUMENT_MAX_FILES ? 200 : 400);
    const result = await response.json();
    if (count === DOCUMENT_MAX_FILES) assert.equal(result.files.length, count);
    else assert.equal(result.error, DOCUMENT_COUNT_ERROR);
  }
});

test("browser validation uses the same size and count boundaries", () => {
  assert.equal(validateDocumentUploads([{ name: "annual.pdf", size: DOCUMENT_MAX_SIZE_BYTES }]), null);
  assert.equal(validateDocumentUploads([{ name: "annual.pdf", size: DOCUMENT_MAX_SIZE_BYTES + 1 }]),
    `annual.pdf is too large. ${DOCUMENT_SIZE_ERROR}`);
  assert.equal(validateDocumentUploads(Array.from({ length: 11 }, () => ({ name: "annual.pdf", size: 1 }))), DOCUMENT_COUNT_ERROR);
});

test("browser rejects oversized documents before starting a network request", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected network request"); });
  const file = { name: "annual.pdf", size: DOCUMENT_MAX_SIZE_BYTES + 1 } as File;
  await assert.rejects(uploadWhiteLabelDocuments([file]), /annual.pdf is too large.*50 MB/);
  assert.equal(mock.mock.callCount(), 0);
});

test("browser surfaces server JSON errors and handles non-JSON proxy 413s", async (t) => {
  for (const response of [
    new Response(JSON.stringify({ error: DOCUMENT_SIZE_ERROR }), { status: 413 }),
    new Response("<html>Too large</html>", { status: 413 }),
  ]) {
    t.mock.method(globalThis, "fetch", async () => response);
    await assert.rejects(uploadWhiteLabelDocuments([]), { message: DOCUMENT_SIZE_ERROR });
  }
});

test("browser upload accepts the persisted async job contract", async (t) => {
  const job = {
    id: "job-1", configId: "config-1", status: "queued", phase: "Queued",
    progressPercent: 0, errorMessage: null, retryable: false,
  };
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ job }, { status: 202 }));
  const response = await uploadWhiteLabelDocuments([], "config-1");
  assert.deepEqual(response, { job });
  assert.equal((mock.mock.calls[0].arguments[1]?.body as FormData).get("configId"), "config-1");
});

test("status reconnect and retry use saved documents without another multipart upload", async (t) => {
  const failed = {
    id: "job-1", configId: "config-1", status: "failed", phase: "Failed",
    progressPercent: 40, errorMessage: "Provider unavailable", retryable: true,
  };
  const queued = { ...failed, id: "job-2", status: "queued", phase: "Queued", errorMessage: null };
  const mock = t.mock.method(globalThis, "fetch", async (input, init) => {
    const path = String(input);
    assert.equal(path, "/api/white-label/document-analysis/config-1" + (init?.method === "POST" ? "/retry" : ""));
    return Response.json({ job: init?.method === "POST" ? queued : failed });
  });
  assert.deepEqual((await getWhiteLabelDocumentAnalysis("config-1")).job, failed);
  assert.deepEqual((await retryWhiteLabelDocumentAnalysis("config-1")).job, queued);
  assert.equal(mock.mock.callCount(), 2);
});