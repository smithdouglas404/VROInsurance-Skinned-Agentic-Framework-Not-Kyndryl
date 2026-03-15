import { researchCompany } from "./server/whiteLabelWizard";

async function main() {
  console.log("Starting Unipol Gruppo research...\n");
  const result = await researchCompany("Unipol Gruppo");
  
  console.log("\n=== RESEARCH COMPLETE ===\n");
  console.log("Company:", result.companyName);
  console.log("Industry:", result.industry);
  console.log("CEO:", result.ceo);
  console.log("CFO:", result.cfo);
  console.log("Revenue:", result.revenue);
  console.log("Employees:", result.employees);
  console.log("Currency:", result.currency);
  console.log("Confidence:", result.confidence);
  console.log("\nResearch Method:", JSON.stringify(result.researchMethod, null, 2));
  console.log("\nData Sources:", result.dataSources);
  console.log("\nDivisions:", result.divisions?.length);
  result.divisions?.forEach((d: any) => console.log("  - " + d.name + " (Head: " + d.head + ", Revenue: " + d.revenue + ")"));
  console.log("\nProjects:", result.projects?.length);
  console.log("\nEDGAR Data:", result.edgarData ? "CIK " + result.edgarData.cik + ", " + result.edgarData.filings?.length + " filings" : "None");
  console.log("FMP Data:", result.fmpData ? "ESG: " + result.fmpData.esgScore + ", Executives: " + result.fmpData.executives?.length : "None");
  
  const fs = await import("fs");
  fs.writeFileSync("/tmp/unipol-research.json", JSON.stringify(result, null, 2));
  console.log("\nFull result saved to /tmp/unipol-research.json");
}

main().catch(err => {
  console.error("Research failed:", err);
  process.exit(1);
});
