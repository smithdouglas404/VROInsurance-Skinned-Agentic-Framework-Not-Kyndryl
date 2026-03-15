import { db } from "./db";
import { 
  whiteLabelConfigs, companyOverview, divisions, divisionKpis, divisionOkrs, divisionRisks,
  projects as projectsTable, features, stories, tasks, dependencies, milestones, resources,
  climateMetrics, enterpriseRiskCategories, enterpriseRisks, benchmarks,
  strategicThemes, valueStreams, arts, teams, epics, alerts,
  projectFinancials, projectMetrics as projectMetricsTable, okrs as okrsTable, keyResults as keyResultsTable
} from "@shared/schema";
import { eq, sql } from "drizzle-orm";
import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic();

export interface ResearchResult {
  companyName: string;
  industry: string;
  ticker?: string;
  headquarters: string;
  ceo: string;
  cfo: string;
  cro?: string;
  employees: number;
  revenue: string;
  currency: string;
  locale: string;
  fiscalYear: string;
  brandColors: {
    primary: string;
    secondary: string;
    accent: string;
  };
  divisions: Array<{
    id: string;
    name: string;
    head: string;
    revenue: string;
    description: string;
    color: string;
  }>;
  strategicPlan: {
    name: string;
    period: string;
    pillars: Array<{ name: string; description: string; targets: string[] }>;
    financialTargets: Record<string, string>;
  };
  sustainabilityData: {
    esgRating?: string;
    carbonTargets?: string[];
    climateMetrics?: Array<{ name: string; value: string; unit: string; target?: string }>;
  };
  projects: Array<{
    id: string;
    name: string;
    description: string;
    divisionId: string;
    status: string;
    priority: string;
    budgetTotal: string;
    budgetUnit: string;
    startDate: string;
    endDate: string;
    dependsOn: string[];
    features: Array<{
      name: string;
      description: string;
      storyPoints: string;
      stories: Array<{ name: string; description: string; storyPoints: string }>;
    }>;
  }>;
  questions: Array<{
    id: string;
    question: string;
    context: string;
    category: string;
  }>;
  dataSources: string[];
  confidence: number;
}

export async function researchCompany(companyName: string): Promise<ResearchResult> {
  const prompt = `You are a corporate research analyst. Research the company "${companyName}" and provide comprehensive data for an enterprise transformation dashboard.

Return a JSON object with this EXACT structure (no markdown, just raw JSON):
{
  "companyName": "Full legal name",
  "industry": "Primary industry",
  "ticker": "Stock ticker if public, or null",
  "headquarters": "City, Country",
  "ceo": "CEO name",
  "cfo": "CFO name",
  "cro": "CRO or Chief Risk Officer name, or null",
  "employees": 50000,
  "revenue": "Revenue figure with currency symbol",
  "currency": "USD/EUR/GBP etc",
  "locale": "en-US or appropriate locale",
  "fiscalYear": "2024-2025",
  "brandColors": {
    "primary": "#hex - main brand color",
    "secondary": "#hex - secondary brand color",
    "accent": "#hex - accent/highlight color"
  },
  "divisions": [
    {
      "id": "div-slug",
      "name": "Division Name",
      "head": "Division Head Name",
      "revenue": "$Xbn",
      "description": "What this division does, key metrics, market position",
      "color": "#hex"
    }
  ],
  "strategicPlan": {
    "name": "Strategic plan name if known, or generate one",
    "period": "2025-2028",
    "pillars": [
      {
        "name": "Strategic Pillar Name",
        "description": "What this pillar focuses on",
        "targets": ["Target 1", "Target 2"]
      }
    ],
    "financialTargets": {
      "revenue": "$Xbn by 2028",
      "profit": "$Xbn",
      "margin": "X%"
    }
  },
  "sustainabilityData": {
    "esgRating": "Rating if known",
    "carbonTargets": ["Net zero by 2050", "50% reduction by 2030"],
    "climateMetrics": [
      { "name": "Scope 1 Emissions", "value": "X", "unit": "tCO2e", "target": "Y" }
    ]
  },
  "projects": [
    ... generate at least 21 realistic transformation projects across the company's divisions with dependencies between them
  ],
  "questions": [
    {
      "id": "q1",
      "question": "What is your specific question?",
      "context": "Why you're asking",
      "category": "strategic|financial|operational|technical"
    }
  ],
  "dataSources": ["List of data sources used"],
  "confidence": 0.85
}

IMPORTANT RULES for generating the 21+ projects:
1. Each project must have a unique id like "proj-[slug]"
2. Each project must reference a valid divisionId from the divisions array
3. Projects must have realistic dependsOn arrays referencing other project ids (at least 40% should have dependencies)
4. Each project must have 2-4 features, each with 2-3 stories
5. Projects should span: digital transformation, regulatory compliance, customer experience, operational efficiency, sustainability, data/AI, risk management
6. Use realistic budget figures in the company's currency
7. Mix statuses: 60% active, 20% at-risk, 10% delayed, 10% completed
8. Generate 3-5 clarifying questions the AI needs answered about the company's specific transformation priorities

Generate divisions that reflect the ACTUAL business structure of ${companyName}. If this is a well-known company, use real division names. If not, generate plausible divisions based on the industry.`;

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 16000,
    messages: [{ role: "user", content: prompt }],
  });

  const responseText = message.content[0].type === "text" ? message.content[0].text : "";
  
  const jsonMatch = responseText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to parse AI research response");
  }
  
  return JSON.parse(jsonMatch[0]) as ResearchResult;
}

export async function analyzeUploadedDocuments(
  companyName: string,
  existingResearch: ResearchResult,
  documentTexts: Array<{ filename: string; text: string }>
): Promise<{ updatedResearch: ResearchResult; newQuestions: Array<{ id: string; question: string; context: string; category: string }> }> {
  const docSummaries = documentTexts.map(d => 
    `--- Document: ${d.filename} ---\n${d.text.substring(0, 8000)}\n`
  ).join("\n");

  const prompt = `You previously researched "${companyName}" and generated initial data. The user has now uploaded additional documents. 

EXISTING RESEARCH (JSON):
${JSON.stringify(existingResearch, null, 2).substring(0, 4000)}

UPLOADED DOCUMENTS:
${docSummaries}

Based on the uploaded documents, update and enhance the research data. Focus on:
1. Correcting any inaccurate information from the initial research
2. Adding specific financial figures, KPIs, and metrics from the documents
3. Updating division/segment data with actual figures
4. Adding or refining strategic plan details
5. Incorporating sustainability/ESG data
6. Making project descriptions more specific to the company

Return a JSON object with:
{
  "updatedResearch": { ... same structure as before but with updated/corrected data ... },
  "newQuestions": [
    { "id": "q-doc-1", "question": "Based on the documents, we need clarity on...", "context": "...", "category": "..." }
  ]
}

Return ONLY valid JSON, no markdown.`;

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 16000,
    messages: [{ role: "user", content: prompt }],
  });

  const responseText = message.content[0].type === "text" ? message.content[0].text : "";
  const jsonMatch = responseText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to parse document analysis response");
  }
  
  return JSON.parse(jsonMatch[0]);
}

export async function applyWhiteLabel(configId: string): Promise<{ success: boolean; summary: string }> {
  const configs = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (configs.length === 0) throw new Error("Config not found");
  
  const config = configs[0];
  const research: ResearchResult = JSON.parse(config.aiResearchData || "{}");

  if (!research.companyName || !research.divisions || research.divisions.length === 0 || !research.projects || research.projects.length === 0) {
    throw new Error("Research data is incomplete. Required: companyName, divisions, and projects.");
  }

  await db.transaction(async (tx) => {
    await tx.delete(dependencies);
    await tx.delete(tasks);
    await tx.delete(stories);
    await tx.delete(features);
    await tx.delete(milestones);
    await tx.delete(resources);
    await tx.delete(projectFinancials);
    await tx.delete(projectMetricsTable);
    await tx.delete(projectsTable);
    await tx.delete(divisionKpis);
    await tx.delete(divisionOkrs);
    await tx.delete(divisionRisks);
    await tx.delete(divisions);
    await tx.delete(companyOverview);
    await tx.delete(climateMetrics);
    await tx.delete(enterpriseRisks);
    await tx.delete(enterpriseRiskCategories);
    await tx.delete(alerts);
    await tx.delete(benchmarks);

  await tx.insert(companyOverview).values({
    companyName: research.companyName,
    employees: research.employees,
    ceo: research.ceo,
    cfo: research.cfo,
    cro: research.cro || null,
    source: `AI Research - ${research.dataSources?.join(", ") || "Public data"}`,
    sustainalyticsRating: research.sustainabilityData?.esgRating || null,
  });

  for (const div of research.divisions) {
    await tx.insert(divisions).values({
      id: div.id,
      name: div.name,
      ceo: div.head,
      description: div.description,
      color: div.color,
    }).onConflictDoNothing();

    await tx.insert(divisionKpis).values({
      divisionId: div.id,
      name: `${div.name} Revenue`,
      value2024: div.revenue,
      target2025: div.revenue,
      unit: config.currency || "USD",
      trend: "up",
      status: "on-track",
    });
  }

  const projectIdMap: Record<string, string> = {};
  
  for (const proj of research.projects) {
    const projectId = proj.id;
    projectIdMap[proj.id] = projectId;
    
    await tx.insert(projectsTable).values({
      id: projectId,
      name: proj.name,
      description: proj.description,
      status: proj.status || "active",
      divisionId: proj.divisionId,
      priority: proj.priority || "medium",
      budgetTotal: proj.budgetTotal,
      budgetUnit: proj.budgetUnit || config.currency || "$m",
      startDate: proj.startDate ? new Date(proj.startDate) : new Date(),
      endDate: proj.endDate ? new Date(proj.endDate) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      aiInsight: `AI-generated project for ${research.companyName} transformation`,
    }).onConflictDoNothing();

    if (proj.features) {
      for (let fi = 0; fi < proj.features.length; fi++) {
        const feat = proj.features[fi];
        const featureId = `${projectId}-feat-${fi + 1}`;
        
        await tx.insert(features).values({
          id: featureId,
          projectId: projectId,
          name: feat.name,
          description: feat.description,
          status: "in-progress",
          storyPoints: feat.storyPoints || "13",
          priority: "high",
        }).onConflictDoNothing();

        if (feat.stories) {
          for (let si = 0; si < feat.stories.length; si++) {
            const story = feat.stories[si];
            const storyId = `${featureId}-story-${si + 1}`;
            
            await tx.insert(stories).values({
              id: storyId,
              featureId: featureId,
              projectId: projectId,
              name: story.name,
              description: story.description,
              status: "in-progress",
              storyPoints: story.storyPoints || "5",
            }).onConflictDoNothing();
          }
        }
      }
    }
  }

  for (const proj of research.projects) {
    if (proj.dependsOn && proj.dependsOn.length > 0) {
      for (const depId of proj.dependsOn) {
        if (projectIdMap[depId]) {
          await tx.insert(dependencies).values({
            projectId: proj.id,
            name: `Depends on ${depId}`,
            dependencyType: "blocks",
            status: "green",
            targetProjectId: projectIdMap[depId],
            description: `${proj.name} depends on completion of ${depId}`,
          }).onConflictDoNothing();
        }
      }
    }
  }

  if (research.sustainabilityData?.climateMetrics) {
    for (const metric of research.sustainabilityData.climateMetrics) {
      await tx.insert(climateMetrics).values({
        category: "operational",
        metricName: metric.name,
        value: parseFloat(metric.value) || 0,
        unit: metric.unit,
        targetValue: metric.target ? parseFloat(metric.target) : null,
        source: `${research.companyName} Sustainability Report`,
      }).onConflictDoNothing();
    }
  }

  const riskCategories = [
    { id: "rc-market", name: "Market Risk", subtitle: "Market volatility and competition", icon: "trending-up", color: "#C8102E" },
    { id: "rc-operational", name: "Operational Risk", subtitle: "Process and systems", icon: "settings", color: "#E65100" },
    { id: "rc-regulatory", name: "Regulatory Risk", subtitle: "Compliance and regulation", icon: "shield", color: "#183A56" },
    { id: "rc-technology", name: "Technology Risk", subtitle: "IT and cyber", icon: "cpu", color: "#7C3AED" },
    { id: "rc-climate", name: "Climate Risk", subtitle: "Environmental and transition", icon: "cloud", color: "#2E7D32" },
  ];

  for (const cat of riskCategories) {
    await tx.insert(enterpriseRiskCategories).values(cat).onConflictDoNothing();
    await tx.insert(enterpriseRisks).values({
      categoryId: cat.id,
      name: `${cat.name} - ${research.companyName}`,
      description: `Enterprise ${cat.name.toLowerCase()} assessment for ${research.companyName}`,
      severity: "medium",
      trend: "stable",
    }).onConflictDoNothing();
  }

  await tx.update(whiteLabelConfigs)
    .set({ 
      status: "applied", 
      appliedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(whiteLabelConfigs.id, configId));
  }); // end transaction

  return {
    success: true,
    summary: `Successfully applied white-label configuration for ${research.companyName}. Created ${research.divisions.length} divisions, ${research.projects.length} projects with features/stories, risk categories, and sustainability metrics.`,
  };
}
