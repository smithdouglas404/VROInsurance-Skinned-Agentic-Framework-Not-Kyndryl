import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { v0AppClient } from "../server/v0AppClient";

// Explicitly invoked only. Uses invented data; never submits tenant records.
const requestId = randomUUID();
const receipt = process.argv.includes("--resume")
  ? JSON.parse(await readFile("/tmp/vro-v0-generation-verification.json", "utf8")) as { chatId: string; messageId: string }
  : await v0AppClient.create(
  "Create a small runnable one-page Allianz-blue service-efficiency calculator. Use invented local data only: 100 service requests, 10 minutes each; let the user change volume and minutes and calculate total hours. Show a clear title and two inputs with a working calculation. No external integrations, no database, no image generation, and do not publish or deploy.",
  { vroRequestId: requestId, purpose: "generation-connectivity-verification" },
  "VRO generation verification",
);
const report: Record<string, unknown> = { requestId, ...receipt, status: "generating", sourceData: "invented local example only", published: false };
await writeFile("/tmp/vro-v0-generation-verification.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
for (let attempt = 0; attempt < 60; attempt++) {
  const message = await v0AppClient.status(receipt.chatId, receipt.messageId);
  if (message.finishReason && message.finishReason !== "stop") {
    report.status = "failed"; report.finishReason = message.finishReason; break;
  }
  if (message.finishReason === "stop") {
    const preview = await v0AppClient.preview(receipt.chatId);
    if (preview) {
      // Preview credentials stay in process memory; do not print or persist them.
      const response = await fetch(preview.url, { headers: { "x-v0-preview-token": preview.token }, signal: AbortSignal.timeout(30_000), redirect: "error" });
      report.status = response.ok ? "ready" : "preview-error";
      report.previewUrl = preview.url;
      report.previewHttpStatus = response.status;
      report.htmlReturned = (response.headers.get("content-type") || "").includes("text/html");
      const html = await response.text();
      report.calculatorReturned = /calculator|service.efficiency/i.test(html);
      break;
    }
  }
  console.log(JSON.stringify({ attempt: attempt + 1, status: "generating" }));
  await new Promise(resolve => setTimeout(resolve, 10_000));
}
await writeFile("/tmp/vro-v0-generation-verification.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
if (report.status !== "ready") process.exitCode = 1;
