import { researchCompany, applyWhiteLabel, deleteWhiteLabelConfig } from "../server/whiteLabelWizard";
import { db } from "../server/db";
import { whiteLabelConfigs } from "../shared/schema";
import { sql } from "drizzle-orm";
import * as fs from "fs";

async function rerunCompany(companyName: string) {
  console.log(`\n========== RE-RUNNING: ${companyName} ==========\n`);
  
  const existing = await db.select({ id: whiteLabelConfigs.id, companyName: whiteLabelConfigs.companyName })
    .from(whiteLabelConfigs)
    .where(sql`LOWER(${whiteLabelConfigs.companyName}) LIKE LOWER(${'%' + companyName.substring(0, 12) + '%'})`);
  
  for (const e of existing) {
    console.log(`Deleting existing config: ${e.id} (${e.companyName})`);
    try { await deleteWhiteLabelConfig(e.id); } catch(err: any) { console.log(`Delete warning: ${err.message}`); }
  }
  
  console.log(`Starting research for ${companyName}...`);
  const research = await researchCompany(companyName, 
    async (step: string, pct: number) => { if (pct % 10 === 0) console.log(`  [${pct}%] ${step}`); },
    async (f: any) => console.log(`  📎 ${f.label}: ${f.value}`)
  );
  
  console.log(`Research complete: ${research.divisions.length} divisions, ${research.projects.length} projects`);
  
  const [config] = await db.insert(whiteLabelConfigs).values({
    companyName: research.companyName,
    industry: research.industry,
    ticker: research.ticker || null,
    primaryColor: research.brandColors?.primary || "#183A56",
    secondaryColor: research.brandColors?.secondary || "#2E7D32",
    accentColor: research.brandColors?.accent || "#C8102E",
    ceo: research.ceo,
    cfo: research.cfo,
    cro: research.cro || null,
    employees: research.employees,
    revenue: research.revenue,
    currency: research.currency || "USD",
    locale: research.locale || "en-US",
    headquarters: research.headquarters,
    fiscalYear: research.fiscalYear,
    aiResearchData: JSON.stringify(research),
    divisionsData: JSON.stringify(research.divisions),
    projectsData: JSON.stringify(research.projects),
    strategicPlan: JSON.stringify(research.strategicPlan),
    sustainabilityData: JSON.stringify(research.sustainabilityData),
    aiQuestions: JSON.stringify(research.questions),
    status: "researched",
  }).returning();
  
  console.log(`Config created: ${config.id}, applying white label...`);
  await applyWhiteLabel(config.id);
  console.log(`✅ ${companyName} complete! Config: ${config.id}`);
  
  return { configId: config.id, research };
}

async function main() {
  const unipol = await rerunCompany("UnipolSai Assicurazioni S.p.A.");
  
  const snap = {
    companyName: unipol.research.companyName,
    divisions: unipol.research.divisions.length,
    divNames: unipol.research.divisions.map(d => d.name),
    divHeads: unipol.research.divisions.map(d => d.head),
    projects: unipol.research.projects.length,
    projectNames: unipol.research.projects.map(p => `${p.name} [${p.type||'?'}]`),
    projectDeps: unipol.research.projects.filter(p => p.dependsOn?.length > 0).map(p => `${p.name} -> ${p.dependsOn.join(',')}`),
    valueStreams: unipol.research.safeHierarchy?.valueStreams?.length || 0,
    vsNames: unipol.research.safeHierarchy?.valueStreams?.map(v => v.name) || [],
    arts: unipol.research.safeHierarchy?.arts?.length || 0,
    artNames: unipol.research.safeHierarchy?.arts?.map(a => a.name) || [],
    teams: unipol.research.safeHierarchy?.teams?.length || 0,
    teamSample: unipol.research.safeHierarchy?.teams?.slice(0,10).map(t => t.name) || [],
    okrs: unipol.research.companyOkrs?.length || 0,
    governance: unipol.research.governanceData ? Object.keys(unipol.research.governanceData) : [],
    businessMetrics: unipol.research.businessMetrics || [],
    storySample: unipol.research.projects?.[0]?.features?.[0]?.stories?.map(s => s.name) || [],
    taskSample: unipol.research.projects?.[0]?.features?.[0]?.stories?.[0]?.tasks?.map(t => t.name) || [],
  };
  fs.writeFileSync('/tmp/new_unipol_snapshot.json', JSON.stringify(snap, null, 2));
  console.log('Unipol snapshot saved to /tmp/new_unipol_snapshot.json');
  
  const pacifico = await rerunCompany("Pacífico Compañía de Seguros y Reaseguros");
  
  const snap2 = {
    companyName: pacifico.research.companyName,
    divisions: pacifico.research.divisions.length,
    divNames: pacifico.research.divisions.map(d => d.name),
    projects: pacifico.research.projects.length,
    projectNames: pacifico.research.projects.map(p => `${p.name} [${p.type||'?'}]`),
    projectDeps: pacifico.research.projects.filter(p => p.dependsOn?.length > 0).map(p => `${p.name} -> ${p.dependsOn.join(',')}`),
    valueStreams: pacifico.research.safeHierarchy?.valueStreams?.length || 0,
    vsNames: pacifico.research.safeHierarchy?.valueStreams?.map(v => v.name) || [],
    teams: pacifico.research.safeHierarchy?.teams?.length || 0,
    okrs: pacifico.research.companyOkrs?.length || 0,
    businessMetrics: pacifico.research.businessMetrics || [],
    storySample: pacifico.research.projects?.[0]?.features?.[0]?.stories?.map(s => s.name) || [],
    taskSample: pacifico.research.projects?.[0]?.features?.[0]?.stories?.[0]?.tasks?.map(t => t.name) || [],
  };
  fs.writeFileSync('/tmp/new_pacifico_snapshot.json', JSON.stringify(snap2, null, 2));
  console.log('Pacífico snapshot saved to /tmp/new_pacifico_snapshot.json');
  
  console.log('\n========== BOTH COMPLETE ==========');
  process.exit(0);
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
