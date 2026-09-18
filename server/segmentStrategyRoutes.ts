import type { Express } from "express";
import { storage, getRequestConfigId } from "./storage";
import { buildSegmentStrategyBrief } from "./pacificLifeSegmentStrategyBrief";

/** Read-only, tenant-scoped access to reviewed segment strategy evidence. */
export function registerSegmentStrategyRoutes(app: Express): void {
  app.get("/api/insights/segment-strategy/:divisionId", async (req, res) => {
    try {
      const configId = await getRequestConfigId(req);
      const division = await storage.getDivision(req.params.divisionId);
      if (!division || division.configId !== configId) {
        return res.status(404).json({ error: "Segment not found for this company" });
      }
      const [overview, projects] = await Promise.all([
        storage.getCompanyOverview(configId),
        storage.getProjects(configId),
      ]);
      const brief = buildSegmentStrategyBrief(
        configId,
        overview?.companyName ?? "",
        division,
        projects.filter(project => project.configId === configId && project.divisionId === division.id),
      );
      return res.json({ brief });
    } catch (error) {
      console.error("Segment strategy error:", error);
      return res.status(500).json({ error: "Failed to load source-backed segment strategy" });
    }
  });
}