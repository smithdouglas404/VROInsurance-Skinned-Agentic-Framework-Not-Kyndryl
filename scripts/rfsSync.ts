import { createOpenProjectClientFromAdapter } from "../server/openProjectClient";
import { pushProjectsToOpenProject } from "../server/openProjectPush";

const ADAPTER = "5f84dd08-35bf-4aaf-a786-51576e548157";
const OP_PROJECT = "guidewell-portfolio";
const CONFIG = "de5908e8-e2e5-4a3a-9b92-7471b9064a56";

const RENAMES: Array<[string, string]> = [
  "Lumina — Collaboration Services",
  "Lumina — Service Desk",
  "Lumina — ADM — Application Development & Maintenance",
  "Lumina — Cross Functional Services (ITSM)",
  "Lumina — Compute",
  "Lumina — Storage",
  "Lumina — Workplace Services",
  "Lumina — Mainframe",
  "Lumina — On-Demand Services",
].map((n) => [`${n} - RFS`, n]);

async function main() {
  const step = process.argv[2] || "all";
  const client = await createOpenProjectClientFromAdapter(ADAPTER);
  if (step === "rename" || step === "all") {
    const wps = await client.getWorkPackages(OP_PROJECT);
    for (const [oldName, newName] of RENAMES) {
      const wp = wps.find((w: any) => w.subject.trim() === oldName);
      const already = wps.find((w: any) => w.subject.trim() === newName);
      if (!wp || already) { console.log(`skip rename: ${oldName}`); continue; }
      await client.updateWorkPackage(wp.id, { subject: newName } as any);
      console.log(`renamed #${wp.id} -> ${newName}`);
    }
  }
  if (step === "push" || step === "all") {
    const result = await pushProjectsToOpenProject(ADAPTER, OP_PROJECT, CONFIG);
    console.log(JSON.stringify(result, null, 1));
  }
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
