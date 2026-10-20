import type { Express, Request } from "express";
import { storage, getExplicitRequestConfigId } from "./storage";
import { ALLIANZ_REPORT_CONFIG_ID, buildAllianzReportContributions } from "./allianzReportOkrs";

type Inputs = Parameters<typeof buildAllianzReportContributions>;
export function registerAllianzReportOkrRoutes(app: Express, options: {
  resolveTenant?: (req: Request) => Promise<string>;
  load?: (id: string) => Promise<{ projects: Inputs[1]; streams: Inputs[2]; objectives: Inputs[3] }>;
} = {}) {
  app.get("/api/allianz/report-okr-links", async (req, res) => {
    try {
      const configId = await (options.resolveTenant || getExplicitRequestConfigId)(req);
      if (configId !== ALLIANZ_REPORT_CONFIG_ID) return res.status(403).json({ error: "Select Allianz to view these report links." });
      const input = options.load ? await options.load(configId) : await (async () => {
        const [projects, streams, objectives] = await Promise.all([
          storage.getProjects(configId), storage.getValueStreams(undefined, configId), storage.getOkrsWithKeyResults(configId),
        ]);
        return { projects, streams, objectives };
      })();
      if (req.query.projectId !== undefined && (typeof req.query.projectId !== "string" ||
        !input.projects.some(p => p.id === req.query.projectId && p.configId === configId)))
        return res.status(404).json({ error: "Project not found in Allianz." });
      const links = buildAllianzReportContributions(configId, input.projects, input.streams, input.objectives)
        .filter(link => !req.query.projectId || link.projectId === req.query.projectId);
      res.setHeader("Cache-Control", "no-store");
      res.json({ configId, links });
    } catch (error) {
      const invalidScope = error instanceof Error && /valid x-config-id/i.test(error.message);
      res.status(invalidScope ? 400 : 500).json({ error: invalidScope ? "A valid x-config-id tenant header is required." : "Unable to load report contribution links." });
    }
  });
}
