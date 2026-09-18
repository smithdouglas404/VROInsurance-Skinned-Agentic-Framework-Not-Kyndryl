import {
  outcomeRecordInputSchema,
  type OutcomeRecord,
  type OutcomeRecordInput,
  type OutcomeRecordsResponse,
  type OutcomeSubject,
} from "@shared/businessOutcomeRecords";
import type { BusinessOutcomeRecordRow } from "@shared/schema";
import type { BusinessOutcomeRecordRepository } from "./businessOutcomeRecordStorage";

export class OutcomeRecordHttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const canEdit = (role: string | undefined) => role === "admin" || role === "editor";
const directionForKeyResult = (result: Record<string, unknown>): "higher" | "lower" => {
  if (result.improvementDirection === "lower" || result.direction === "lower") return "lower";
  if (result.improvementDirection === "higher" || result.direction === "higher") return "higher";
  const parse = (value: unknown) => {
    const text = String(value ?? "").trim().replace(/,/g, "").replace(/%$/, "");
    return text && /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : null;
  };
  const baseline = parse(result.baselineValue);
  const target = parse(result.targetValue);
  return baseline !== null && target !== null && target < baseline ? "lower" : "higher";
};

export async function listOutcomeSubjects(
  repo: BusinessOutcomeRecordRepository,
  configId: string,
): Promise<OutcomeSubject[]> {
  const [projects, okrs] = await Promise.all([repo.listProjects(configId), repo.listOkrs(configId)]);
  const projectSubjects = projects.flatMap((project) => [
    { kind: "benefits" as const, id: project.id, name: project.name, unit: "USD", direction: "higher" as const },
    { kind: "customer" as const, id: project.id, name: project.name, unit: "interactions", direction: "higher" as const },
    { kind: "roi" as const, id: project.id, name: project.name, unit: "%", direction: "higher" as const },
  ]);
  const goalSubjects = okrs.flatMap((okr) => okr.keyResults.map((result) => ({
    kind: "goal" as const,
    id: result.id,
    name: result.metricName || result.description,
    unit: result.unit || "%",
    direction: directionForKeyResult(result as unknown as Record<string, unknown>),
  })));
  return [
    ...projectSubjects,
    { kind: "roi", id: "portfolio", name: "Portfolio", unit: "%", direction: "higher" },
    ...goalSubjects,
  ];
}

function serialize(row: BusinessOutcomeRecordRow, subjects: OutcomeSubject[]): OutcomeRecord {
  const payload = outcomeRecordInputSchema.parse(row.payload);
  const subjectName = subjects.find((subject) =>
    subject.kind === payload.kind && subject.id === payload.subjectId)?.name;
  return {
    id: row.id, configId: row.configId, createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
    ...payload,
    ...(subjectName ? { subjectName } : {}),
  };
}

function parseInput(body: unknown): OutcomeRecordInput {
  const parsed = outcomeRecordInputSchema.safeParse(body);
  if (!parsed.success) throw new OutcomeRecordHttpError(400, parsed.error.errors[0].message);
  return parsed.data;
}

function requireOwnedSubject(input: OutcomeRecordInput, subjects: OutcomeSubject[]): OutcomeSubject {
  const subject = subjects.find((candidate) => candidate.kind === input.kind && candidate.id === input.subjectId);
  if (!subject) throw new OutcomeRecordHttpError(404, "Outcome subject not found");
  if (input.unit !== subject.unit || input.direction !== subject.direction) {
    throw new OutcomeRecordHttpError(400, "Unit and direction must agree with the outcome subject");
  }
  return subject;
}

async function requireEditor(repo: BusinessOutcomeRecordRepository, configId: string, userId: string) {
  if (!canEdit(await repo.getTenantRole(configId, userId))) {
    throw new OutcomeRecordHttpError(403, "Tenant editor role required");
  }
}

export async function loadOutcomeRecords(
  repo: BusinessOutcomeRecordRepository,
  input: { configId: string; userId: string | null },
): Promise<OutcomeRecordsResponse> {
  const [role, subjects, rows] = await Promise.all([
    input.userId ? repo.getTenantRole(input.configId, input.userId) : Promise.resolve(undefined),
    listOutcomeSubjects(repo, input.configId),
    repo.list(input.configId),
  ]);
  return { configId: input.configId, canEdit: canEdit(role), subjects, records: rows.map((row) => serialize(row, subjects)) };
}

export async function listOutcomeRecordsForOverlay(
  repo: BusinessOutcomeRecordRepository,
  configId: string,
): Promise<OutcomeRecord[]> {
  const [subjects, rows] = await Promise.all([listOutcomeSubjects(repo, configId), repo.list(configId)]);
  return rows.map((row) => serialize(row, subjects));
}

export async function createOutcomeRecord(
  repo: BusinessOutcomeRecordRepository,
  input: { configId: string; userId: string; body: unknown },
): Promise<OutcomeRecord> {
  await requireEditor(repo, input.configId, input.userId);
  const parsed = parseInput(input.body);
  const subjects = await listOutcomeSubjects(repo, input.configId);
  requireOwnedSubject(parsed, subjects);
  try {
    return serialize(await repo.create(input.configId, input.userId, parsed), subjects);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new OutcomeRecordHttpError(409, "An outcome record already exists for this period");
    throw error;
  }
}

export async function updateOutcomeRecord(
  repo: BusinessOutcomeRecordRepository,
  input: { configId: string; userId: string; id: string; body: unknown },
): Promise<OutcomeRecord> {
  await requireEditor(repo, input.configId, input.userId);
  const existing = await repo.get(input.configId, input.id);
  if (!existing) throw new OutcomeRecordHttpError(404, "Outcome record not found");
  const parsed = parseInput(input.body);
  if (parsed.kind !== existing.kind || parsed.subjectId !== existing.subjectId) {
    throw new OutcomeRecordHttpError(403, "Outcome kind and subject cannot be changed");
  }
  const subjects = await listOutcomeSubjects(repo, input.configId);
  requireOwnedSubject(parsed, subjects);
  try {
    const updated = await repo.update(input.configId, input.id, parsed);
    if (!updated) throw new OutcomeRecordHttpError(404, "Outcome record not found");
    return serialize(updated, subjects);
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new OutcomeRecordHttpError(409, "An outcome record already exists for this period");
    throw error;
  }
}

export async function deleteOutcomeRecord(
  repo: BusinessOutcomeRecordRepository,
  input: { configId: string; userId: string; id: string },
): Promise<void> {
  await requireEditor(repo, input.configId, input.userId);
  if (!await repo.delete(input.configId, input.id)) throw new OutcomeRecordHttpError(404, "Outcome record not found");
}