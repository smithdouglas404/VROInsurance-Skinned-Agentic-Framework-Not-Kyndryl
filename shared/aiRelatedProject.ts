export function isAiRelatedProject(project: { name?: unknown; description?: unknown }): boolean {
  const text = [project.name, project.description]
    .filter((value): value is string => typeof value === "string")
    .join(" ");
  return /\bAI\b|\bartificial intelligence\b|\bmachine learning\b|\bgenerative AI\b|\blarge language models?\b|\bLLMs?\b/i.test(text);
}
