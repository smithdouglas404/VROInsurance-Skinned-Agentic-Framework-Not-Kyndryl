import { createHash } from "node:crypto";
import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { activeProjectAppRun, projectAppBrief, projectAppEligibility, type ProjectAppGeneration } from "@shared/projectAppGeneration";

export const projectAppHash = (text: string) => createHash("sha256").update(text).digest("hex");
export class GenerationError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export type GenerationStart = {
  requestId: string; expectedVersion: number; requirementsHash: string; sharingConfirmed: true;
};

/** Call only while holding the tenant lifecycle row lock. No provider writes here. */
export function prepareProjectAppGeneration(state: BusinessCaseLifecycle, all: ProjectAppGeneration[],
  body: GenerationStart, actorId: string, now: string) {
  const duplicate = all.find(r => r.id === body.requestId);
  if (duplicate) return { duplicate: true, run: duplicate, brief: "", title: "", previousChatId: null };
  const reason = projectAppEligibility(state);
  if (reason) throw new GenerationError(reason);
  if (state.version !== body.expectedVersion) throw new GenerationError("The project changed. Refresh and review the saved requirements again.", 409);
  const brief = projectAppBrief(state);
  if (body.requirementsHash !== projectAppHash(brief)) throw new GenerationError("The requirements changed. Review the current disclosure before generating.", 409);
  if (all.some(r => activeProjectAppRun(r) || r.status === "needs-review"))
    throw new GenerationError("An earlier request is active or needs reconciliation. Refresh its status before starting another paid generation.", 409);
  const previousChatId = all.find(r => r.chatId)?.chatId ?? null;
  const run: ProjectAppGeneration = {
    id: body.requestId, provider: "v0", status: "queued", projectId: state.projectId!,
    caseRevision: state.revision, requirementsVersion: state.projectApproval?.bmadDraft?.version ?? null,
    requirementsHash: projectAppHash(brief), requirementsSnapshot: brief, createdAt: now, updatedAt: now,
    actorId, chatId: previousChatId, messageId: null, previewUrl: null, error: null,
  };
  return { duplicate: false, run, brief, title: state.intake.name.slice(0, 100), previousChatId };
}
