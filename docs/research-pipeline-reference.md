# White-Label Research Pipeline — Prompt & Response Format Reference

All 15 extraction calls (4 Perplexity + 11 Grok) that populate the dashboard data model.

---

## Phase 1: Perplexity Web Research (4 parallel calls)

### PX1 — General Company Overview

| Field | Value |
|-------|-------|
| **Function** | `researchWithPerplexity()` |
| **Model** | `sonar` (Perplexity) |
| **Max Tokens** | 4096 |
| **Timeout** | 45s |

**System Prompt:**
> You are a corporate research analyst specializing in deep company analysis. Provide precise, factual information with specific numbers, names, dates, and figures. Do not speculate — only report what you can verify from public sources. Structure your findings clearly with headers.

**User Prompt (abbreviated):**
> Research the company "{companyName}" (website: {url}, industry: {industry}, country: {country}) in depth. Cover ALL of these areas:
> 1. COMPANY OVERVIEW — legal name, founding year, HQ, ticker, market cap, employees
> 2. LEADERSHIP TEAM — CEO, CFO, CRO, other C-suite with full names
> 3. FINANCIAL DATA — revenue, prior year revenue, net income, total assets, ratios
> 4. BUSINESS DIVISIONS — each segment with head, revenue, YoY change
> 5. STRATEGIC PLAN — plan name, period, pillars, transformation projects, M&A
> 6. ESG & SUSTAINABILITY — ESG rating, carbon targets, climate commitments
> 7. REGULATORY & RISK — frameworks, major risks, compliance requirements
> 8. COMPETITORS — top 5-8 direct competitors
> 9. BRAND — primary colors (hex), positioning / tagline

**Response Format:** Free-text structured report with headers. No JSON required.

**Used By:** `baseContext` in all Q1-Q11 Grok calls.

---

### PX2 — Financial / Annual Report Data

| Field | Value |
|-------|-------|
| **Function** | `researchFinancialsWithPerplexity()` |
| **Model** | `sonar` (Perplexity) |
| **Max Tokens** | 4096 |
| **Timeout** | 45s |

**System Prompt:**
> You are a financial analyst specializing in annual report analysis. Extract precise financial figures, investment plans, and transformation budgets from the most recent annual report and investor presentations. Only report verified data with specific numbers. If you cannot find a figure, say "not disclosed" — never guess.

**User Prompt (abbreviated):**
> I need DETAILED FINANCIAL AND OPERATIONAL DATA from the latest annual report of {companyName}:
> 1. SEGMENT/DIVISION FINANCIALS — revenue per segment (current + prior year), operating profit, combined ratio, employees, KPIs
> 2. GROUP P&L HIGHLIGHTS — revenue, operating profit, net income, assets, equity, ROE, solvency ratio
> 3. INVESTMENT & CAPEX — capex, IT spend, major investment projects, digital transformation budget, R&D
> 4. TRANSFORMATION INITIATIVES — named projects with budgets, timelines, tech platforms
> 5. WORKFORCE & OPERATIONS — total employees, breakdown, training investment, efficiency metrics
> 6. OUTLOOK & TARGETS — forward targets for 1-3 years, growth targets, cost reduction targets

**Response Format:** Free-text structured report with exact figures, currency, and year references.

**Used By:** `baseContext` in all Q1-Q11 Grok calls.

---

### PX3 — Transformation Projects & Initiatives

| Field | Value |
|-------|-------|
| **Function** | `researchProjectsWithPerplexity()` |
| **Model** | `sonar` (Perplexity) |
| **Max Tokens** | 4096 |
| **Timeout** | 45s |

**System Prompt:**
> You are a corporate strategy researcher. Find REAL, publicly announced projects, programs, and initiatives that this company is currently undertaking or has recently announced. Search press releases, investor presentations, annual reports, news articles, and corporate blogs. Only report projects you can verify from public sources.

**User Prompt (abbreviated):**
> Find ALL current and recently announced TRANSFORMATION PROJECTS, TECHNOLOGY INITIATIVES, and STRATEGIC PROGRAMS for {companyName}:
> 1. DIGITAL TRANSFORMATION & IT — cloud migration, core system replacements, AI/ML, cybersecurity, portals
> 2. STRATEGIC BUSINESS PROGRAMS — M&A integration, new markets, product launches, partnerships, cost optimization
> 3. REGULATORY & COMPLIANCE — Solvency II, DORA, ESG reporting, CSRD, Basel III
> 4. CUSTOMER & OPERATIONAL — CX transformation, RPA, supply chain, HR transformation
> 5. SUSTAINABILITY & ESG — carbon reduction, sustainable investment, ESG reporting
>
> For EACH project: exact name, description, budget, timeline, division, source, status.
> Also include technology vendor partnerships.

**Response Format:** Free-text list of projects with structured details per project.

**Used By:** Q9 (Tier 1 real projects), `baseContext` in all Grok calls.

---

### PX4 — Governance, OCM & Compliance (18-month freshness)

| Field | Value |
|-------|-------|
| **Function** | `researchGovernanceOcmWithPerplexity()` |
| **Model** | `sonar` (Perplexity) |
| **Max Tokens** | 4096 |
| **Timeout** | 45s |
| **Date Constraint** | Only data after `today - 18 months` |

**System Prompt:**
> You are a corporate governance and organizational change analyst. Find REAL governance frameworks, compliance programs, strategic OKRs, and change management initiatives. Only report information from the last 18 months (after {cutoffDate}). Only report verifiable data from public sources.

**User Prompt (abbreviated):**
> Find GOVERNANCE, COMPLIANCE, OKR/STRATEGY EXECUTION, and ORGANIZATIONAL CHANGE MANAGEMENT data for {companyName}. Only include information after {cutoffDate}:
> 1. GOVERNANCE & COMPLIANCE — board structure, regulatory compliance, audit findings, risk framework, cybersecurity governance
> 2. STRATEGIC OBJECTIVES & OKRs — published strategic goals, investor targets, OKR frameworks, innovation goals
> 3. ORGANIZATIONAL CHANGE MANAGEMENT — restructuring, digital adoption metrics, engagement scores, training programs, change comms
> 4. AUDIT & ACCOUNTABILITY — external auditor, audit opinion, material weaknesses, shareholder activism, ethics hotline

**Response Format:** Free-text structured report with sources and dates per item.

**Used By:** Q10 governance/OKR extraction, Q11 OCM extraction, `baseContext` in all Grok calls.

---

## Phase 2: Grok Extraction (11 calls — Q1-Q7 parallel, Q3 after Q2, Q8 after merge, Q9 sequential, Q10+Q11 parallel)

All Grok calls share this **base context prefix**:

> You are a data formatter. Use ONLY the research data below. Do NOT invent facts.
> {all research data from EDGAR, FMP, D&B, European IR, Website, Perplexity x4}
> DATA PRIORITY: EDGAR > FMP > D&B > European IR > Perplexity > Website
> Company: {companyName}

---

### Q1 — Basic Company Facts

| Field | Value |
|-------|-------|
| **Section Name** | `basics` |
| **Max Tokens** | 2000 |
| **Runs** | Parallel with Q2, Q4-Q7 |

**Prompt:**
> Extract basic company facts. Return JSON: ...

**Expected JSON Response:**
```json
{
  "companyName": "Full legal name",
  "industry": "specific industry",
  "ticker": "stock ticker or null",
  "headquarters": "City, Country",
  "ceo": "full name",
  "cfo": "full name or unknown",
  "cro": "full name or null",
  "employees": 12000,
  "revenue": "€17.4B",
  "currency": "EUR",
  "locale": "it-IT",
  "fiscalYear": "2024",
  "brandColors": {
    "primary": "#003366",
    "secondary": "#0066cc",
    "accent": "#ff6600"
  },
  "confidence": 0.85
}
```

**Saves To:** `companyOverview` table, facts object used throughout pipeline.

---

### Q2 — Business Divisions

| Field | Value |
|-------|-------|
| **Section Name** | `divisions` |
| **Max Tokens** | 4000 |
| **Runs** | Parallel with Q1, Q4-Q7 |

**Prompt:**
> What are the main business divisions/areas/brands of this company? Return JSON: ...

**Expected JSON Response:**
```json
{
  "divisions": [
    {
      "id": "div-slug",
      "name": "Real division or brand name",
      "head": "Leader full name",
      "revenue": "€9.6B",
      "revenueLastYear": "€8.9B",
      "yoyChange": "+7.8%",
      "description": "Brief description under 50 chars",
      "color": "#hex"
    }
  ]
}
```

**Saves To:** `divisions` table, used as input for Q3 and Q9.

---

### Q3 — Division KPIs, OKRs & Risks

| Field | Value |
|-------|-------|
| **Section Name** | `division-kpis` |
| **Max Tokens** | 8000 |
| **Runs** | After Q2 completes (needs division names) |

**Prompt:**
> For these divisions: {divisionNames}
> Return KPIs, OKRs, and risks for each division. Return JSON: ...
> Include 3 KPIs, 1 OKR, and 1 risk per division. Use industry-specific KPIs from the reference data.

**Industry KPI Reference Provided:**
> Insurance: Combined Ratio, Loss Ratio, Expense Ratio, Solvency Ratio, Retention Rate, Claims Frequency, Investment Yield
> Banking: NIM, NPL Ratio, CET1 Capital Ratio, Cost-to-Income Ratio, ROE, Loan Growth Rate
> (+ Telecom, Retail, SaaS, Healthcare, Manufacturing, Energy)

**Expected JSON Response:**
```json
{
  "divisionDetails": [
    {
      "divisionName": "Exact division name",
      "kpis": [
        {
          "name": "Industry KPI",
          "value2023": "",
          "value2024": "",
          "target2025": "",
          "unit": "%",
          "trend": "up",
          "status": "on-track",
          "source": "annual report"
        }
      ],
      "okrs": [
        {
          "objective": "",
          "keyResults": ["KR1", "KR2", "KR3"],
          "owner": "",
          "dueDate": "2025-12-31"
        }
      ],
      "risks": [
        {
          "type": "regulatory",
          "level": "high",
          "description": "Brief risk",
          "mitigation": "Brief action"
        }
      ]
    }
  ]
}
```

**Saves To:** `divisionKpis`, `divisionOkrs`, `divisionRisks` tables.

---

### Q4 — Strategic Plan

| Field | Value |
|-------|-------|
| **Section Name** | `strategy` |
| **Max Tokens** | 3000 |
| **Runs** | Parallel with Q1-Q2, Q5-Q7 |

**Prompt:**
> What is the company's strategic plan? Return JSON: ...

**Expected JSON Response:**
```json
{
  "strategicPlan": {
    "name": "Plan name",
    "period": "2025-2028",
    "pillars": [
      {
        "name": "Pillar name",
        "description": "Brief",
        "targets": ["target1", "target2"]
      }
    ],
    "financialTargets": {
      "revenue": "€20B",
      "profit": "€1.5B",
      "margin": "15%"
    }
  }
}
```

**Saves To:** `strategicThemes` table (each pillar becomes a theme linked to portfolio).

---

### Q5 — Sustainability & ESG

| Field | Value |
|-------|-------|
| **Section Name** | `sustainability` |
| **Max Tokens** | 2000 |
| **Runs** | Parallel with Q1-Q2, Q4, Q6-Q7 |

**Prompt:**
> What are the company's ESG/sustainability metrics? Return JSON: ...

**Expected JSON Response:**
```json
{
  "sustainabilityData": {
    "esgRating": "AA",
    "carbonTargets": ["Net zero by 2040"],
    "climateMetrics": [
      {
        "name": "Carbon Emissions",
        "value": "150K",
        "unit": "tCO2e",
        "target": "100K"
      }
    ]
  }
}
```

**Saves To:** `climateMetrics` table (metrics + carbon targets as separate entries), `alerts` (ESG rating alert).

---

### Q6 — Leadership Insights

| Field | Value |
|-------|-------|
| **Section Name** | `leadership` |
| **Max Tokens** | 3000 |
| **Runs** | Parallel with Q1-Q2, Q4-Q5, Q7 |

**Prompt:**
> Who are the key leaders and what are their strategic priorities? Return JSON: ...

**Expected JSON Response:**
```json
{
  "leadershipInsights": [
    {
      "leader": "Full Name",
      "role": "CEO",
      "quote": "Strategic priority or public statement",
      "inferredOKR": "Drive digital transformation",
      "source": "annual report"
    }
  ]
}
```

**Saves To:** `alerts` table (each insight as an info-level alert with `leadership-insight` metadata type).

---

### Q7 — Clarifying Questions

| Field | Value |
|-------|-------|
| **Section Name** | `questions` |
| **Max Tokens** | 2000 |
| **Runs** | Parallel with Q1-Q2, Q4-Q6 |

**Prompt:**
> What information is missing or uncertain about this company that we should ask the user? Return JSON: ...

**Expected JSON Response:**
```json
{
  "questions": [
    {
      "id": "q1",
      "question": "What is your target IT budget for 2025?",
      "context": "We found €X revenue but no IT spend data",
      "category": "financial"
    }
  ]
}
```

**Saves To:** `ResearchResult.questions` — displayed in wizard Step 4 for user review.

---

### Q8 — Cross-Reference & Data Cleaning

| Field | Value |
|-------|-------|
| **Section Name** | `crossref` |
| **Max Tokens** | 2000 |
| **Runs** | After Q1-Q7 merge (needs assembled data) |

**Prompt:**
> You are given extracted company data. Some division heads are "Not Specified" or "Unknown".
> Cross-reference the leaders list with divisions to assign the correct head to each division.
> Also fill in any missing CFO/CRO if a matching leader exists.
>
> Data: {assembled summary with company, CEO, CFO, divisions, leaders}

**Expected JSON Response:**
```json
{
  "divisionHeads": [
    {
      "divisionName": "exact name",
      "head": "Leader Name or Unknown"
    }
  ],
  "cfo": "name or unknown",
  "cro": "name or null"
}
```

**Saves To:** Updates in-memory `mergedDivisions` array and `facts.cfo`/`facts.cro` before DB writes.

---

### Q9 — Transformation Projects (3-tier generation)

| Field | Value |
|-------|-------|
| **Section Name** | `report-projects` |
| **Max Tokens** | 8000 |
| **Runs** | After Q8 (needs cleaned division names) |

**Prompt (abbreviated):**
> Generate 12-15 transformation projects for {companyName}:
>
> **TIER 1 — REAL PROJECTS** (from Perplexity Projects Research — use EXACT names)
> **TIER 2 — INFERRED** (from annual report, strategic plan pillars, capex, regulatory, M&A)
> **TIER 3 — INDUSTRY-TYPICAL** (fill remaining slots — company-branded names, not generic)
>
> Known divisions: {divisionNames}. Company revenue: {revenue}.
> Rules: Do not require a project for every division or add projects solely to cover one. Use the best-fitting division when available; retain the source tier for inferred and industry-typical projects. Budget proportional to revenue. 2-3 features each. Source field required.

**Expected JSON Response:**
```json
{
  "projects": [
    {
      "name": "Project Name",
      "description": "What this project does (under 80 chars)",
      "budget": "15.5",
      "priority": "critical|high|medium",
      "division": "closest division name",
      "features": ["Feature 1", "Feature 2"],
      "source": "press release / annual report / inferred from strategic plan / industry-typical"
    }
  ]
}
```

**Saves To:** `projects`, `features`, `stories` tables (via `generateProjects()` which enriches with IDs, dates, dependencies, SAFe structure). Also generates `projectFinancials`, `resources`, `milestones`.

---

### Q10 — Governance & Company-Level OKRs

| Field | Value |
|-------|-------|
| **Section Name** | `governance-okr` |
| **Max Tokens** | 8000 |
| **Runs** | Parallel with Q11 (after Q9) |

**Prompt (abbreviated):**
> Extract GOVERNANCE and COMPANY-LEVEL OKR data for {companyName}.
>
> **GOVERNANCE:** Board size, independent directors, committees, compliance frameworks, external auditor, audit opinion, risk framework, 5-8 compliance monitoring items.
>
> **COMPANY OKRs:** 4-6 company-level objectives (not division-level), 2-3 measurable key results each, REAL targets from investor presentations, current + target values with units, C-suite owner per OKR.

**Expected JSON Response:**
```json
{
  "governance": {
    "boardSize": 12,
    "independentDirectors": 8,
    "committees": ["Audit", "Risk", "Remuneration"],
    "complianceFrameworks": ["Solvency II", "DORA", "GDPR"],
    "externalAuditor": "PwC",
    "auditOpinion": "unqualified",
    "riskFramework": "Three Lines of Defense",
    "complianceItems": [
      {
        "name": "DORA Compliance",
        "status": "in-progress",
        "description": "Digital Operational Resilience Act implementation",
        "dueDate": "2025-01-17",
        "agentOwner": "governance"
      }
    ]
  },
  "okrs": [
    {
      "objective": "Achieve 15% ROE by 2025",
      "owner": "CEO Name",
      "priority": "critical",
      "keyResults": [
        {
          "description": "Increase combined ratio efficiency",
          "metricName": "Combined Ratio",
          "currentValue": "94.5",
          "targetValue": "92.0",
          "unit": "%",
          "dataSource": "Annual Report 2024"
        }
      ],
      "fiscalYear": "2025",
      "dataSource": "Strategic Plan"
    }
  ]
}
```

**Saves To:**
- `okrs` + `keyResults` tables (company-level OKRs)
- `alerts` table (compliance framework summary, each compliance item as alert, governance snapshot as JSON metadata)
- `projectMetrics` table (board independence ratio metric, agentOwner=governance)

---

### Q11 — Organizational Change Management (OCM)

| Field | Value |
|-------|-------|
| **Section Name** | `ocm-data` |
| **Max Tokens** | 8000 |
| **Runs** | Parallel with Q10 (after Q9) |

**Prompt (abbreviated):**
> Extract ORGANIZATIONAL CHANGE MANAGEMENT (OCM) data for {companyName}.
> Company: {companyName} ({industry}), {employees} employees.
>
> 1. CHANGE READINESS — "high", "medium", or "low"
> 2. EMPLOYEE ENGAGEMENT — score or rating
> 3. TRAINING PROGRAMS — 3-5 programs with name, scale, budget, status
> 4. ADOPTION METRICS — 4-6 metrics with current/target values
> 5. STAKEHOLDER GROUPS — 4-6 groups with impact, readiness, strategy
> 6. COMMUNICATION PLAN — 4-5 channels with audience, frequency, owner
>
> If specific data isn't available, INFER realistic values based on company size, industry norms, and typical transformation needs. Mark as "inferred from industry benchmarks".

**Expected JSON Response:**
```json
{
  "changeReadiness": "medium",
  "employeeEngagement": "76%",
  "trainingPrograms": [
    {
      "name": "Digital Skills Academy",
      "scale": "5000 employees",
      "budget": "2.5",
      "status": "active"
    }
  ],
  "adoptionMetrics": [
    {
      "name": "Digital Channel Adoption",
      "currentValue": "62",
      "targetValue": "85",
      "unit": "%"
    }
  ],
  "stakeholderGroups": [
    {
      "name": "Senior Leadership",
      "impact": "high",
      "readiness": "high",
      "strategy": "Executive briefings and steering committee"
    }
  ],
  "communicationPlan": [
    {
      "audience": "All Employees",
      "channel": "Town Hall + Intranet",
      "frequency": "Monthly",
      "owner": "CHRO"
    }
  ]
}
```

**Saves To:**
- `projectMetrics` table (each adoption metric, agentOwner=ocm)
- `alerts` table (change readiness alert, OCM snapshot as JSON metadata with full trainingPrograms/stakeholderGroups/communicationPlan)

---

## Phase 3: Programmatic Generation (no AI calls)

These are generated by code functions, not LLM calls:

| Generator | Input | Output Tables |
|-----------|-------|---------------|
| `generateProjects()` | Q9 projects + divisions + currency | `projects`, `features`, `stories` |
| `generatePortfolios()` | divisions + CEO | `portfolios` |
| `generateSafeHierarchy()` | divisions | `valueStreams`, `arts`, `teams` |
| `generateInterventions()` | divisions + industry | `interventions` |
| `generateProjectFinancials()` | projects + currency | `projectFinancials` |
| `generateProjectResources()` | projects | `resources` |
| `generateProjectMilestones()` | projects | `milestones` |
| Industry benchmarks (8 static) | industry | `benchmarks` |
| Project metrics (4 per project) | projects | `projectMetrics` (SPI, CPI, adoption, velocity) |
| Agent memory (4 entries) | all research | `agentMemory` (governance, ocm, okr, finops) |

---

## Call Execution Order

```
Time 0s    ─── Perplexity (4 parallel) ─────────────────────────┐
                PX1: General Overview                            │
                PX2: Financial/Annual Report                     │
                PX3: Projects & Initiatives                      │
                PX4: Governance/OCM (18mo freshness)             │
           ─────────────────────────────────────────────────────┘
Time ~8s   ─── Grok Q1-Q7 (6 parallel) ────────────────────────┐
                Q1: Basics    Q2: Divisions                      │
                Q4: Strategy  Q5: Sustainability                 │
                Q6: Leadership Q7: Questions                     │
           ─────────────────────────────────────────────────────┘
Time ~15s  ─── Q3: Division KPIs (after Q2) ────────────────────
Time ~20s  ─── Q8: Cross-reference (after Q1-Q7 merge) ────────
Time ~25s  ─── Q9: Projects (after Q8) ────────────────────────
Time ~30s  ─── Q10 + Q11 (parallel) ───────────────────────────┐
                Q10: Governance/OKRs                             │
                Q11: OCM Data                                    │
           ─────────────────────────────────────────────────────┘
Time ~35s  ─── Programmatic generators + applyWhiteLabel ───────
```

Total pipeline: ~30-40 seconds depending on API response times.
