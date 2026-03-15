# Unipol ETGF — Value Realization Office (VRO) Framework

## Enterprise Transformation Governance Framework | 2025–2027 Strategic Plan "Stronger | Faster | Better"

---

## Table of Contents

1. [Framework Overview](#1-framework-overview)
2. [Agent Lineage](#2-agent-lineage)
3. [Value & Benefits](#3-value--benefits)

---

## 1. Framework Overview

The VRO Framework is an AI-powered, multi-agent governance system that now supports any company via the White-Label Client Onboarding Wizard. Originally built to orchestrate Unipol Assicurazioni's 2025–2027 enterprise transformation, Unipol remains the reference implementation and live demo environment. The framework replaces traditional PMO dashboards with an intelligent, autonomous agent network that monitors, predicts, and acts across transformation portfolios — scaling from Unipol's 21 projects across 7 business divisions to any enterprise willing to onboard.

### Architecture Principles

| Principle | Description |
|---|---|
| **Outcome-Based Governance** | Shift from activity tracking to value realization measurement |
| **Autonomous Agent Network** | 10 specialized AI agents + MCP protocol + 4 integration connectors |
| **SAFe 6.0 Alignment** | Full Portfolio → Value Stream → ART → Team hierarchy |
| **Real-Time Intelligence** | Live database feeds, no static data — all metrics from PostgreSQL |
| **Cross-Agent Collaboration** | A2A (Agent-to-Agent) communication via Model Context Protocol |

### White-Label Capability

The VRO dashboard can be fully re-skinned and deployed for any company using the 6-step onboarding wizard:

| Capability | Detail |
|---|---|
| **Research Fallback Chain** | 7 data sources queried in sequence: EDGAR → D&B → FMP → European IR → Website → Perplexity → Manual Upload |
| **AI Data Extraction** | 14 AI extraction questions automatically generate the full company data model from discovered documents |
| **Multi-Tenant Isolation** | Each onboarded client receives a unique `configId` ensuring complete data segmentation across tenants |
| **SAFe Hierarchy Generation** | Full SAFe structure auto-generated: Epics (with WSJF scoring, hypothesis statements, MVP definitions, cost-benefit analysis), Program Increments, and Sprints |
| **Rich Alert System** | AI-generated alerts with predictions, confidence scores, and configurable notification rules per client |
| **Competitor Benchmarks** | Real competitor benchmarks populated with market share data and financial ratios from public filings |

### Strategic Targets (2025–2027)

| Target | Value |
|---|---|
| Cumulative Group Net Profit | €3.8B |
| Non-Life Premiums by 2027 | €10.6B |
| Combined Ratio Target | 92% |
| Cumulative Dividends | €2.2B |
| Solvency II Ratio | 220% (current) |
| Total Investments | €74.7B |

### Live VRO Dashboard Metrics

| Metric | Current | Target | Unit | Source |
|---|---|---|---|---|
| Strategic ROI | 80 | 85 | % | VRO Analytics |
| Delivery Predictability | 94 | 90 | % | VRO Analytics |
| OKR Achievement | 82 | 80 | % | VRO Analytics |
| Delivery Success Rate | 70 | 85 | % | VRO Analytics |
| Portfolio Velocity | 54 | 55 | pts | VRO Analytics |
| Current ROI | 64 | — | % | VRO Financial Analysis |
| Net Present Value | $36.25M | — | — | 5-year projection |
| Timeline Progress | 69 | — | % | Value Stream Mapping |
| Budget Utilization | 94 | — | % | FinOps Tracking |

### PMO Flow Metrics

| Metric | Current | Target | Unit | Source |
|---|---|---|---|---|
| Cycle Time | 14 | 10 | days | PMO Flow Metrics |
| Flow Efficiency | 82 | 50 | % | Lean/Agile Metrics |
| Throughput | 16 | 25 | items/week | Sprint Analytics |
| WIP Items | 5 | 12 | items | Kanban Board |

---

## 2. Agent Lineage

The ETGF deploys a hierarchical multi-agent system with 10 core governance agents, 2 protocol agents, and 4 integration connectors. Each agent has defined responsibilities, data inputs/outputs, and explicit inter-agent relationships.

### 2.1 Core Governance Agents

```
┌─────────────────────────────────────────────────────────────────────┐
│                    GOVERNANCE GUARDIAN AGENT                        │
│              (Compliance, Risk, Regulatory Oversight)               │
│                     Integrates with: ALL                            │
└────────────────────────────────┬────────────────────────────────────┘
                                 │
         ┌───────────────────────┼───────────────────────┐
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐   ┌──────────────────┐   ┌──────────────────┐
│  OKR Alignment  │   │ Value Realization │   │    FinOps        │
│     Agent       │◄──│      Agent        │──►│  Intelligence    │
│ Strategy Exec.  │   │  Portfolio Gov.   │   │    Agent         │
└────────┬────────┘   └────────┬─────────┘   └────────┬─────────┘
         │                     │                       │
         │            ┌────────┴─────────┐             │
         │            │                  │             │
         ▼            ▼                  ▼             ▼
┌─────────────────┐  ┌────────────┐  ┌──────────────────┐
│   TMO Agent     │  │ PMO Agent  │  │  Planning Agent   │
│ Transformation  │◄─│ WorkFlow   │─►│  Strategic Plan   │
│   Management    │  │ Orchestrate│  │  & Capacity       │
└────────┬────────┘  └──────┬─────┘  └──────────────────┘
         │                  │
         ▼                  ▼
┌─────────────────────────────────────────┐
│          OCM Readiness Agent            │
│   (Change Management & Adoption)        │
│   Integrates with: TMO, PMO, Gov.       │
└─────────────────────────────────────────┘
```

---

#### Agent 1: Value Realization Agent

| Attribute | Detail |
|---|---|
| **Category** | Value Realization |
| **Role** | Orchestrates outcome-based portfolio governance with real-time ROI tracking, NPV analysis, and investment decision support |
| **Responsibilities** | Portfolio investment prioritization & optimization · ROI and NPV calculation with scenario modeling · Budget variance monitoring & forecasting |
| **Data Inputs** | Project financials, Resource costs |
| **Outputs** | Investment recommendations, Budget alerts |
| **Integrates With** | PMO Agent, Governance Agent, OKR Agent |
| **Intervention Count** | Part of integrated management (943 interventions) |

---

#### Agent 2: PMO WorkFlow Orchestrator

| Attribute | Detail |
|---|---|
| **Category** | Project Management |
| **Role** | Implements Lean/Agile PMO with flow metrics, replacing traditional Gantt charts with cycle time, throughput, and WIP analysis |
| **Responsibilities** | Flow metrics management (cycle time, throughput, WIP) · Milestone tracking and critical path analysis · Resource allocation and capacity planning |
| **Data Inputs** | Task data, Resource availability |
| **Outputs** | Flow metrics, Milestone alerts |
| **Integrates With** | TMO Agent, Value Realization Agent, OCM Agent |

---

#### Agent 3: TMO Transformation Agent

| Attribute | Detail |
|---|---|
| **Category** | Transformation |
| **Role** | Manages enterprise transformation initiatives with change impact analysis, adoption tracking, and benefits realization |
| **Responsibilities** | Transformation roadmap orchestration · Change impact assessment and tracking · Benefits realization monitoring |
| **Data Inputs** | Initiative status, Change requests |
| **Outputs** | Impact assessments, Adoption metrics |
| **Integrates With** | OCM Agent, PMO Agent, Governance Agent |
| **Intervention Count** | 1,320 interventions generated |

---

#### Agent 4: FinOps Intelligence Agent

| Attribute | Detail |
|---|---|
| **Category** | Financial Operations |
| **Role** | Provides financial intelligence with cost optimization, budget forecasting, and spend analytics across portfolios |
| **Responsibilities** | Cost optimization recommendations · Budget forecasting and variance analysis · Spend pattern detection and alerts |
| **Data Inputs** | Financial data, Budget allocations |
| **Outputs** | Cost insights, Forecast reports |
| **Integrates With** | Value Realization Agent, Governance Agent, Planning Agent |
| **Intervention Count** | 1,488 interventions generated (highest volume) |

---

#### Agent 5: OKR Alignment Agent

| Attribute | Detail |
|---|---|
| **Category** | Strategy Execution |
| **Role** | Ensures strategic alignment through OKR tracking, cascade management, and goal achievement monitoring |
| **Responsibilities** | OKR cascade and alignment tracking · Key result progress monitoring · Strategic initiative linkage |
| **Data Inputs** | Strategic goals, Initiative outcomes |
| **Outputs** | Alignment scores, Progress alerts |
| **Integrates With** | Governance Agent, Value Realization Agent, TMO Agent |
| **Intervention Count** | 165 interventions generated |

---

#### Agent 6: Governance Guardian Agent

| Attribute | Detail |
|---|---|
| **Category** | Governance |
| **Role** | Ensures compliance, risk management, and governance standards across all transformation activities |
| **Responsibilities** | Regulatory compliance monitoring (IVASS, DORA, IDD, DDL 1182) · Risk assessment and mitigation tracking · Governance checkpoint automation |
| **Data Inputs** | Compliance data, Risk registers |
| **Outputs** | Compliance status, Risk alerts |
| **Integrates With** | ALL agents |
| **Intervention Count** | 175 interventions generated |

---

#### Agent 7: Strategic Planning Agent

| Attribute | Detail |
|---|---|
| **Category** | Planning |
| **Role** | Coordinates strategic planning with scenario modeling, capacity planning, and resource optimization |
| **Responsibilities** | Strategic scenario modeling · Capacity and resource planning · Dependency management |
| **Data Inputs** | Resource data, Strategic inputs |
| **Outputs** | Capacity plans, Scenario analyses |
| **Integrates With** | PMO Agent, FinOps Agent, TMO Agent |
| **Intervention Count** | 637 interventions generated |

---

#### Agent 8: OCM Readiness Agent

| Attribute | Detail |
|---|---|
| **Category** | Change Management |
| **Role** | Manages organizational change readiness, stakeholder engagement, and adoption tracking |
| **Responsibilities** | Change readiness assessment · Stakeholder engagement tracking · Training and adoption monitoring |
| **Data Inputs** | Stakeholder data, Training completion |
| **Outputs** | Readiness scores, Engagement reports |
| **Integrates With** | TMO Agent, PMO Agent, Governance Agent |
| **Intervention Count** | 898 interventions generated |

---

#### Agent 9: Risk Assessment Agent

| Attribute | Detail |
|---|---|
| **Category** | Risk Management |
| **Role** | Identifies, assesses, and monitors risks across the transformation portfolio with probabilistic impact analysis |
| **Responsibilities** | Risk identification and scoring · Mitigation strategy tracking · Cross-project risk correlation |
| **Data Inputs** | Risk registers, Project status data |
| **Outputs** | Risk dashboards, Mitigation alerts |
| **Integrates With** | Governance Agent, Planning Agent, TMO Agent |
| **Intervention Count** | 191 interventions generated |

---

#### Agent 10: Integrated Management Agent

| Attribute | Detail |
|---|---|
| **Category** | Portfolio Orchestration |
| **Role** | Coordinates cross-division portfolio synergies, dependency resolution, and enterprise-level strategic alignment |
| **Responsibilities** | Cross-division coordination · Portfolio synergy identification · Enterprise dependency management |
| **Data Inputs** | All project data, Division portfolios |
| **Outputs** | Synergy recommendations, Dependency maps |
| **Integrates With** | All Agents |
| **Intervention Count** | 943 interventions generated |

> **White-Label Onboarding Note:** All 10 core governance agents are automatically initialized during white-label client onboarding. The agent task queue and activity logs are pre-populated for the new client's projects, ensuring immediate operational readiness from day one.

---

### 2.2 Protocol & Communication Agents

| Agent | Category | Role | Integrates With |
|---|---|---|---|
| **MCP Context Manager** | Protocol | Manages context serialization and sharing between agents using Model Context Protocol standards. Version-controlled context updates with conflict resolution. | All Agents, A2A Router |
| **A2A Message Router** | Communication | Routes messages between agents with priority handling, acknowledgment, and retry logic. Supports cross-agent transactions. | MCP Context Manager, All Agents |

### 2.3 Integration Connectors

| Connector | Category | Role | Integrates With |
|---|---|---|---|
| **Jira / Azure DevOps** | Project Tools | Two-way sprint data synchronization, issue/task mapping, velocity and burndown tracking | PMO Agent, Planning Agent |
| **ServiceNow** | ITSM | Change request automation, incident correlation, CMDB synchronization | Governance Agent, TMO Agent |
| **Power BI / Tableau** | Analytics | Automated data refresh, dashboard embedding, report distribution | Value Realization Agent, FinOps Agent |
| **Slack / Teams** | Communication | Real-time alert delivery, interactive notifications, channel-based routing | All Agents, OCM Agent |

### 2.4 Agent Intervention Volume

| Agent | Interventions Generated | Primary Focus |
|---|---|---|
| FinOps Agent | 1,488 | Budget variance, cost optimization, ROI tracking |
| TMO Agent | 1,320 | Transformation milestones, change impact, roadmap |
| Integrated Management Agent | 943 | Cross-division coordination, portfolio synergies |
| OCM Agent | 898 | Change readiness, training, stakeholder engagement |
| Planning Agent | 637 | Capacity planning, dependency management, scenarios |
| Risk Agent | 191 | Risk assessment, mitigation tracking |
| Governance Agent | 175 | Regulatory compliance, governance checkpoints |
| OKR Agent | 165 | OKR tracking, strategic alignment |

**Total Agent Interventions: 5,817+**

---

## 3. Value & Benefits

### 3.1 Portfolio Investment Summary

The transformation portfolio comprises 21 projects across 7 divisions with a total budget of €182M and total projected ROI of €928M.

#### Motor Insurance Division

| Project | Budget (€M) | Spent (€M) | Utilization | Expected ROI | ART |
|---|---|---|---|---|---|
| AI/ML Motor Pricing Engine | 12.0 | 5.8 | 48% | €65M | Motor Pricing ART |
| Motor Claims Digitalization | 6.0 | 2.2 | 37% | €28M | Claims Digital ART |
| Smart Move Telematics Platform | 8.0 | 3.8 | 48% | €42M | Connected Vehicles ART |
| **Division Total** | **26.0** | **11.8** | **45%** | **€135M** | |

#### Non-Motor Insurance Division

| Project | Budget (€M) | Spent (€M) | Utilization | Expected ROI | ART |
|---|---|---|---|---|---|
| Nat Cat Claims Settlement Model | 15.0 | 7.2 | 48% | €78M | Catastrophe Management ART |
| Portfolio Management & De-risking | 7.0 | 2.1 | 30% | €35M | Portfolio Analytics ART |
| Product Design Engineering | 9.0 | 3.6 | 40% | €45M | Product Engineering ART |
| **Division Total** | **31.0** | **12.9** | **42%** | **€158M** | |

#### Health Insurance Division

| Project | Budget (€M) | Spent (€M) | Utilization | Expected ROI | ART |
|---|---|---|---|---|---|
| Phygital Health Platform | 10.0 | 4.2 | 42% | €52M | Health Platform ART |
| SiSalute-Santagostino Integration | 5.0 | 1.6 | 32% | €25M | Health Integration ART |
| Virtual Care & Care Manager | 6.0 | 1.8 | 30% | €30M | Digital Care ART |
| **Division Total** | **21.0** | **7.6** | **36%** | **€107M** | |

#### Life Insurance Division

| Project | Budget (€M) | Spent (€M) | Utilization | Expected ROI | ART |
|---|---|---|---|---|---|
| Capital-Light Product Suite | 8.0 | 3.8 | 48% | €48M | Life Product ART |
| Investment & Savings Enlargement | 6.0 | 1.8 | 30% | €28M | Savings Platform ART |
| Protection Bundling Platform | 5.0 | 1.5 | 30% | €32M | Bundling Technology ART |
| **Division Total** | **19.0** | **7.1** | **37%** | **€108M** | |

#### Agency Network Division

| Project | Budget (€M) | Spent (€M) | Utilization | Expected ROI | ART |
|---|---|---|---|---|---|
| Agency CRM Modernization | 12.0 | 5.5 | 46% | €58M | Agency Digital ART |
| Insurance Family Specialist Program | 4.0 | 1.2 | 30% | €22M | Agency Excellence ART |
| Sales Capacity Allocation Tool | 5.0 | 1.5 | 30% | €26M | Agency Operations ART |
| **Division Total** | **21.0** | **8.2** | **39%** | **€106M** | |

#### Bancassurance Division

| Project | Budget (€M) | Spent (€M) | Utilization | Expected ROI | ART |
|---|---|---|---|---|---|
| Uniport Bancassurance Platform | 15.0 | 6.8 | 45% | €72M | Bancassurance Technology ART |
| Non-Life Bancassurance Expansion | 6.0 | 1.8 | 30% | €34M | Bancassurance Growth ART |
| Life Bancassurance Capital-Light Boost | 5.0 | 1.4 | 28% | €28M | Life Bancassurance ART |
| **Division Total** | **26.0** | **10.0** | **38%** | **€134M** | |

#### Corporate & Holding Division

| Project | Budget (€M) | Spent (€M) | Utilization | Expected ROI | ART |
|---|---|---|---|---|---|
| Scope 1&2 Emissions Reduction | 18.0 | 5.2 | 29% | €85M | Decarbonization ART |
| ESG Underwriting & Green Products | 12.0 | 3.8 | 32% | €55M | ESG Products ART |
| Net Zero Investment Portfolio Transition | 8.0 | 3.5 | 44% | €40M | Responsible Investment ART |
| **Division Total** | **38.0** | **12.5** | **33%** | **€180M** | |

---

### 3.2 Portfolio Totals

| Metric | Value |
|---|---|
| **Total Portfolio Budget** | €182M |
| **Total Spent to Date** | €70.1M |
| **Overall Budget Utilization** | 39% |
| **Total Expected ROI** | €928M |
| **ROI Multiple** | 5.1x (€928M return on €182M investment) |
| **Projects On Track (Green)** | 13 of 21 (62%) |
| **Projects At Risk (Amber)** | 8 of 21 (38%) |

### 3.3 Value & Benefits Tracking Agents

| Agent | Category | Role |
|---|---|---|
| **ROI Tracking Engine** | Value Measurement | Tracks return on investment across all transformation initiatives with real-time calculations. Benefit realization tracking and value leakage detection. |
| **Cost Optimization Agent** | Cost Management | Identifies cost reduction opportunities and optimizes resource allocation. Vendor spend analysis and savings opportunity identification. |
| **Benefit Realization Agent** | Benefits | Ensures planned benefits are achieved and tracks against business case projections. Business case alignment and stakeholder value reporting. |
| **Efficiency Monitor** | Productivity | Monitors productivity gains and operational efficiency improvements. Process efficiency tracking and automation impact assessment. |

### 3.4 Key OKR Benefit Targets

| OKR | Current | Target | Gap |
|---|---|---|---|
| Motor Combined Ratio | 94.2% | 92.0% | -2.2pp |
| Bancassurance GWP | €1.72B | €2.5B | €780M |
| Policies per Household | 2.3 | 3.0 | 0.7 |
| Health Provider Network | 6,200 | 8,000 | 1,800 |
| Nat Cat Product Readiness | 68% | 100% | 32pp |
| Capital-Light Mix | 38% | 50% | 12pp |
| CRM Agency Deployment | 35% | 100% | 65pp |
| Telemedicine Consultations/mo | 12,000 | 50,000 | 38,000 |

### 3.5 Implementation Roadmap

| Phase | Timeline | Focus | Key Deliverables |
|---|---|---|---|
| **Phase 1: Foundation** | H1 2026 | Core agent deployment | 8 core agents operational, basic MCP protocol, dashboard integration |
| **Phase 2: Intelligence** | H2 2026 | Predictive analytics | Cross-agent learning models, advanced risk modeling, ML-based predictions |
| **Phase 3: Autonomy** | H1 2027 | Self-healing workflows | Autonomous decision execution, full A2A orchestration, audit trails |
| **Phase 4: Scale** | H2 2027 | Enterprise rollout | Multi-portfolio support, partner ecosystem integration, global deployment |

---

### 3.6 Regulatory Compliance Benefits

| Regulation | Impact | Agent Owner |
|---|---|---|
| **DDL 1182** (Nat Cat Mandatory Insurance) | €5B market opportunity — first-mover advantage | Governance Agent |
| **DORA** (Digital Operational Resilience) | ICT risk management — 680/1,200 employees trained | OCM Agent |
| **IDD** (Insurance Distribution Directive) | Bancassurance compliance for bank-sold products | Governance Agent |
| **IVASS Regulation 40/2018** | ML pricing model explainability documentation | Governance Agent |
| **EU PRIIP** | Key Information Document automation | Governance Agent |

---

*Document generated from live ETGF dashboard data — Unipol Group S.p.A.*
*Framework Version: 3.0 | March 2026*
