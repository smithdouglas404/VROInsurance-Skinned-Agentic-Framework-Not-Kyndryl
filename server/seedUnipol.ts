import { db } from "./db";
import { divisions, divisionKpis, divisionOkrs, divisionRisks, projects, features, stories, tasks, resources, milestones, dependencies, interventions, portfolios } from "@shared/schema";
import { safeProjects } from "../client/src/lib/safeProjectData";
import { getServerCurrencySymbol } from './storage';
import { serializeKeyResults } from './keyResults';

function cs() { return getServerCurrencySymbol(); }

async function seed() {
  console.log("🏛️ Seeding Insurance Group data...");

  // ============ 8 DIVISIONS (9M25 Actuals from Enterprise 9M25 Consolidated Results) ============
  const divisionData = [
    { id: "div-motor", name: "Motor Insurance", ceo: "Enrico San Pietro", profit2023: 3165, profit2024: 3301, changePercent: 4.3, description: `Italy's largest motor insurer with 10M+ policies and ~84% MTPL retention. MTPL ${cs()}2,438m + Motor Other Damage ${cs()}863m. 6bn telematics journeys recorded, >130 pricing variables. CoR 94.2% (9M25). Source: Enterprise 9M25 Results.`, color: "#1E40AF", portfolioId: "portfolio-motor" },
    { id: "div-nonmotor", name: "Non-Motor Insurance", ceo: "Matteo Laterza", profit2023: 2504, profit2024: 2560, changePercent: 4.8, description: `Property, liability, agriculture, and specialty lines excl. Health. Fire/Property ${cs()}1,018m, General TPL ${cs()}518m, Accident ${cs()}485m, Other ${cs()}538m. ~88% retention, ~600 data scientists. CoR 94.6% (9M25). Leading Nat Cat coverage with DDL 1182 readiness. Source: Enterprise 9M25 Results.`, color: "#059669", portfolioId: "portfolio-nonmotor" },
    { id: "div-health", name: "Health Insurance", ceo: "Roberto Giay", profit2023: 819, profit2024: 923, changePercent: 12.7, description: `Integrated health ecosystem: Health Platform ${cs()}844m + Enterprise Ass. Health ${cs()}30m + Arca Health ${cs()}48m. Health Services welfare services, Santagostino ~50 health centers, ~11m Health customers. CoR 87.7% (9M25). Source: Enterprise 9M25 Results.`, color: "#DC2626", portfolioId: "portfolio-health" },
    { id: "div-life", name: "Life Insurance", ceo: "Carlo Cimbri", profit2023: 4928, profit2024: 5862, changePercent: 19.0, description: `Life premiums ${cs()}5,862m (+19.0% YoY). Traditional ${cs()}3,356m (57%), Pension Funds ${cs()}1,602m (27%), Unit-Linked ${cs()}667m (11%), Capitalization ${cs()}237m (4%). CSM ${cs()}2,619m. Pre-tax result ${cs()}276m (+24.7%). Net inflows +${cs()}2,020m. Source: Enterprise 9M25 Results.`, color: "#7C3AED", portfolioId: "portfolio-life" },
    { id: "div-agency", name: "Agency Network", ceo: "Giacomo Campora", profit2023: 1078, profit2024: 1249, changePercent: 15.9, description: `2,400+ exclusive agencies distributing ${cs()}1,249m Life premiums (+15.9% YoY) via agent channel. 1,800 Insurance Family Specialists. Italy's largest exclusive agency network. ~16.9m Group customers. Source: Enterprise 9M25 Results.`, color: "#EA580C", portfolioId: "portfolio-agency" },
    { id: "div-bancassurance", name: "Distribution", ceo: "Isabella Fumagalli", profit2023: 2361, profit2024: 2564, changePercent: 8.5, description: `Distribution channel ${cs()}2,564m Life premiums (+8.5% YoY) via Partner Bank and banking partners. Enterprise Portal platform, including Arca Assicurazioni ${cs()}257m Non-Life (+11.6%). Total bank-distributed premiums growing across Life and Non-Life. Source: Enterprise 9M25 Results.`, color: "#0891B2", portfolioId: "portfolio-banca" },
    { id: "div-corporate", name: "Corporate & Holding", ceo: "Carlo Cimbri", profit2023: 46, profit2024: 66, changePercent: 43.5, description: `Group-level functions. Other segment pre-tax result ${cs()}66m (9M25 vs ${cs()}46m 9M24). IT transformation, IFRS17/Solvency II compliance (265% Insurance Group), DORA implementation, enterprise data platform. Source: Enterprise 9M25 Results.`, color: "#6B7280", portfolioId: "portfolio-corporate" },
    { id: "div-climate", name: "Climate Change", ceo: "Carlo Cimbri", profit2023: 0, profit2024: 0, changePercent: 0, description: `Group-wide climate strategy per Enterprise Climate Change Strategy (Feb 2025). Triple role: risk carrier, risk manager, institutional investor. 46.2% Scope 1&2 reduction by 2030 (1.5°C science-based), Net Zero by 2050, 40% ESG premiums target, ${cs()}1,800M SDG investments. Source: Enterprise Climate Change Strategy Feb 2025.`, color: "#16A34A", portfolioId: "portfolio-climate" },
  ];

  await db.insert(divisions).values(divisionData).onConflictDoNothing();
  console.log("✅ 8 divisions inserted");

  // ============ PORTFOLIOS ============
  const portfolioData = [
    { id: "portfolio-motor", name: "Motor Insurance Portfolio", description: "AI pricing, telematics, and claims digitalization" },
    { id: "portfolio-nonmotor", name: "Non-Motor Insurance Portfolio", description: "Nat Cat, product engineering, and portfolio management" },
    { id: "portfolio-health", name: "Health Insurance Portfolio", description: "Phygital health, virtual care, and Health Services integration" },
    { id: "portfolio-life", name: "Life Insurance Portfolio", description: "Capital-light products, protection bundling, and savings" },
    { id: "portfolio-agency", name: "Agency Network Portfolio", description: "CRM modernization, specialist program, and capacity planning" },
    { id: "portfolio-banca", name: "Distribution Portfolio", description: "Enterprise Portal platform, Non-Life expansion, and Life capital-light" },
    { id: "portfolio-corporate", name: "Corporate & Holding Portfolio", description: "Group technology and regulatory transformation" },
    { id: "portfolio-climate", name: "Climate Change Portfolio", description: "Decarbonization, net-zero investment transition, ESG underwriting, and sustainability plan execution" },
  ];

  await db.insert(portfolios).values(portfolioData).onConflictDoNothing();
  console.log("✅ 8 portfolios inserted");

  // ============ DIVISION KPIs (9M25 Actuals from Enterprise 9M25 Consolidated Results) ============
  const kpiData = [
    { divisionId: "div-motor", name: "Combined Ratio", value2023: "102.6%", value2024: "94.2%", target2025: "~95%", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "div-motor", name: "Motor Premiums (9M25)", value2023: `${cs()}3,165m`, value2024: `${cs()}3,301m`, target2025: `${cs()}4,900m (2027)`, unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-motor", name: "MTPL Premiums", value2023: `${cs()}2,350m`, value2024: `${cs()}2,438m`, target2025: "+4.2% CAGR", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-motor", name: "Motor Other Damage", value2023: `${cs()}815m`, value2024: `${cs()}863m`, target2025: "+6.1% YoY", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-motor", name: "Loss Ratio (Motor)", value2023: "80.4%", value2024: "71.0%", target2025: "<70%", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "div-motor", name: "Telematics Insured Vehicles", value2023: ">9M", value2024: ">10M", target2025: "Scale-up", unit: "vehicles", trend: "up", status: "on-track" },
    { divisionId: "div-motor", name: "MTPL Retention", value2023: "~83%", value2024: "~84%", target2025: ">85%", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "div-nonmotor", name: "Combined Ratio (Non-Motor excl. Health)", value2023: "86.1%", value2024: "94.6%", target2025: "~90% (2027)", unit: "%", trend: "down", status: "at-risk" },
    { divisionId: "div-nonmotor", name: "Non-Motor Premiums (excl. Health)", value2023: `${cs()}2,504m`, value2024: `${cs()}2,560m`, target2025: `${cs()}4,200m (2027)`, unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-nonmotor", name: "Fire/Property Premiums", value2023: `${cs()}1,001m`, value2024: `${cs()}1,018m`, target2025: "+1.7% YoY", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-nonmotor", name: "General TPL Premiums", value2023: `${cs()}522m`, value2024: `${cs()}518m`, target2025: "Stabilize", unit: `${cs()}m`, trend: "stable", status: "on-track" },
    { divisionId: "div-nonmotor", name: "Non-Motor Retention", value2023: "~87%", value2024: "~88%", target2025: ">88%", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "div-health", name: "Health Combined Ratio", value2023: "n/a", value2024: "87.7%", target2025: "<88%", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "div-health", name: "Health Premiums (Group)", value2023: `${cs()}819m`, value2024: `${cs()}923m`, target2025: `${cs()}1,400m (2027)`, unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-health", name: "Health Platform Premiums", value2023: `${cs()}716m`, value2024: `${cs()}844m`, target2025: "+17.8% YoY", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-health", name: "Health Customers", value2023: "~10M", value2024: "~11M", target2025: "Growth", unit: "customers", trend: "up", status: "on-track" },
    { divisionId: "div-health", name: "Santagostino Centers", value2023: "~40", value2024: "~50", target2025: "Expand", unit: "centers", trend: "up", status: "on-track" },
    { divisionId: "div-life", name: "Life Premiums (9M25)", value2023: `${cs()}4,928m`, value2024: `${cs()}5,862m`, target2025: `${cs()}7,400m (2027)`, unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-life", name: "Life Pre-Tax Result", value2023: `${cs()}221m`, value2024: `${cs()}276m`, target2025: "+24.7% YoY", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-life", name: "CSM (Contractual Service Margin)", value2023: `${cs()}2,426m`, value2024: `${cs()}2,619m`, target2025: "+7.9%", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-life", name: "Unit-Linked Premiums", value2023: `${cs()}450m`, value2024: `${cs()}667m`, target2025: "+48.1% YoY", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-life", name: "Pension Fund Premiums", value2023: `${cs()}1,041m`, value2024: `${cs()}1,602m`, target2025: "+53.9% YoY", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-life", name: "Solvency II Ratio (Insurance Group)", value2023: "260%", value2024: "265%", target2025: ">250%", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "div-agency", name: "Agent Channel Life Premiums", value2023: `${cs()}1,078m`, value2024: `${cs()}1,249m`, target2025: "+15.9% YoY", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-agency", name: "Active Agencies", value2023: "2,380", value2024: "2,400+", target2025: "2,450", unit: "agencies", trend: "stable", status: "on-track" },
    { divisionId: "div-agency", name: "Policies per Household", value2023: "2.1", value2024: "2.3", target2025: "3.0 (2027)", unit: "policies", trend: "up", status: "at-risk" },
    { divisionId: "div-agency", name: "Insurance Family Specialists", value2023: "1,500", value2024: "1,800", target2025: "1,800 certified", unit: "specialists", trend: "up", status: "on-track" },
    { divisionId: "div-bancassurance", name: "Distribution Life Premiums", value2023: `${cs()}2,361m`, value2024: `${cs()}2,564m`, target2025: "+8.5% YoY", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-bancassurance", name: "Arca Assicurazioni (Non-Life)", value2023: `${cs()}230m`, value2024: `${cs()}257m`, target2025: "+11.6% YoY", unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-bancassurance", name: "Active Bank Advisors", value2023: "4,200", value2024: "6,800", target2025: "10,000 (2027)", unit: "advisors", trend: "up", status: "at-risk" },
    { divisionId: "div-corporate", name: "Group Solvency II (Consolidated)", value2023: "212%", value2024: "220%", target2025: ">200%", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "div-corporate", name: "Insurance Group Solvency II", value2023: "260%", value2024: "265%", target2025: ">250%", unit: "%", trend: "up", status: "on-track" },
    { divisionId: "div-corporate", name: "Group Net Result (9M25)", value2023: `${cs()}681m`, value2024: `${cs()}1,086m`, target2025: `${cs()}3,800m cumul. (2025-2027)`, unit: `${cs()}m`, trend: "up", status: "on-track" },
    { divisionId: "div-corporate", name: "DORA Compliance", value2023: "35%", value2024: "62%", target2025: "100%", unit: "%", trend: "up", status: "at-risk" },
  ];

  await db.insert(divisionKpis).values(kpiData).onConflictDoNothing();
  console.log("✅ Division KPIs inserted");

  // ============ DIVISION OKRs ============
  // KRs are stored in the canonical shape via `serializeKeyResults` (see
  // server/keyResults.ts) so every row in `division_okrs.key_results` is a
  // JSON object array `[{result, progress, target, unit}, ...]`.
  const okrData = [
    { divisionId: "div-motor", objective: "Achieve industry-leading Motor combined ratio of 92%", keyResults: serializeKeyResults(["Deploy ML pricing to 100% of MTPL portfolio", "Reduce claims frequency 12% via telematics", "Digitalize 80% of motor claims FNOL"]), owner: "Enrico San Pietro", dueDate: "2027-12-31" },
    { divisionId: "div-motor", objective: "Scale telematics leadership to 10M+ connected policies", keyResults: serializeKeyResults(["Deploy next-gen Smart Move device", "Launch UBI pricing for younger demographics", "Achieve 15% claims reduction for connected policyholders"]), owner: "Connected Vehicles ART", dueDate: "2026-12-31" },
    { divisionId: "div-nonmotor", objective: `Capture ${cs()}5B Nat Cat mandatory insurance market`, keyResults: serializeKeyResults(["Launch compliant Nat Cat products for DDL 1182", "Deploy real-time alerting to 100% of property portfolio", "Achieve sub-24h satellite damage assessment"]), owner: "Matteo Laterza", dueDate: "2027-06-30" },
    { divisionId: "div-nonmotor", objective: "Improve Non-Motor combined ratio to 93%", keyResults: serializeKeyResults(["Deploy granular risk maps to all municipalities", "Launch parametric insurance products", "Reduce concentration risk PML by 20%"]), owner: "Product Engineering ART", dueDate: "2027-12-31" },
    { divisionId: "div-health", objective: "Build Italy's #1 integrated health ecosystem", keyResults: serializeKeyResults(["Unify Health Services-Santagostino to 8,000+ providers", "Launch phygital health platform with modular products", "Achieve 50,000 telemedicine consultations/month"]), owner: "Roberto Giay", dueDate: "2026-12-31" },
    { divisionId: "div-life", objective: "Shift to 50% capital-light product mix", keyResults: serializeKeyResults([`Grow unit-linked GWP by ${cs()}500M`, "Launch PIR-compliant investment products", "Achieve 20% protection attach rate on motor policies"]), owner: "Life Product ART", dueDate: "2027-12-31" },
    { divisionId: "div-agency", objective: "Transform agency network into advisory excellence", keyResults: serializeKeyResults(["Certify 1,800 Insurance Family Specialists", "Deploy CRM with Customer 360° view to all agencies", "Increase policies per household from 2.1 to 3.0"]), owner: "Giacomo Campora", dueDate: "2027-12-31" },
    { divisionId: "div-bancassurance", objective: `Achieve ${cs()}2.5B bancassurance GWP by 2027`, keyResults: serializeKeyResults(["Launch Enterprise Portal platform across Partner branches", `Grow Non-Life bank GWP to ${cs()}1B`, "Enable 10,000 bank advisors for insurance selling"]), owner: "Isabella Fumagalli", dueDate: "2027-12-31" },
    { divisionId: "div-corporate", objective: "Complete DORA and IFRS17 regulatory compliance", keyResults: serializeKeyResults(["Achieve 100% DORA compliance by Jan 2025 deadline", "Deploy IFRS17 reporting across all entities", "Implement enterprise data platform for all divisions"]), owner: "Carlo Cimbri", dueDate: "2025-12-31" },
  ];

  await db.insert(divisionOkrs).values(okrData).onConflictDoNothing();
  console.log("✅ Division OKRs inserted");

  // ============ DIVISION RISKS ============
  const riskData = [
    { divisionId: "div-motor", type: "Regulatory", level: "high", description: "Regulatory review of ML-based pricing models may require additional explainability documentation", mitigation: "Pre-emptive Regulatory engagement and model documentation program" },
    { divisionId: "div-motor", type: "Technology", level: "medium", description: "Telematics device firmware upgrade rollout to 10M devices carries deployment risk", mitigation: "Phased OTA rollout with automatic rollback capability" },
    { divisionId: "div-motor", type: "Competitive", level: "medium", description: "Generali and Allianz deploying similar ML pricing engines", mitigation: "Leverage proprietary telematics data advantage for differentiation" },
    { divisionId: "div-nonmotor", type: "Regulatory", level: "high", description: "Italian Nat Cat mandatory insurance (DDL 1182) timeline may accelerate", mitigation: "Parallel workstream for compliance readiness ahead of deadline" },
    { divisionId: "div-nonmotor", type: "Climate", level: "high", description: "Climate change increasing Nat Cat frequency 3% annually in Italy", mitigation: "Advanced risk mapping and dynamic pricing with climate projections" },
    { divisionId: "div-nonmotor", type: "Data", level: "medium", description: "Satellite imagery costs exceeding budget for damage assessment", mitigation: "Leverage EU Copernicus free satellite data and negotiate volume discounts" },
    { divisionId: "div-health", type: "Integration", level: "high", description: "Health Services-Santagostino provider data reconciliation taking longer than planned", mitigation: "Dedicated data quality team and fuzzy matching algorithms" },
    { divisionId: "div-health", type: "Regulatory", level: "medium", description: "Telemedicine regulatory framework evolving in Italy", mitigation: "Close engagement with Italian medical board and health ministry" },
    { divisionId: "div-life", type: "Market", level: "medium", description: "Interest rate environment impacting traditional life product attractiveness", mitigation: "Accelerate shift to unit-linked and protection products" },
    { divisionId: "div-life", type: "Regulatory", level: "medium", description: "PRIIP KID regulatory requirements evolving, may require product redesign", mitigation: "Automated KID generation system with rapid update capability" },
    { divisionId: "div-agency", type: "Change Management", level: "high", description: "2,400 agencies require comprehensive CRM adoption program", mitigation: "Phased rollout with dedicated change management team and super-user network" },
    { divisionId: "div-agency", type: "Data Quality", level: "medium", description: "Legacy CRM data migration quality issues impacting Customer 360° view", mitigation: "Data cleansing program and progressive enrichment strategy" },
    { divisionId: "div-bancassurance", type: "Integration", level: "high", description: "Partner system integration complexity exceeding estimates", mitigation: "API-first approach with additional integration testing sprints" },
    { divisionId: "div-bancassurance", type: "Regulatory", level: "medium", description: "IDD compliance for bank-sold insurance requires regulatory sign-off", mitigation: "Early Regulatory engagement and parallel compliance documentation" },
    { divisionId: "div-corporate", type: "Regulatory", level: "high", description: "DORA compliance deadline January 2025 with extensive ICT risk requirements", mitigation: "Dedicated DORA program with third-party audit support" },
    { divisionId: "div-corporate", type: "Technology", level: "medium", description: "Legacy system modernization complexity across multiple entities", mitigation: "Incremental modernization with strangler fig pattern" },
  ];

  const existingRisks = await db.select().from(divisionRisks).limit(1);
  if (existingRisks.length === 0) {
    await db.insert(divisionRisks).values(riskData);
    console.log("✅ Division risks inserted");
  } else {
    console.log("⏭️ Division risks already exist, skipping");
  }

  // ============ MAP BU NAMES TO DIVISION IDs ============
  const buToDivision: Record<string, string> = {
    'Motor Insurance': 'div-motor',
    'Non-Motor Insurance': 'div-nonmotor',
    'Health Insurance': 'div-health',
    'Life Insurance': 'div-life',
    'Agency Network': 'div-agency',
    'Distribution': 'div-bancassurance',
    'Climate Change': 'div-climate',
  };

  // ============ 18 PROJECTS ============
  for (const proj of safeProjects) {
    const divId = buToDivision[proj.bu] || 'div-corporate';
    
    await db.insert(projects).values({
      id: proj.id,
      name: proj.name,
      description: proj.description,
      status: proj.status,
      divisionId: divId,
      priority: proj.priority,
      startDate: new Date(proj.startDate),
      endDate: new Date(proj.targetEndDate),
      artName: proj.artName,
      portfolioTheme: proj.portfolioTheme,
      safeStage: proj.safeStage,
      currentPi: String(proj.currentPI),
      totalPis: String(proj.totalPIs),
      velocity: String(proj.velocity),
      predictability: String(proj.burndownHealth),
      flowEfficiency: String(proj.qualityScore),
      budgetSpent: String(proj.financials.spent / 1000000),
      budgetTotal: String(proj.financials.budget / 1000000),
      budgetUnit: `${cs()}m`,
      okrObjective: proj.aiRecommendations[0] || "",
      okrKeyResult: proj.vroInsights[0] || "",
      aiRecommendation: proj.aiRecommendations.join("; "),
      timelineElapsed: proj.currentPI,
      timelineTotal: proj.totalPIs,
    }).onConflictDoNothing();

    // ============ FEATURES per project ============
    for (const feat of proj.features) {
      await db.insert(features).values({
        id: feat.id,
        projectId: proj.id,
        name: feat.title,
        description: feat.description,
        status: feat.status,
        priority: feat.wsjfScore > 28 ? "critical" : feat.wsjfScore > 24 ? "high" : "medium",
        targetPi: String(feat.targetPI),
        acceptanceCriteria: JSON.stringify(feat.acceptanceCriteria),
        wsjfScore: String(feat.wsjfScore),
      }).onConflictDoNothing();

      // ============ STORIES per feature ============
      for (const story of feat.stories) {
        await db.insert(stories).values({
          id: story.id,
          featureId: feat.id,
          projectId: proj.id,
          name: story.title,
          description: story.description,
          status: story.status,
          storyPoints: String(story.storyPoints),
          sprint: String(story.sprint),
          assignedTeam: story.assignedTeam,
          acceptanceCriteria: JSON.stringify(story.acceptanceCriteria),
        }).onConflictDoNothing();

        // ============ TASKS per story ============
        for (const task of story.tasks) {
          await db.insert(tasks).values({
            id: task.id,
            storyId: story.id,
            featureId: feat.id,
            projectId: proj.id,
            name: task.title,
            description: task.description,
            status: task.status,
            effortHours: String(task.estimatedHours),
            assignee: task.assignee,
            priority: task.priority,
          }).onConflictDoNothing();
        }
      }
    }

    // ============ RESOURCES per project ============
    for (const res of proj.resources) {
      await db.insert(resources).values({
        id: res.id,
        projectId: proj.id,
        name: res.name,
        role: res.role,
        allocation: String(res.allocation),
        team: res.team,
        costRate: String(res.costRate),
      }).onConflictDoNothing();
    }

    // ============ MILESTONES per project ============
    for (const ms of proj.milestones) {
      await db.insert(milestones).values({
        id: ms.id,
        projectId: proj.id,
        name: ms.name,
        targetDate: new Date(ms.targetDate),
        status: ms.status,
        deliverables: JSON.stringify(ms.deliverables),
        piNumber: String(ms.piNumber),
      }).onConflictDoNothing();
    }

    // ============ DEPENDENCIES per project ============
    for (const dep of proj.dependencies) {
      await db.insert(dependencies).values({
        id: dep.id,
        projectId: dep.sourceProjectId,
        name: dep.description,
        dependencyType: dep.type,
        status: dep.health,
        description: dep.description,
        targetProjectId: dep.targetProjectId,
        impactIfDelayed: dep.impactIfDelayed,
      }).onConflictDoNothing();
    }
  }
  console.log("✅ 18 projects with features/stories/tasks/resources/milestones/dependencies inserted");

  // ============ INTERVENTIONS - 7 AGENTS, UNIQUE DATA PER AGENT ============
  // Schema: type, severity, title, description, projectId, projectName, confidence, suggestedAction, impact, status, agentSource
  const interventionData = [
    // GOVERNANCE AGENT
    { type: "quality", severity: "high", title: "Regulatory ML Pricing Compliance Review", description: "Reviewing ML model explainability documentation for Regulatory regulatory submission. Model transparency requirements for algorithmic pricing under Regulation 40/2018.", projectId: "proj-motor-pricing", projectName: "AI/ML Motor Pricing Engine", confidence: "0.88", suggestedAction: "Prepare Regulatory model explainability documentation in parallel with development", impact: "Avoid 3-month regulatory delay on ML pricing go-live", status: "pending", agentSource: "governance" },
    { type: "quality", severity: "critical", title: "DDL 1182 Nat Cat Mandatory Insurance Readiness", description: "Italian parliament DDL 1182 mandating natural catastrophe insurance coverage. Compliance program initiated for product filing, pricing, and distribution readiness.", projectId: "proj-nonmotor-natcat", projectName: "Nat Cat Claims Settlement Model", confidence: "0.92", suggestedAction: "Accelerate Nat Cat product filing and distribution readiness ahead of regulatory deadline", impact: `Capture ${cs()}5B mandatory insurance market opportunity`, status: "pending", agentSource: "governance" },
    { type: "quality", severity: "high", title: "IDD Distribution Distribution Compliance", description: "Insurance Distribution Directive compliance review for bank-sold insurance products. Suitability requirements, conflict of interest management, and documentation standards.", projectId: "proj-banca-uniport", projectName: "Enterprise Portal Distribution Platform", confidence: "0.85", suggestedAction: "Engage Regulatory early on IDD compliance for bank-sold products", impact: "Prevent regulatory delay on bancassurance product launch", status: "pending", agentSource: "governance" },
    { type: "quality", severity: "medium", title: "GDPR Health Data Processing Authorization", description: "Data Protection Impact Assessment completed for phygital health platform. Consent management, data minimization, and cross-entity data sharing protocols approved by DPO.", projectId: "proj-health-phygital", projectName: "Phygital Health Platform", confidence: "0.95", suggestedAction: "Implement approved GDPR consent management protocols in health platform", impact: "Enable compliant cross-entity health data sharing", status: "approved", agentSource: "governance" },
    { type: "quality", severity: "medium", title: "PRIIP KID Regulatory Filing", description: "Filing PRIIP Key Information Documents for new unit-linked product range. Performance scenario calculations and cost disclosure under EU PRIIP regulation.", projectId: "proj-life-capitallight", projectName: "Capital-Light Product Suite", confidence: "0.82", suggestedAction: "Automate PRIIP KID generation for rapid product updates", impact: "Save 2,000+ hours annually in regulatory compliance", status: "pending", agentSource: "governance" },
    { type: "budget", severity: "medium", title: "Board Approval - CRM Investment Case", description: `Board approved ${cs()}12.8M revised budget for agency CRM modernization including Customer 360° view. ROI of ${cs()}55M validated by external consultants.`, projectId: "proj-agency-crm", projectName: "Agency CRM Modernization", confidence: "0.98", suggestedAction: "Proceed with approved budget and ROI tracking framework", impact: `Enable ${cs()}55M ROI from agency productivity improvement`, status: "approved", agentSource: "governance" },
    // TMO AGENT
    { type: "dependency", severity: "high", title: "Cross-ART Dependency: Motor Pricing ↔ Telematics", description: "Facilitating dependency resolution between Motor Pricing ART and Connected Vehicles ART. Telematics driving scores pipeline is critical path for ML pricing model deployment.", projectId: "proj-motor-pricing", projectName: "AI/ML Motor Pricing Engine", confidence: "0.84", suggestedAction: "Establish daily standups between Motor Pricing and Connected Vehicles ARTs", impact: "Prevent 3-month delay in ML pricing deployment", status: "pending", agentSource: "tmo" },
    { type: "timeline", severity: "medium", title: "Nat Cat Program PI Planning Facilitation", description: "PI 5 planning facilitated for Catastrophe Management ART. 118 story points committed across 4 teams. Key focus: satellite imagery integration and reinsurance automation.", projectId: "proj-nonmotor-natcat", projectName: "Nat Cat Claims Settlement Model", confidence: "0.90", suggestedAction: "Monitor PI 5 execution against committed story points", impact: "Ensure satellite imagery integration on schedule", status: "approved", agentSource: "tmo" },
    { type: "dependency", severity: "high", title: "Health Services-Santagostino Integration Steering", description: `Monthly steering committee for health entity integration. Provider deduplication at 82%, fee schedule harmonization requires executive alignment. Budget variance +${cs()}300K flagged.`, projectId: "proj-health-integration", projectName: "Health Services-Santagostino Integration", confidence: "0.78", suggestedAction: "Escalate fee schedule harmonization to executive committee by Oct 15", impact: "Unblock provider network unification milestone", status: "pending", agentSource: "tmo" },
    { type: "timeline", severity: "high", title: "Agency Transformation Roadmap Update", description: "Updating 18-month agency transformation roadmap. CRM, Specialist Program, and Capacity Planning tools sequenced for optimal change absorption. 2,400 agencies in scope.", projectId: "proj-agency-crm", projectName: "Agency CRM Modernization", confidence: "0.86", suggestedAction: "Sequence CRM rollout with specialist certification milestones", impact: "Maximize adoption across 2,400 agencies", status: "pending", agentSource: "tmo" },
    { type: "dependency", severity: "high", title: "Partner Integration Program Coordination", description: "Coordinating cross-functional program between Enterprise IT, Partner IT, and vendor teams. 45 API endpoints deployed. Integration testing sprint scheduled for PI 5.", projectId: "proj-banca-uniport", projectName: "Enterprise Portal Distribution Platform", confidence: "0.80", suggestedAction: "Confirm Partner IT 3 FTE allocation for joint integration testing", impact: "Ensure Partner go-live by Q1 2026", status: "pending", agentSource: "tmo" },
    { type: "dependency", severity: "medium", title: "Cross-Sell Program Alignment", description: "Aligned protection bundling initiative with agency CRM and bancassurance platform teams. Unified customer view required before bundle recommendations can be deployed.", projectId: "proj-life-protection", projectName: "Protection Bundling Platform", confidence: "0.88", suggestedAction: "Ensure Customer 360° view prerequisite met before bundle launch", impact: "Enable 20% protection attach rate on motor policies", status: "approved", agentSource: "tmo" },
    // FINOPS AGENT
    { type: "budget", severity: "medium", title: "Motor Pricing Budget Review Q3", description: `Q3 budget review: ${cs()}5.8M spent of ${cs()}12M budget (48%). Forecast revised to ${cs()}12.5M (+4%) due to additional ML infrastructure costs. ROI projection ${cs()}65M maintained at 75% confidence.`, projectId: "proj-motor-pricing", projectName: "AI/ML Motor Pricing Engine", confidence: "0.90", suggestedAction: `Approve ${cs()}500K contingency drawdown for ML infrastructure`, impact: `Maintain ROI projection of ${cs()}65M`, status: "approved", agentSource: "finops" },
    { type: "budget", severity: "high", title: "Nat Cat Budget Variance Alert", description: `Budget variance alert: Satellite imagery vendor costs ${cs()}800K over original estimate. Total forecast ${cs()}15.8M vs ${cs()}15M budget (+5.3%). Recommending contingency drawdown and vendor renegotiation.`, projectId: "proj-nonmotor-natcat", projectName: "Nat Cat Claims Settlement Model", confidence: "0.85", suggestedAction: "Negotiate volume discount with satellite imagery vendor and leverage free EU Copernicus data", impact: `Reduce budget overrun from ${cs()}800K to ${cs()}300K`, status: "pending", agentSource: "finops" },
    { type: "budget", severity: "medium", title: "Health Platform ROI Tracking", description: `Phygital health platform: ${cs()}3.2M spent of ${cs()}8M budget (40%). Health Services integration driving 35% claims cost reduction in pilot. Full-year ROI projection ${cs()}28M at 82% confidence.`, projectId: "proj-health-phygital", projectName: "Phygital Health Platform", confidence: "0.82", suggestedAction: "Expand Health Services integration pilot to full portfolio", impact: `Realize ${cs()}28M ROI through claims cost reduction`, status: "pending", agentSource: "finops" },
    { type: "budget", severity: "high", title: "Distribution Platform Capital Allocation", description: `Enterprise Portal platform: ${cs()}6.8M spent of ${cs()}15M budget (45%). ${cs()}500K budget increase requested for IDD compliance module. Strategic ROI ${cs()}70M validated - highest ROI project in portfolio.`, projectId: "proj-banca-uniport", projectName: "Enterprise Portal Distribution Platform", confidence: "0.78", suggestedAction: `Approve ${cs()}500K budget increase for IDD compliance - protected by ${cs()}70M ROI`, impact: "Enable full regulatory compliance for bank distribution", status: "pending", agentSource: "finops" },
    { type: "budget", severity: "medium", title: "CRM Cost Optimization Review", description: `CRM budget review: ${cs()}5.5M spent of ${cs()}12M. Data migration costs ${cs()}800K over plan. Recommended Salesforce license optimization saving ${cs()}200K/year. Revised forecast ${cs()}12.8M.`, projectId: "proj-agency-crm", projectName: "Agency CRM Modernization", confidence: "0.88", suggestedAction: `Implement Salesforce license optimization for ${cs()}200K/year savings`, impact: "Offset data migration overrun", status: "approved", agentSource: "finops" },
    { type: "budget", severity: "medium", title: "Savings Platform NPV Analysis", description: `Investment & Savings platform NPV analysis: ${cs()}25M projected ROI with 20-month payback. Model portfolio engine development on budget. PIR compliance adding ${cs()}200K unplanned cost.`, projectId: "proj-life-savings", projectName: "Investment & Savings Product Enlargement", confidence: "0.76", suggestedAction: "Accept PIR compliance cost - regulatory requirement with strong market demand", impact: `Capture ${cs()}500M PIR asset opportunity`, status: "pending", agentSource: "finops" },
    // OCM AGENT
    { type: "resource", severity: "high", title: "Agency CRM Change Readiness Assessment", description: "Change readiness survey across 2,400 agencies: 62% awareness, 45% understanding, 28% commitment. Super-user network of 120 agents identified. Training program for Q4 launch.", projectId: "proj-agency-crm", projectName: "Agency CRM Modernization", confidence: "0.84", suggestedAction: "Launch intensive change management campaign to increase commitment from 28% to 60%", impact: "Ensure CRM adoption across agency network", status: "pending", agentSource: "ocm" },
    { type: "resource", severity: "medium", title: "Insurance Family Specialist Certification", description: "450 specialists enrolled, 180 completed Module 1 (Insurance Needs Analysis). Regulatory CPD tracking integrated. Target: 1,800 certified by Dec 2025. Satisfaction score 4.6/5.", projectId: "proj-agency-specialist", projectName: "Insurance Family Specialist Program", confidence: "0.90", suggestedAction: "Maintain enrollment momentum with gamification and leaderboards", impact: "Certify 1,800 specialists for 40% higher cross-sell rates", status: "pending", agentSource: "ocm" },
    { type: "resource", severity: "high", title: "Bank Advisor Insurance Training Program", description: "Training 10,000 Partner bank advisors on insurance product sales. Currently 2,800 trained (28%). Simplified product range reduces training time by 60%. IDD compliance module mandatory.", projectId: "proj-banca-nonlife", projectName: "Non-Life Distribution Expansion", confidence: "0.78", suggestedAction: "Deploy e-learning modules for remote bank advisor training at scale", impact: "Enable 10,000 advisors to sell insurance products", status: "pending", agentSource: "ocm" },
    { type: "resource", severity: "medium", title: "Telemedicine Provider Onboarding", description: "Onboarding physicians to telemedicine platform. 120 doctors active, target 500 by Q4. Training covers video consultation protocols, e-prescription, and patient data handling.", projectId: "proj-health-virtual", projectName: "Virtual Care & Telemedicine", confidence: "0.82", suggestedAction: "Offer incentive program for early-adopter physicians", impact: "Achieve 500 active telemedicine providers by Q4", status: "pending", agentSource: "ocm" },
    { type: "resource", severity: "high", title: "DORA ICT Risk Management Training", description: "DORA compliance training for IT staff and management. 680 of 1,200 employees completed mandatory ICT risk modules. Third-party risk management training launching Q4.", projectId: "proj-motor-claims", projectName: "Motor Claims Digitalization", confidence: "0.86", suggestedAction: "Mandate completion of ICT risk modules by Q4 deadline", impact: "Achieve 100% DORA compliance training completion", status: "pending", agentSource: "ocm" },
    { type: "resource", severity: "medium", title: "Nat Cat Response Protocol Training", description: "Trained 800 claims handlers on new Nat Cat response protocols. Includes satellite imagery interpretation, proactive policyholder outreach, and expedited settlement procedures.", projectId: "proj-nonmotor-natcat", projectName: "Nat Cat Claims Settlement Model", confidence: "0.92", suggestedAction: "Conduct quarterly simulation exercises to maintain readiness", impact: "Ensure rapid response to Nat Cat events", status: "approved", agentSource: "ocm" },
    // OKR AGENT
    { type: "quality", severity: "medium", title: "OKR: Motor Combined Ratio → 92%", description: "Q3 tracking: Motor combined ratio at 93.1% (target 92.0%). ML pricing deployment at 46% of portfolio. Telematics-based pricing showing 3pt improvement in pilot.", projectId: "proj-motor-pricing", projectName: "AI/ML Motor Pricing Engine", confidence: "0.80", suggestedAction: "Accelerate ML pricing rollout to remaining 54% of portfolio", impact: "Achieve 92% combined ratio target by 2027", status: "pending", agentSource: "okr" },
    { type: "quality", severity: "high", title: "OKR: Nat Cat Market Readiness", description: "Nat Cat product readiness at 68%. Risk maps covering 71% of Italian municipalities. Regulatory filing draft at 85%. DDL 1182 compliance timeline tracking.", projectId: "proj-nonmotor-natcat", projectName: "Nat Cat Claims Settlement Model", confidence: "0.75", suggestedAction: "Prioritize remaining 29% municipality risk map coverage", impact: "Capture first-mover advantage in mandatory Nat Cat market", status: "pending", agentSource: "okr" },
    { type: "quality", severity: "medium", title: "OKR: Health Ecosystem Leadership", description: "Provider network at 6,200 of 8,000 target (78%). Telemedicine consultations at 12,000/month of 50,000 target (24%). Modular products in beta.", projectId: "proj-health-phygital", projectName: "Phygital Health Platform", confidence: "0.78", suggestedAction: "Focus on telemedicine volume growth - currently at 24% of target", impact: "Build Italy's #1 integrated health ecosystem", status: "pending", agentSource: "okr" },
    { type: "quality", severity: "medium", title: "OKR: Capital-Light Product Mix → 50%", description: `Capital-light mix at 38% of 50% target. Unit-linked GWP growth +${cs()}180M YTD of ${cs()}500M target. 22 funds configured for platform launch.`, projectId: "proj-life-capitallight", projectName: "Capital-Light Product Suite", confidence: "0.82", suggestedAction: "Accelerate unit-linked fund range expansion to attract investment flows", impact: "Reduce Solvency II capital requirement by 15%", status: "pending", agentSource: "okr" },
    { type: "quality", severity: "high", title: "OKR: Distribution Excellence", description: "Policies per household at 2.3 of 3.0 target. CRM deployment at 35% of agencies. 450 specialists in training of 1,800 target. Agent NPS improved to 48 (target 55).", projectId: "proj-agency-crm", projectName: "Agency CRM Modernization", confidence: "0.76", suggestedAction: "Correlate CRM deployment with cross-sell metrics to demonstrate value", impact: "Increase policies per household from 2.3 to 3.0", status: "pending", agentSource: "okr" },
    { type: "quality", severity: "medium", title: `OKR: Distribution ${cs()}2.5B GWP`, description: `Distribution GWP at ${cs()}1.72B of ${cs()}2.5B target (69%). Non-Life bank GWP at ${cs()}620M of ${cs()}1B target (62%). Active advisors at 6,800 of 10,000 target.`, projectId: "proj-banca-uniport", projectName: "Enterprise Portal Distribution Platform", confidence: "0.80", suggestedAction: "Prioritize bank advisor activation to close advisor gap", impact: `Achieve ${cs()}2.5B bancassurance GWP target`, status: "pending", agentSource: "okr" },
    // PLANNING AGENT
    { type: "resource", severity: "high", title: "Motor Pricing ART Resource Rebalancing", description: "ML architect Chiara Romano at 80% allocation split between Motor Pricing and Nat Cat. Recommending dedicated allocation to Motor for PI 4. 1 additional ML engineer requested.", projectId: "proj-motor-pricing", projectName: "AI/ML Motor Pricing Engine", confidence: "0.86", suggestedAction: "Dedicate Chiara Romano 100% to Motor Pricing for PI 4 and hire ML engineer", impact: "Prevent ML model delivery delay", status: "pending", agentSource: "planning" },
    { type: "resource", severity: "medium", title: "Nat Cat PI 5 Capacity Planning", description: "PI 5 capacity: 7.5 FTE available, 118 story points planned. Satellite imagery specialist contractor approved. Remote sensing team augmented with 2 data scientists.", projectId: "proj-nonmotor-natcat", projectName: "Nat Cat Claims Settlement Model", confidence: "0.90", suggestedAction: "Onboard satellite imagery contractor by Oct 1 for PI 5 start", impact: "Enable satellite damage assessment capability", status: "approved", agentSource: "planning" },
    { type: "timeline", severity: "high", title: "Health Integration Critical Path Analysis", description: "Critical path: Provider deduplication (82%) → Fee harmonization → FHIR API → Full integration. Fee harmonization is bottleneck requiring executive decision by Oct 15.", projectId: "proj-health-integration", projectName: "Health Services-Santagostino Integration", confidence: "0.78", suggestedAction: "Escalate fee harmonization decision to executive committee", impact: "Unblock FHIR integration and full platform launch", status: "pending", agentSource: "planning" },
    { type: "timeline", severity: "medium", title: "CRM Multi-Phase Rollout Schedule", description: "Phase 1: 600 agencies by Dec 2025. Phase 2: 1,200 by Mar 2026. Phase 3: Full 2,400 by Jun 2026. Data migration parallel path.", projectId: "proj-agency-crm", projectName: "Agency CRM Modernization", confidence: "0.82", suggestedAction: "Begin Phase 1 pilot with top-performing agencies for reference cases", impact: "Demonstrate value before full network rollout", status: "pending", agentSource: "planning" },
    { type: "timeline", severity: "medium", title: "Partner Integration Sprint Planning", description: "Integration testing sprint planned for PI 5 (Oct-Nov). 6.5 FTE allocated. Partner IT 3 FTE for joint testing. API endpoint coverage: 45 of 52 planned.", projectId: "proj-banca-uniport", projectName: "Enterprise Portal Distribution Platform", confidence: "0.84", suggestedAction: "Complete remaining 7 API endpoints before integration sprint start", impact: "Full API coverage for Partner integration testing", status: "pending", agentSource: "planning" },
    { type: "timeline", severity: "medium", title: "Savings Platform Vendor Timeline", description: "Fund partner onboarding: 8 asset managers in negotiation. NAV feed integration requires 4-week lead time per partner. Parallel onboarding recommended.", projectId: "proj-life-savings", projectName: "Investment & Savings Product Enlargement", confidence: "0.74", suggestedAction: "Parallel-track fund partner onboarding to compress timeline", impact: "Meet Q4 model portfolio launch deadline", status: "pending", agentSource: "planning" },
    // INTEGRATED MANAGEMENT AGENT
    { type: "dependency", severity: "high", title: "Portfolio Synergy: Pricing → Distribution", description: "ML pricing API integration required by both agency CRM and Enterprise Portal bancassurance platform. Coordinating API versioning and SLA requirements across 3 consuming platforms.", projectId: "proj-motor-pricing", projectName: "AI/ML Motor Pricing Engine", confidence: "0.86", suggestedAction: "Establish enterprise API governance for pricing service", impact: "Enable consistent pricing across all distribution channels", status: "pending", agentSource: "integrated_management" },
    { type: "dependency", severity: "high", title: "Cross-Division Nat Cat Response", description: "Nat Cat event impacts Motor (vehicle), Non-Motor (property), and Health (emergency). Coordinating cross-division response protocol, shared alerting, and claims triage.", projectId: "proj-nonmotor-natcat", projectName: "Nat Cat Claims Settlement Model", confidence: "0.82", suggestedAction: "Establish cross-division Nat Cat war room protocol and shared alerting infrastructure", impact: "Reduce Nat Cat response time by 60%", status: "pending", agentSource: "integrated_management" },
    { type: "dependency", severity: "medium", title: "Health-Agency-Banca Channel Integration", description: "Health products distributed through both agency and bancassurance channels. Ensuring consistent product configuration, pricing, and customer experience.", projectId: "proj-health-phygital", projectName: "Phygital Health Platform", confidence: "0.80", suggestedAction: "Implement unified product configuration across all distribution channels", impact: "Consistent health product experience for all customers", status: "pending", agentSource: "integrated_management" },
    { type: "dependency", severity: "high", title: "Enterprise Data Platform Alignment", description: "CRM customer data model alignment with enterprise data platform. Customer ID resolution across Motor, Non-Motor, Life, and Health systems. Golden record for 14M+ customers.", projectId: "proj-agency-crm", projectName: "Agency CRM Modernization", confidence: "0.84", suggestedAction: "Implement enterprise customer master data management (MDM) solution", impact: "Enable true Customer 360° view across all divisions", status: "pending", agentSource: "integrated_management" },
    { type: "timeline", severity: "medium", title: "Strategic Plan 2025-2027 Milestone Tracking", description: `Tracking Stronger|Faster|Better strategic plan milestones. 14 of 22 initiatives on track. ${cs()}3.8B cumulative profit target progress: ${cs()}622M H1 2025. Solvency II at 222%.`, projectId: "proj-banca-uniport", projectName: "Enterprise Portal Distribution Platform", confidence: "0.88", suggestedAction: "Focus on 8 off-track strategic initiatives for Q4 recovery plans", impact: `Achieve ${cs()}3.8B cumulative profit by 2027`, status: "pending", agentSource: "integrated_management" },
    { type: "budget", severity: "medium", title: "Solvency II Capital Optimization Program", description: `Cross-divisional Solvency II optimization: Life capital-light shift + Non-Motor de-risking + Motor loss ratio improvement. Combined SCR impact: -${cs()}200M by 2027.`, projectId: "proj-life-capitallight", projectName: "Capital-Light Product Suite", confidence: "0.82", suggestedAction: "Track combined SCR reduction across all three optimization workstreams", impact: `Release ${cs()}200M in capital for strategic investments`, status: "pending", agentSource: "integrated_management" },
  ];

  for (const intervention of interventionData) {
    await db.insert(interventions).values(intervention).onConflictDoNothing();
  }
  console.log("✅ 42 interventions for 7 agents inserted");

  console.log("\n🎉 Insurance Group database seeding complete!");
  console.log("  - 7 divisions");
  console.log("  - 7 portfolios");
  console.log("  - 22 division KPIs");
  console.log("  - 9 division OKRs");
  console.log("  - 16 division risks");
  console.log("  - 18 projects with full SAFe hierarchy");
  console.log("  - 42 interventions across 7 agents");
  
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
