import { ensureServiceConnectivity } from "../server/observabilityGenerator";
import { storage } from "../server/storage";

// One-time fix for the Stryker tenant's blast-radius graph: the generated
// observability catalog left ~10 of 24 services with zero dependency edges, so
// the dependency graph showed very weak cross-links and most services had an
// empty blast radius. ensureServiceConnectivity() de-isolates every service
// along the tier gradient (foundational -> consumer), deterministically and
// idempotently. Safe to re-run.
const STRYKER_CONFIG_ID = "731fc615-0484-4e5a-9f6f-75fc48d66108";

async function main() {
  const before = await storage.getServiceDependencies(STRYKER_CONFIG_ID);
  console.log(`Stryker dependency edges before: ${before.length}`);
  const added = await ensureServiceConnectivity(STRYKER_CONFIG_ID);
  const after = await storage.getServiceDependencies(STRYKER_CONFIG_ID);
  console.log(`Connectivity floor added ${added} edges. Total now: ${after.length}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
