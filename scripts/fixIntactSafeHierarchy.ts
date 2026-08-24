/**
 * Regenerate research.safeHierarchy for the Intact tenant. The wizard built it
 * during research when divisions were still empty (0 value streams). This
 * mirrors generateSafeHierarchy's conventions (vs-<divisionId> ids so the
 * AI value-stream naming pass can key its cache to stable ids), seeding one
 * stream per OPERATING leaf division. Also repairs portfolio budget units
 * left over from the generic research template (¥M → $m).
 *
 * Usage: tsx scripts/fixIntactSafeHierarchy.ts <configId>   (then re-apply)
 */
import { db } from "../server/db";
import { whiteLabelConfigs } from "../shared/schema";
import { eq } from "drizzle-orm";

const configId = process.argv[2];
if (!configId) throw new Error("Usage: tsx scripts/fixIntactSafeHierarchy.ts <configId>");

async function main() {
  const rows = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (!rows.length) throw new Error("Config not found");
  const research = JSON.parse(rows[0].aiResearchData || "{}");
  const divisions: any[] = research.divisions || [];
  const projects: any[] = research.projects || [];

  // Leaves = divisions that are not a parent of any other division
  const parentIds = new Set(divisions.map((d) => d.parentId).filter(Boolean));
  const leaves = divisions.filter((d) => !parentIds.has(d.id));

  const portfolios: any[] = (research.portfolios || []).map((p: any) => ({
    ...p,
    budgetUnit: "$m",
  }));
  research.portfolios = portfolios;

  const valueStreams: any[] = [];
  const arts: any[] = [];
  const teams: any[] = [];
  const teamTypes = ["feature", "platform", "enabler", "shared-services"] as const;
  // deterministic pseudo-random from a string
  const h = (s: string) => { let x = 0; for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };

  leaves.forEach((div, di) => {
    const vsId = `vs-${div.id}`;
    const portfolioId = portfolios[di % Math.max(portfolios.length, 1)]?.id || "portfolio-enterprise";
    const divProjects = projects.filter((p) => p.divisionId === div.id);
    const vsType = di % 2 === 0 ? "operational" : "development";

    valueStreams.push({
      id: vsId,
      portfolioId,
      name: `${div.name}`,
      description: `End-to-end value delivery for ${div.name} — ${div.description || "business operations and transformation"}`,
      type: vsType,
      owner: div.head || `VP ${div.name}`,
    });

    const artCount = divProjects.length >= 4 ? 2 : 1;
    for (let ai = 0; ai < artCount; ai++) {
      const artProjects = artCount === 1 ? divProjects : ai === 0 ? divProjects.filter((_, i) => i % 2 === 0) : divProjects.filter((_, i) => i % 2 === 1);
      const artSuffix = artCount === 1 ? "" : ai === 0 ? " Delivery" : " Platform";
      const artId = artCount === 1 ? `art-${div.id}` : `art-${div.id}-${ai === 0 ? "biz" : "tech"}`;
      const teamCount = Math.max(2, Math.min(5, artProjects.length || 2));

      arts.push({
        id: artId,
        valueStreamId: vsId,
        portfolioId,
        name: `${div.name}${artSuffix} ART`,
        description: `Agile Release Train delivering ${artProjects.map((p) => p.name).slice(0, 3).join(", ") || div.name + " initiatives"}${artProjects.length > 3 ? ` and ${artProjects.length - 3} more` : ""}`,
        releaseTrainEngineer: div.head ? `RTE reporting to ${div.head}` : `RTE ${div.name}`,
        productManager: `PM ${div.name}${artSuffix}`,
        systemArchitect: `SA ${div.name}${artSuffix}`,
        teamCount: String(teamCount),
        velocity: String(180 + (h(artId) % 220)),
        predictability: `${78 + (h(artId + "p") % 17)}%`,
      });

      for (let ti = 0; ti < teamCount; ti++) {
        const projForTeam = artProjects[ti % Math.max(artProjects.length, 1)];
        const teamName = projForTeam ? projForTeam.name.split(" ").slice(0, 3).join(" ") : `${div.name} ${teamTypes[ti % teamTypes.length]}`;
        teams.push({
          id: `team-${div.id}-${ai}-${ti + 1}`,
          artId,
          name: `${teamName} Team`,
          description: projForTeam ? `Delivering ${projForTeam.name}` : `${teamTypes[ti % teamTypes.length]} team for ${div.name}`,
          type: teamTypes[ti % teamTypes.length],
          scrumMaster: `SM ${teamName}`,
          productOwner: `PO ${teamName}`,
          techLead: `TL ${teamName}`,
          memberCount: String(6 + (h(teamName) % 5)),
          capacity: String(30 + (h(teamName + "c") % 15)),
          velocity: String(25 + (h(teamName + "v") % 20)),
        });
      }
    }
  });

  research.safeHierarchy = { valueStreams, arts, teams };

  await db.update(whiteLabelConfigs).set({
    aiResearchData: JSON.stringify(research),
    updatedAt: new Date(),
  }).where(eq(whiteLabelConfigs.id, configId));

  console.log(`SAFE_HIERARCHY_FIXED leaves=${leaves.length} valueStreams=${valueStreams.length} arts=${arts.length} teams=${teams.length} portfolios=${portfolios.length}`);
  process.exit(0);
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
