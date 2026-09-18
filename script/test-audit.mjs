// Run the non-destructive regression suite against the development workspace.
// Persistence/integration tests must use an isolated database, not a demo tenant.
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const persistenceTests = new Set([
  "aiopsAgentHandoffs.test.ts", "aiopsRoutes.test.ts", "aiopsSimulator.test.ts",
  "aiopsValueStreamWidget.test.ts", "applyWhiteLabel.test.ts",
  "businessCaseAiopsEndpoints.test.ts", "dashboardLayoutsPersistence.test.ts",
  "dashboardSectionLayouts.test.ts", "kpiRoutesDatabase.test.ts", "kpiRoutes.test.ts",
  "observabilityAiops.test.ts", "observabilityIncidentEvidenceIsolation.test.ts",
  "observabilityMutationCorrectness.test.ts", "observabilityTelemetryRouting.test.ts",
  "perRequestTenantScopingRest.test.ts", "perRequestTenantScoping.test.ts",
  "portfolioMetricsBudgetAtRiskTenant.test.ts", "scopedStorageGuardrail.test.ts",
  "segmentStrategyRoutes.test.ts", "documentAnalysisJobs.test.ts",
]);
const files = readdirSync("tests")
  .filter(name => name.endsWith(".test.ts") && !persistenceTests.has(name))
  .sort()
  .map(name => `tests/${name}`);
console.log(`Running ${files.length} test files; ${persistenceTests.size} persistence/job test files excluded.`);
if (process.argv.includes("--list")) {
  console.log(files.join("\n"));
} else {
  const result = spawnSync(process.execPath, [
    "--import", "tsx", "--test", "--test-concurrency=4", ...files,
  ], {
    stdio: "inherit",
    env: { ...process.env, SKIP_STRATEGY_RESEARCH: "1", TSX_TSCONFIG_PATH: "tsconfig.test.json" },
  });
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
}