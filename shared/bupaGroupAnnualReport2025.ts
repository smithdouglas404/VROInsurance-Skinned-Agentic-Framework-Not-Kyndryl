export const BUPA_GROUP_CONFIG_ID = "3fcab2c4-5700-4058-a7ab-1cb1fe6b828f";

export const BUPA_GROUP_ANNUAL_REPORT_2025 = {
  source: {
    title: "Bupa Group Annual Report and Accounts 2025",
    url: "https://www.bupa.com/~/media/files/b/bupa-v5/documents/annual-report-2025/bupa-group-2025-annual-report-and-accounts.pdf",
    period: "FY2025",
  },
  disclosure: "This tenant represents Bupa Group, the parent company. The three market units below are reportable Group businesses. Bupa Global appears within the composite Bupa Global, India and UK market unit; its results are not separately quantified.",
  profileBoundary: "Bupa Group is reported as having no shareholders, with profits reinvested in healthcare. The annual report does not establish a stock ticker or headquarters address, so those profile fields remain blank rather than inferred.",
  parentCompanyFacts: [
    "Bupa was established in 1947.",
    "Bupa reports that it has no shareholders and reinvests profits into healthcare for current and future customers.",
    "Group CEO: Iñaki Ereño. Group CFO: James Lenton.",
  ],
  groupPerformance: [
    {
      label: "Group revenue",
      value: "£18,154m",
      detail: "+11% CER; +7% AER",
      scope: "Bupa Group",
      page: "15",
    },
    {
      label: "Underlying profit",
      value: "£1,009m",
      detail: "+16% CER; +10% AER; non-GAAP measure",
      scope: "Bupa Group",
      page: "15",
    },
    {
      label: "Statutory profit before tax",
      value: "£970m",
      detail: "Reported FY2025",
      scope: "Bupa Group",
      page: "15",
    },
    {
      label: "Net cash from operating activities",
      value: "£1,234m",
      detail: "Reported FY2025",
      scope: "Bupa Group",
      page: "15",
    },
    {
      label: "Customers supported",
      value: "68 million",
      detail: "+11.4% in FY2025",
      scope: "Bupa Group",
      page: "2 and 9",
    },
    {
      label: "Average colleagues",
      value: "106,514",
      detail: "FY2025 average; not a point-in-time headcount",
      scope: "Bupa Group",
      page: "2",
    },
  ],
  reportableMarketUnits: [
    {
      id: "asia-pacific",
      name: "Bupa Asia Pacific",
      markets: "Australia, New Zealand and Hong Kong",
      revenue: "£6,316m",
      revenueGrowth: "+6% CER; +1% AER",
      underlyingProfit: "£463m",
      profitGrowth: "+10% CER; +4% AER",
      customers: "11.0 million",
      page: "2 and 15",
    },
    {
      id: "europe-latin-america",
      name: "Europe and Latin America",
      markets: "Spain, Poland, Türkiye, Chile, Brazil, Mexico and Bupa Global Latin America",
      revenue: "£6,016m",
      revenueGrowth: "+14% CER; +11% AER",
      underlyingProfit: "£457m",
      profitGrowth: "+9% CER; +3% AER",
      customers: "20.0 million",
      page: "2 and 15",
    },
    {
      id: "bupa-global-india-uk",
      name: "Bupa Global, India and UK",
      markets: "United Kingdom, India and Bupa Global",
      revenue: "£5,756m",
      revenueGrowth: "+13% CER; +12% AER",
      underlyingProfit: "£330m",
      profitGrowth: "+42% CER; +45% AER",
      customers: "32.4 million",
      page: "2 and 15",
    },
  ],
  otherBusinesses: {
    name: "Other Businesses",
    revenue: "£10m",
    revenueGrowth: "+11% CER; +11% AER",
    underlyingProfit: "£84m",
    profitGrowth: "−11% CER; −13% AER",
    scope: "Separate Group financial-reporting line; not one of the three named market units.",
    associates: "Associate businesses in Saudi Arabia served 4.4 million customers; the report does not give them a separate revenue or profit total.",
    page: "2 and 15",
  },
  reportedActivities: [
    {
      title: "Customer experience",
      detail: "Delivered 14,800 customer-experience improvements; Group average NPS reached 71.9, up 5.2 points.",
      scope: "Bupa Group",
      page: "10–11",
    },
    {
      title: "Connected Care and digital health",
      detail: "8.7 million customers were connected via Blua digital health.",
      scope: "Bupa Group",
      page: "2",
    },
    {
      title: "Healthcare network expansion",
      detail: "Added four hospitals; by September 2025 opened 50 health clinics, 14 diagnostic/lab services and eight dental centres.",
      scope: "Bupa Group",
      page: "2",
    },
    {
      title: "People and capability",
      detail: "72,430 people participated in the People Pulse; the engagement score was 84, three points above the high-performing benchmark.",
      scope: "Bupa Group",
      page: "19",
    },
    {
      title: "Healthy Cities",
      detail: "Supported over one million people in more than 50 cities across 24 countries. The 2025 programme recorded 31 billion steps, triggering £3 million of investment in nature regeneration.",
      scope: "Bupa Group",
      page: "22",
    },
  ],
  strategy: {
    title: "3x100 strategy",
    scope: "Bupa Group",
    page: "8–9",
    ambitions: [
      "Average NPS of 100",
      "100% complete customer dataset",
      "100 million customers supported",
    ],
    progress: [
      "Average NPS was 71.9 in 2025, up 5.2 points.",
      "Complete customer dataset was 60%, up 1.6 percentage points.",
      "68 million customers were supported, up 11.4%.",
    ],
    strategicFocus: [
      "Improve customer experience.",
      "Strengthen cloud and data capabilities.",
      "Advance the Connected Care model.",
    ],
  },
  combinedMarketUnit: {
    name: "Bupa Global, India and UK",
    scope: "Composite Bupa Group market unit; includes the UK, India and Bupa Global",
    page: "2 and 13",
    metrics: [
      "Revenue: £5,756m; +13% CER and +12% AER.",
      "Underlying profit: £330m; +42% CER and +45% AER.",
      "Customers: 32.4 million.",
    ],
  },
  standaloneBupaGlobal: {
    scope: "Bupa Global international private medical insurance business; qualitative disclosure only",
    page: "15",
    facts: [
      "Revenue increased due to higher average premiums.",
      "Underlying profit reduced as Bupa invested in policy-administration technology to support future growth.",
    ],
    limitation: "The report does not disclose standalone Bupa Global revenue, profit, or customer totals. Do not allocate the composite market-unit figures to Bupa Global or its modeled service lines.",
  },
  sustainability: {
    scope: "Bupa Group",
    pages: "20–23, 35",
    targets: [
      "Provide 25 million more customers with access to affordable and preventive healthcare programmes by 2027.",
      "Support inclusive community projects in 50 cities by 2027.",
      "Reach net zero emissions by 2040.",
      "Restore 75,000 hectares of nature.",
      "Reduce Scope 3 emissions by at least 63% by 2034 from a 2019 baseline; the target is SBTi-validated.",
    ],
    progress: [
      "Scope 1 and 2 market-based emissions were 62% below the 2019 baseline, exceeding the 2025 reduction target of 40%.",
      "Renewable electricity was 96% in 2025, compared with 54% in 2019.",
      "78% of procured technology goods and services spend came from suppliers aligned with Bupa’s Net Zero ambitions, above the 75% target.",
      "Total Scope 1 and 2 market-based emissions were 45.9 ktCO2e, down 11% from 2024.",
      "More than one million people were supported through Healthy Cities in more than 50 cities across 24 countries.",
    ],
    disclosureNote: "The report says it planned to publish its detailed FY2025 GHG emissions report later in 2026 after limited assurance; some Scope 3 value-chain emissions and FY2025 investment temperature-alignment results were not yet disclosed.",
  },
  groupRisks: {
    scope: "Bupa Group principal and emerging risks; not evidence of a Bupa Global-specific incident",
    pages: "26–30",
    concerns: [
      "The outlook deteriorated for geopolitical and economic uncertainty and for government, legal and regulatory change and compliance.",
      "Reputational risk was added as a principal risk.",
      "The report identifies affordability and customer purchasing decisions, cyber and information security, data ownership and governance, and shortages of clinical and digital/data skills as ongoing concerns.",
      "Emerging themes include rising customer expectations, rapid medical and technology advances, trust in AI and data, and increasing climate-risk influence.",
    ],
    responses: [
      "Monitor geopolitical developments and review products and offerings for value, choice, and affordability.",
      "Use customer feedback and tested crisis-response arrangements in reputational-risk management.",
      "Apply Group data-governance policies and Responsible AI principles.",
      "Address clinical and digital/data workforce gaps through market-level activity and Bupa Campus.",
      "Integrate climate risk into Group risk management and continue property-level scenario analysis.",
    ],
  },
} as const;

export function formatBupaAnnualReportContext(configId: string): string {
  if (configId !== BUPA_GROUP_CONFIG_ID) return "";

  const report = BUPA_GROUP_ANNUAL_REPORT_2025;
  return `
REVIEWED SOURCE CONTEXT — ${report.source.title} (${report.source.period})
Source: ${report.source.url}
BOUNDARY RULE: ${report.disclosure}
PARENT COMPANY FACTS: ${report.parentCompanyFacts.join(" ")}

${report.strategy.title.toUpperCase()} — ${report.strategy.scope}, report pp. ${report.strategy.page}
- Ambitions: ${report.strategy.ambitions.join("; ")}.
- FY2025 progress: ${report.strategy.progress.join(" ")}
- Strategic focus: ${report.strategy.strategicFocus.join(" ")}

GROUP FINANCIAL RESULTS — ${report.groupPerformance[0].scope}, FY2025, report p. 15
${report.groupPerformance.map(item => `- ${item.label}: ${item.value} (${item.detail}).`).join("\n")}

REPORTABLE MARKET-UNIT RESULTS — report pp. 2 and 15
${report.reportableMarketUnits.map(unit => `- ${unit.name} (${unit.markets}): revenue ${unit.revenue} (${unit.revenueGrowth}); underlying profit ${unit.underlyingProfit} (${unit.profitGrowth}); customers ${unit.customers}.`).join("\n")}
- ${report.otherBusinesses.name}: revenue ${report.otherBusinesses.revenue} (${report.otherBusinesses.revenueGrowth}); underlying profit ${report.otherBusinesses.underlyingProfit} (${report.otherBusinesses.profitGrowth}). ${report.otherBusinesses.scope} ${report.otherBusinesses.associates}

COMPOSITE MARKET-UNIT RESULTS — ${report.combinedMarketUnit.name}, report pp. ${report.combinedMarketUnit.page}
Scope: ${report.combinedMarketUnit.scope}. These figures do not describe standalone Bupa Global.
${report.combinedMarketUnit.metrics.map(item => `- ${item}`).join("\n")}

STANDALONE BUPA GLOBAL DISCLOSURE — report p. ${report.standaloneBupaGlobal.page}
Scope: ${report.standaloneBupaGlobal.scope}.
${report.standaloneBupaGlobal.facts.map(item => `- ${item}`).join("\n")}
- Limitation: ${report.standaloneBupaGlobal.limitation}

SUSTAINABILITY — ${report.sustainability.scope}, report pp. ${report.sustainability.pages}
- Targets: ${report.sustainability.targets.join(" ")}
- FY2025 progress: ${report.sustainability.progress.join(" ")}
- Disclosure note: ${report.sustainability.disclosureNote}

REPORTED GROUP ACTIVITIES — not a project register
${report.reportedActivities.map(item => `- ${item.title} (${item.scope}, report p. ${item.page}): ${item.detail}`).join("\n")}

GROUP RISK CONTEXT — report pp. ${report.groupRisks.pages}
Scope: ${report.groupRisks.scope}.
- Concerns: ${report.groupRisks.concerns.join(" ")}
- Reported responses: ${report.groupRisks.responses.join(" ")}
`;
}
