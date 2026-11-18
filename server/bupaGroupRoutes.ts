import type { Express } from "express";
import { resolve } from "node:path";
import { pool } from "./db";
import { getExplicitRequestConfigId } from "./storage";
import { BUPA_GROUP_ID, BUPA_GROUP_REPORT_FILE } from "../shared/bupaGroupReport";

export function registerBupaGroupRoutes(app: Express) {
  app.get("/api/bupa-group/report", async (req, res) => {
    try {
      const configId = await getExplicitRequestConfigId(req);
      if (configId !== BUPA_GROUP_ID) return res.status(404).json({ error: "No Bupa Group report in this company." });
      const { rows: [row] } = await pool.query("SELECT grounded_facts FROM white_label_configs WHERE id=$1", [configId]);
      const profile = JSON.parse(row?.grounded_facts || "{}").bupaGroupReport;
      if (!profile) return res.status(404).json({ error: "The Bupa Group report has not been loaded." });
      res.json({ configId, ...profile });
    } catch (error) {
      const invalidScope = error instanceof Error && /x-config-id|tenant/i.test(error.message);
      res.status(invalidScope ? 400 : 500).json({ error: "Unable to load the company report." });
    }
  });
  app.get("/api/bupa-group/report.pdf", (req, res) => {
    if (req.query.tenant !== BUPA_GROUP_ID) return res.status(404).end();
    res.type("application/pdf").sendFile(resolve(BUPA_GROUP_REPORT_FILE));
  });
}
