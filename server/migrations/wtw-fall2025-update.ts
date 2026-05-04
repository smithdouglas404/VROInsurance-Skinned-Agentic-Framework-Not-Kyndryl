import { db } from "../db";
import { divisions, divisionKpis, divisionOkrs, divisionRisks, companyOverview, whiteLabelConfigs, okrs, keyResults } from "@shared/schema";
import { eq, and, inArray, isNull } from "drizzle-orm";
import { sql } from "drizzle-orm";

const CFG = "1e6aa80a-cbe0-4b04-86f6-00b7623d085e";

export async function applyWtwFall2025Update(): Promise<{ success: boolean; summary: string }> {
  const changes: string[] = [];

  await db.update(whiteLabelConfigs)
    .set({ employees: 48900 })
    .where(eq(whiteLabelConfigs.id, CFG));
  changes.push("employees: 47000 → 48900 (white_label_configs)");

  await db.update(companyOverview)
    .set({ employees: 48900 })
    .where(eq(companyOverview.configId, CFG));
  changes.push("employees: 47000 → 48900 (company_overview)");

  const strategicPlan = {
    name: "Grow, Simplify and Transform",
    period: "2024-2026",
    pillars: [
      {
        name: "Grow",
        description: "Drive sustainable growth by expanding market presence, diversifying service offerings, and accelerating M&A activity in high-growth sectors"
      },
      {
        name: "Simplify",
        description: "Real estate rationalization, process optimization, and reducing reliance on low-margin assets to improve operational efficiency and margins"
      },
      {
        name: "Transform",
        description: "Technology modernization, AI integration into claims/HR services, digital transformation, and ESG/climate risk consulting capabilities"
      }
    ],
    financialTargets: {
      savingsTarget: "$425M",
      savingsTimeline: "2024-2025",
      revenueTarget: "Over $9B",
      marginTarget: "23%+ adjusted operating margin",
      focusAreas: [
        "Real estate rationalization",
        "Technology modernization",
        "Process optimization",
        "AI-driven specialty brokerage",
        "ESG/Climate risk consulting"
      ]
    },
    ceoPriorities: [
      "Client-Centric Innovation",
      "Growth and Market Expansion",
      "Digital Transformation",
      "Talent Development",
      "Sustainability and Corporate Responsibility",
      "Operational Efficiency",
      "Risk Management Leadership",
      "Strategic Partnerships",
      "Adaptability to Market Change",
      "Stakeholder Engagement"
    ]
  };

  await db.execute(sql`
    UPDATE white_label_configs
    SET strategic_plan = ${JSON.stringify(strategicPlan)}
    WHERE id = ${CFG}
  `);
  changes.push("strategic_plan: 'Grow, Simplify and Transform' with 3 pillars, $425M savings, 10 CEO priorities");

  const groundedFacts = {
    acquisitions: [
      { name: "Newfront", announced: "Dec 2025", completed: "Jan 2026", location: "San Francisco, CA", description: "Technology-enabled specialty broker, top 40 U.S. broker with agentic AI capabilities and 20% CAGR organic revenue growth 2018-2024", rationale: "Accelerate technology strategy, expand into U.S. middle market and high-growth sectors (technology, fintech, life sciences)" },
      { name: "FlowStone Partners", announced: "Dec 2025", completed: "Apr 2026", location: "Chicago, IL", description: "Alternative investment firm specializing in private equity secondaries for individual wealth and institutional clients", rationale: "Enhance Wealth offerings, expand access to private equity and alternative investment solutions" },
      { name: "Cushon", announced: "Dec 2025", completed: "Pending", location: "United Kingdom", description: "UK-based workplace savings and pensions fintech acquired from NatWest Group", rationale: "Strengthen position in UK defined contribution master trust market" },
      { name: "Invoice Cover", announced: "Dec 2025", completed: "Jan 2026", location: "Québec, Canada", description: "Specialist in trade credit insurance", rationale: "Strengthen Willis presence in Canadian trade credit market and regional specialty broking" },
      { name: "Atomos (Stake Investment)", announced: "Oct 2024", completed: "Oct 2024", location: "United Kingdom", description: "UK-based advice-led wealth manager — strategic stake investment", rationale: "Strengthen strategic partner and expand investment capabilities into UK wealth space" },
      { name: "Global Commercial Credit (GCC)", announced: "Apr 2025", completed: "Apr 2025", location: "Michigan, USA", description: "Acquisition includes Profit Guard, expanding WTW political risk business", rationale: "Expand political risk and trade credit capabilities" }
    ],
    divestitures: [
      { name: "TRANZACT", date: "Dec 2024", value: "$632M", description: "Direct-to-consumer insurance distribution business. Will continue providing additional services through 2025" }
    ],
    additionalExecutives: [
      { title: "CTO", name: "Srini Surapaneni", location: "New York, NY", focus: "Grow, Simplify and Transform — Digital Transformation, data management, legacy system modernization" },
      { title: "Global Head of Technology", name: "Eric Latalladi", location: "Raleigh, NC", focus: "Technology operations, regulatory compliance, user experience, InsurTech integration" },
      { title: "Chief Data Strategy", name: "Kate Harb", location: "United Kingdom", focus: "Clear data strategy across all business units — data acquisition, optimization, and Generative AI capabilities" },
      { title: "Global Digital Platforms Leader", name: "Dermot Sargent", location: "Ireland", focus: "Digital platforms, data strategy execution" },
      { title: "Former CISO (Departed)", name: "Zach Kristi", location: "Philadelphia, PA", focus: "Cyber risks and exposure, protecting sensitive client data — no longer with WTW" }
    ],
    keyBusinessChallenges: [
      "Market Volatility — fluctuations impacting investment performance and client returns",
      "Regulatory Changes — evolving regulations requiring complex compliance adjustments",
      "Technological Disruption — InsurTech and FinTech competitive pressure",
      "Talent Acquisition — attracting and retaining skilled professionals",
      "Client Expectations — increasingly sophisticated and demanding personalized services",
      "Sustainability Pressures — ESG integration resource-intensive and complex",
      "Global Economic Conditions — geopolitical tensions and macroeconomic factors",
      "Integration Challenges — M&A cultural and systems integration",
      "Cybersecurity Risks — heightened threats to sensitive client data",
      "Competition — highly competitive advisory and insurance markets"
    ],
    rebranding: "Reintroducing legacy names Willis and Towers Watson to leverage established brand recognition",
    strategicOfferings: [
      "Data and Analytics — data-driven insights for organizational resilience",
      "Software and Technology — actuarial, modeling, and insurance pricing platforms",
      "LifeSight (UK) — multi-employer DC master trust",
      "25+ specialized industry teams (aerospace, construction, financial services, etc.)"
    ]
  };

  await db.execute(sql`
    UPDATE white_label_configs
    SET grounded_facts = ${JSON.stringify(groundedFacts)}
    WHERE id = ${CFG}
  `);
  changes.push("grounded_facts: 6 acquisitions, 1 divestiture, 5 additional executives, 10 business challenges");

  const segmentRows = [
    {
      id: `${CFG}-seg-hwc`,
      name: "Health, Wealth & Career",
      ceo: "Carl Hess",
      description: "Consulting and human capital advisory arm representing 59% of 2024 revenue. Encompasses health benefits, retirement, investment advisory, talent and rewards, and benefits administration.",
      color: "#003366",
      level: "segment" as const,
      parentId: null,
      configId: CFG,
      profit2024: 6450,
      profit2023: 6110,
      changePercent: 5.6
    },
    {
      id: `${CFG}-seg-rb`,
      name: "Risk & Broking",
      ceo: "Adam Garrard",
      description: "Insurance brokerage and risk management segment representing 41% of 2024 revenue. Encompasses corporate risk broking, insurance consulting and technology, reinsurance, and cyber risk.",
      color: "#8B0000",
      level: "segment" as const,
      parentId: null,
      configId: CFG,
      profit2024: 4350,
      profit2023: 4040,
      changePercent: 7.7
    }
  ];

  for (const seg of segmentRows) {
    const existing = await db.select().from(divisions).where(eq(divisions.id, seg.id));
    if (existing.length === 0) {
      await db.insert(divisions).values(seg);
    } else {
      await db.update(divisions).set(seg).where(eq(divisions.id, seg.id));
    }
  }
  changes.push("divisions: added HWC and R&B parent segments");

  const hwcChildren = [`${CFG}-div-0`, `${CFG}-div-1`, `${CFG}-div-2`, `${CFG}-div-5`];
  const rbChildren = [`${CFG}-div-3`, `${CFG}-div-4`, `${CFG}-div-6`, `${CFG}-div-10`];

  await db.update(divisions)
    .set({ parentId: `${CFG}-seg-hwc`, level: "division" })
    .where(and(inArray(divisions.id, hwcChildren), eq(divisions.configId, CFG)));

  await db.update(divisions)
    .set({ parentId: `${CFG}-seg-rb`, level: "division" })
    .where(and(inArray(divisions.id, rbChildren), eq(divisions.configId, CFG)));
  changes.push("divisions: linked 8 children to HWC/R&B parents");

  const kiObjectives = [
    { id: `${CFG}-ki-1`, objective: "KI 1: Advanced Analytics — Leverage data analytics and modeling to provide insurers with risk assessment and underwriting insights, optimizing pricing strategies", priority: "Digital Transformation", owner: "CTO" },
    { id: `${CFG}-ki-2`, objective: "KI 2: Digital Transformation — Invest in technology to modernize insurance processes, improve customer experiences, and streamline operations", priority: "Digital Transformation", owner: "CTO" },
    { id: `${CFG}-ki-3`, objective: "KI 3: Insurance Market Intelligence — Provide clients with comprehensive market intelligence reports covering trends, pricing movements, and emerging risks", priority: "Growth", owner: "CEO" },
    { id: `${CFG}-ki-4`, objective: "KI 4: Product Development and Innovation — Collaborate with insurers to develop innovative products addressing evolving risks such as cyber, climate, and wellness", priority: "Growth", owner: "CEO" },
    { id: `${CFG}-ki-5`, objective: "KI 5: Risk Management Solutions — Deliver tailored risk management solutions helping organizations identify, assess, and mitigate risks", priority: "Operational Excellence", owner: "CRO" },
    { id: `${CFG}-ki-6`, objective: "KI 6: Sustainability and ESG Integration — Support insurers in integrating ESG factors into risk assessment and investment strategies", priority: "Sustainability", owner: "CEO" },
    { id: `${CFG}-ki-7`, objective: "KI 7: Partnerships and Collaborations — Engage in strategic partnerships with technology firms, InsurTechs, and industry organizations", priority: "Growth", owner: "CEO" },
    { id: `${CFG}-ki-8`, objective: "KI 8: Training and Development — Invest in insurance professionals helping them stay updated on regulations, best practices, and emerging trends", priority: "Talent Development", owner: "CHRO" },
    { id: `${CFG}-ki-9`, objective: "KI 9: Claims Optimization — Improve claims management processes utilizing technology to streamline handling and reduce costs", priority: "Operational Excellence", owner: "CTO" },
    { id: `${CFG}-ki-10`, objective: "KI 10: Global Reach and Local Expertise — Combine global insights with local expertise across 140+ countries for effective risk navigation", priority: "Growth", owner: "CEO" }
  ];

  for (const ki of kiObjectives) {
    const existing = await db.select().from(okrs).where(eq(okrs.id, ki.id));
    if (existing.length === 0) {
      await db.insert(okrs).values({
        id: ki.id,
        businessUnitId: null,
        objective: ki.objective,
        strategicPriority: ki.priority,
        owner: ki.owner,
        overallProgress: "0",
        status: "active",
        configId: CFG
      });
    }
  }
  changes.push("okrs: 10 Key Initiatives as company-level OKRs");

  const kiKeyResults: Array<{ id: string; okrId: string; description: string; metricName: string; currentValue: string; targetValue: string; unit: string; progress: string }> = [
    { id: `${CFG}-ki-1-kr-1`, okrId: `${CFG}-ki-1`, description: "Deploy analytics models across 5 major insurance lines", metricName: "Lines Covered", currentValue: "2", targetValue: "5", unit: "lines", progress: "40" },
    { id: `${CFG}-ki-1-kr-2`, okrId: `${CFG}-ki-1`, description: "Achieve 15% improvement in pricing accuracy for partner insurers", metricName: "Pricing Accuracy Improvement", currentValue: "8", targetValue: "15", unit: "%", progress: "53" },
    { id: `${CFG}-ki-1-kr-3`, okrId: `${CFG}-ki-1`, description: "Train 500+ consultants on advanced analytics tooling", metricName: "Consultants Trained", currentValue: "180", targetValue: "500", unit: "people", progress: "36" },
    { id: `${CFG}-ki-2-kr-1`, okrId: `${CFG}-ki-2`, description: "Launch digital platform for policy management across 3 markets", metricName: "Markets Launched", currentValue: "1", targetValue: "3", unit: "markets", progress: "33" },
    { id: `${CFG}-ki-2-kr-2`, okrId: `${CFG}-ki-2`, description: "Reduce claims processing cycle time by 20%", metricName: "Cycle Time Reduction", currentValue: "12", targetValue: "20", unit: "%", progress: "60" },
    { id: `${CFG}-ki-2-kr-3`, okrId: `${CFG}-ki-2`, description: "Migrate 60% of client interactions to digital channels", metricName: "Digital Channel Adoption", currentValue: "35", targetValue: "60", unit: "%", progress: "58" },
    { id: `${CFG}-ki-3-kr-1`, okrId: `${CFG}-ki-3`, description: "Publish quarterly market intelligence reports for 10 major sectors", metricName: "Sectors Covered", currentValue: "6", targetValue: "10", unit: "sectors", progress: "60" },
    { id: `${CFG}-ki-3-kr-2`, okrId: `${CFG}-ki-3`, description: "Grow market intelligence subscription base by 25%", metricName: "Subscription Growth", currentValue: "14", targetValue: "25", unit: "%", progress: "56" },
    { id: `${CFG}-ki-3-kr-3`, okrId: `${CFG}-ki-3`, description: "Integrate real-time data feeds into client dashboards", metricName: "Data Feeds Integrated", currentValue: "3", targetValue: "8", unit: "feeds", progress: "38" },
    { id: `${CFG}-ki-4-kr-1`, okrId: `${CFG}-ki-4`, description: "Launch 5 new insurance products addressing emerging risks", metricName: "Products Launched", currentValue: "2", targetValue: "5", unit: "products", progress: "40" },
    { id: `${CFG}-ki-4-kr-2`, okrId: `${CFG}-ki-4`, description: "Grow cyber insurance product revenue by 30%", metricName: "Cyber Revenue Growth", currentValue: "18", targetValue: "30", unit: "%", progress: "60" },
    { id: `${CFG}-ki-4-kr-3`, okrId: `${CFG}-ki-4`, description: "Develop 3 climate risk-specific solutions", metricName: "Climate Solutions", currentValue: "1", targetValue: "3", unit: "solutions", progress: "33" },
    { id: `${CFG}-ki-5-kr-1`, okrId: `${CFG}-ki-5`, description: "Complete enterprise risk assessments for 200+ clients", metricName: "Assessments Completed", currentValue: "85", targetValue: "200", unit: "clients", progress: "43" },
    { id: `${CFG}-ki-5-kr-2`, okrId: `${CFG}-ki-5`, description: "Achieve 90% client satisfaction on risk advisory engagements", metricName: "Client Satisfaction", currentValue: "86", targetValue: "90", unit: "%", progress: "96" },
    { id: `${CFG}-ki-5-kr-3`, okrId: `${CFG}-ki-5`, description: "Expand risk management tooling to cover 15 risk categories", metricName: "Risk Categories", currentValue: "10", targetValue: "15", unit: "categories", progress: "67" },
    { id: `${CFG}-ki-6-kr-1`, okrId: `${CFG}-ki-6`, description: "Integrate ESG scoring into 100% of investment advisory mandates", metricName: "ESG Integration Rate", currentValue: "72", targetValue: "100", unit: "%", progress: "72" },
    { id: `${CFG}-ki-6-kr-2`, okrId: `${CFG}-ki-6`, description: "Publish annual ESG integration report with measurable outcomes", metricName: "Reports Published", currentValue: "1", targetValue: "1", unit: "report", progress: "100" },
    { id: `${CFG}-ki-6-kr-3`, okrId: `${CFG}-ki-6`, description: "Train 1,000+ professionals on ESG risk assessment frameworks", metricName: "Professionals Trained", currentValue: "420", targetValue: "1000", unit: "people", progress: "42" },
    { id: `${CFG}-ki-7-kr-1`, okrId: `${CFG}-ki-7`, description: "Establish 10 new strategic technology partnerships", metricName: "Partnerships Formed", currentValue: "4", targetValue: "10", unit: "partnerships", progress: "40" },
    { id: `${CFG}-ki-7-kr-2`, okrId: `${CFG}-ki-7`, description: "Co-develop 3 solutions with InsurTech partners", metricName: "Co-developed Solutions", currentValue: "1", targetValue: "3", unit: "solutions", progress: "33" },
    { id: `${CFG}-ki-7-kr-3`, okrId: `${CFG}-ki-7`, description: "Participate in 5 industry consortium initiatives", metricName: "Consortium Participations", currentValue: "3", targetValue: "5", unit: "initiatives", progress: "60" },
    { id: `${CFG}-ki-8-kr-1`, okrId: `${CFG}-ki-8`, description: "Deliver 50,000+ professional development training hours", metricName: "Training Hours", currentValue: "22000", targetValue: "50000", unit: "hours", progress: "44" },
    { id: `${CFG}-ki-8-kr-2`, okrId: `${CFG}-ki-8`, description: "Achieve 95% completion rate on mandatory compliance training", metricName: "Completion Rate", currentValue: "91", targetValue: "95", unit: "%", progress: "96" },
    { id: `${CFG}-ki-8-kr-3`, okrId: `${CFG}-ki-8`, description: "Launch 10 new specialized certification programs", metricName: "Certifications Launched", currentValue: "4", targetValue: "10", unit: "programs", progress: "40" },
    { id: `${CFG}-ki-9-kr-1`, okrId: `${CFG}-ki-9`, description: "Reduce average claims processing cost by 15%", metricName: "Cost Reduction", currentValue: "9", targetValue: "15", unit: "%", progress: "60" },
    { id: `${CFG}-ki-9-kr-2`, okrId: `${CFG}-ki-9`, description: "Deploy AI-assisted claims triage for 3 major lines", metricName: "AI Triage Lines", currentValue: "1", targetValue: "3", unit: "lines", progress: "33" },
    { id: `${CFG}-ki-9-kr-3`, okrId: `${CFG}-ki-9`, description: "Achieve 85% client satisfaction on claims support", metricName: "Claims Satisfaction", currentValue: "80", targetValue: "85", unit: "%", progress: "94" },
    { id: `${CFG}-ki-10-kr-1`, okrId: `${CFG}-ki-10`, description: "Expand local advisory presence to 5 new markets", metricName: "New Markets", currentValue: "2", targetValue: "5", unit: "markets", progress: "40" },
    { id: `${CFG}-ki-10-kr-2`, okrId: `${CFG}-ki-10`, description: "Publish localized regulatory compliance guides for 20 jurisdictions", metricName: "Guides Published", currentValue: "12", targetValue: "20", unit: "guides", progress: "60" },
    { id: `${CFG}-ki-10-kr-3`, okrId: `${CFG}-ki-10`, description: "Maintain 140+ country coverage with dedicated local teams", metricName: "Country Coverage", currentValue: "140", targetValue: "140", unit: "countries", progress: "100" }
  ];

  for (const kr of kiKeyResults) {
    const existing = await db.select().from(keyResults).where(eq(keyResults.id, kr.id));
    if (existing.length === 0) {
      await db.insert(keyResults).values({ ...kr, configId: CFG });
    }
  }
  changes.push("key_results: 30 key results for 10 Key Initiatives");

  const segOkrRows = [
    { divisionId: `${CFG}-seg-hwc`, objective: "Drive HWC segment growth through integrated health, wealth, and career advisory solutions", keyResults: JSON.stringify([{ result: "Achieve 6% organic revenue growth across HWC segment", progress: 0 }, { result: "Launch integrated benefits-retirement-investment advisory platform", progress: 0 }, { result: "Expand LifeSight DC master trust membership by 20%", progress: 0 }]), owner: "Carl Hess", configId: CFG },
    { divisionId: `${CFG}-seg-rb`, objective: "Strengthen R&B market position through technology-enabled broking and specialty risk expansion", keyResults: JSON.stringify([{ result: "Grow specialty lines revenue by 10% through Newfront integration", progress: 0 }, { result: "Expand reinsurance JV placement volumes by 15%", progress: 0 }, { result: "Deploy AI-driven risk assessment across all CRB lines", progress: 0 }]), owner: "Adam Garrard", configId: CFG }
  ];

  for (const okr of segOkrRows) {
    const existing = await db.select().from(divisionOkrs).where(and(eq(divisionOkrs.divisionId, okr.divisionId), eq(divisionOkrs.configId, CFG)));
    if (existing.length === 0) {
      await db.insert(divisionOkrs).values(okr);
    }
  }
  changes.push("division_okrs: 2 OKRs for HWC and R&B segments");

  const segKpiRows = [
    { divisionId: `${CFG}-seg-hwc`, name: "Organic Revenue Growth", value2023: "4.8%", value2024: "5.6%", target2025: "6.0%", unit: "%", trend: "up", status: "on-track", source: "WTW Annual Report 2024", configId: CFG },
    { divisionId: `${CFG}-seg-hwc`, name: "Revenue Share of Total", value2023: "58%", value2024: "59%", target2025: "59%", unit: "%", trend: "stable", status: "on-track", source: "WTW Fall 2025 Overview", configId: CFG },
    { divisionId: `${CFG}-seg-hwc`, name: "Client Retention Rate", value2023: "94%", value2024: "95%", target2025: "96%", unit: "%", trend: "up", status: "on-track", source: "WTW Annual Report 2024", configId: CFG },
    { divisionId: `${CFG}-seg-hwc`, name: "Adjusted Operating Margin", value2023: "21.5%", value2024: "22.8%", target2025: "23.5%", unit: "%", trend: "up", status: "on-track", source: "WTW Annual Report 2024", configId: CFG },
    { divisionId: `${CFG}-seg-rb`, name: "Organic Revenue Growth", value2023: "5.5%", value2024: "7.2%", target2025: "8.0%", unit: "%", trend: "up", status: "on-track", source: "WTW Annual Report 2024", configId: CFG },
    { divisionId: `${CFG}-seg-rb`, name: "Revenue Share of Total", value2023: "42%", value2024: "41%", target2025: "41%", unit: "%", trend: "stable", status: "on-track", source: "WTW Fall 2025 Overview", configId: CFG },
    { divisionId: `${CFG}-seg-rb`, name: "Specialty Lines Penetration", value2023: "32%", value2024: "35%", target2025: "40%", unit: "%", trend: "up", status: "at-risk", source: "WTW Annual Report 2024", configId: CFG },
    { divisionId: `${CFG}-seg-rb`, name: "Digital Placement Rate", value2023: "18%", value2024: "24%", target2025: "35%", unit: "%", trend: "up", status: "at-risk", source: "WTW Fall 2025 Overview", configId: CFG }
  ];

  for (const kpi of segKpiRows) {
    const existing = await db.select().from(divisionKpis).where(and(eq(divisionKpis.divisionId, kpi.divisionId), eq(divisionKpis.name, kpi.name), eq(divisionKpis.configId, CFG)));
    if (existing.length === 0) {
      await db.insert(divisionKpis).values(kpi);
    }
  }
  changes.push("division_kpis: 8 KPIs for HWC and R&B segments");

  const segRiskRows = [
    { divisionId: `${CFG}-seg-hwc`, type: "Talent Retention", level: "high", description: "Competitive skilled advisory professionals market — difficulty attracting and retaining top talent needed to drive innovation", mitigation: "Personalized total rewards leveraging digital platforms, skills-based build strategy, investment in training and development", configId: CFG },
    { divisionId: `${CFG}-seg-hwc`, type: "Regulatory Compliance", level: "medium", description: "Evolving regulations across 140+ countries requiring complex compliance adjustments to consulting and advisory offerings", mitigation: "Dedicated regulatory monitoring teams, AI-powered compliance tracking, proactive engagement with regulatory bodies", configId: CFG },
    { divisionId: `${CFG}-seg-rb`, type: "Technological Disruption", level: "high", description: "Rapid InsurTech and FinTech advancements creating competitive pressure — must constantly innovate to remain relevant", mitigation: "Strategic InsurTech partnerships, Newfront acquisition for agentic AI capabilities, dedicated innovation labs", configId: CFG },
    { divisionId: `${CFG}-seg-rb`, type: "Cybersecurity", level: "high", description: "Heightened cybersecurity threats to sensitive client data with increased digital solutions reliance", mitigation: "Dedicated cyber risk engineering team, zero-trust architecture implementation, regular penetration testing", configId: CFG }
  ];

  for (const risk of segRiskRows) {
    const existing = await db.select().from(divisionRisks).where(and(eq(divisionRisks.divisionId, risk.divisionId), eq(divisionRisks.type, risk.type), eq(divisionRisks.configId, CFG)));
    if (existing.length === 0) {
      await db.insert(divisionRisks).values(risk);
    }
  }
  changes.push("division_risks: 4 risks for HWC and R&B segments");

  return {
    success: true,
    summary: `WTW Fall 2025 update applied:\n${changes.map(c => `  - ${c}`).join("\n")}`
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  applyWtwFall2025Update()
    .then(r => { console.log(r.summary); process.exit(0); })
    .catch(e => { console.error("Migration failed:", e); process.exit(1); });
}
