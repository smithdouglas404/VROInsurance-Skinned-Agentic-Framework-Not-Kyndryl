/** Checkpoints belong to one immutable document-analysis job/input snapshot. */
export interface GroundingCheckpoints {
  loadCheckpoint(key: string): Promise<unknown | undefined>;
  saveCheckpoint(key: string, value: unknown): Promise<void>;
  onProgress?(completed: number, total: number): Promise<void>;
}

export async function checkpointGroundingWindow<T>(
  checkpoints: GroundingCheckpoints | undefined,
  key: string,
  extract: () => Promise<T>,
  validate: (value: unknown) => T,
): Promise<T> {
  const saved = await checkpoints?.loadCheckpoint(key);
  if (saved !== undefined) return validate(saved);
  const result = await extract();
  // Outside the provider retry loop: a storage failure must not spend again.
  await checkpoints?.saveCheckpoint(key, result);
  return result;
}

/** Never release the job lock while another parallel provider call is alive. */
export async function settleGroundingGroups<T extends readonly unknown[]>(
  groups: { [K in keyof T]: Promise<T[K]> },
): Promise<T> {
  const results = await Promise.allSettled(groups);
  const failure = results.find(result => result.status === "rejected");
  if (failure?.status === "rejected") throw failure.reason;
  return results.map(result => (result as PromiseFulfilledResult<unknown>).value) as unknown as T;
}