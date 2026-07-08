# Project Lumina: Deep Data Extraction & Portfolio Mapping

This document builds upon the initial file mapping to extract the deeper strategic, operational, financial, and performance metrics embedded within the Project Lumina dataset. The data extracted below serves as the foundational ontology for mapping these documents into a Project Portfolio Management (PPM) system, ensuring that KPIs, SLAs, OKRs, and infrastructure volumes are accurately captured.

## 1. Financial and Budgetary Framework

While the provided documents do not contain a single "master budget" with pre-filled dollar amounts for the entire engagement, they establish a rigorous financial and pricing framework that must be populated during the RFS (Request for Solution) process.

### Indicative Pricing Structure
The `Project Lumina - Indicative Pricing Template.xlsx` outlines a comprehensive 5-year pricing model [1]. This model requires IT Service Providers to categorize costs into three primary buckets:
*   **Transition Charges:** One-time costs associated with employee transfers, hiring, onboarding, and knowledge transfer (expected to occur over an up to 6-month period prior to service commencement).
*   **Base Charges:** Recurring run-rate costs for delivering steady-state operations across all service groups (e.g., Compute, Storage, Applications). These charges must account for inflation over the 5-year term.
*   **Transformation Charges:** Costs associated with modernizing the environment, deploying automation/AI, and moving from Mode 1/2 (resource/capacity-oriented) to Mode 3/4 (output/outcome-oriented) maturity.

### Software Licensing and Consumption Costs
The `SW Licenses + Consumption - Scrubbed - 6112026.xlsx` file acts as a proxy for operational software budgets, detailing annual fees and consumption metrics [2]. Key financial indicators include:
*   **Beeline Subscription:** Tied to a `$75,000,000` qualified spend for staff augmentation.
*   **Flexera Licensing:** Scaled for environments with up to `18,000 Devices, 11,200 Servers and up to $5M Annual Public Cloud Spend`.
*   **Enterprise Platforms:** Includes high-value enterprise agreements with Adobe, Ab Initio, Broadcom (Mainframe), and Citrix (Unlimited Products).

### Financial Terms and Governance
The `GuideWell - Project Lumina Term Sheet` mandates several financial commitments from the selected provider [3]:
*   **Innovation Fund:** The supplier must establish an innovation fund equal to 3% of the annual fees paid by Customer.
*   **Volume Discounts:** The agreement requires a volume discount schedule based on aggregate annual spend and transaction volumes.
*   **Travel Credits:** An annual travel credit must be provided to support offshore governance and audits.

## 2. Operational KPIs and SLAs

The dataset contains concrete performance metrics and Service Level Agreement (SLA) targets, primarily focused on IT Service Desk operations and Major Incident Management.

### Service Desk Performance (March 2026)
The `Service Desk - March 2026 Review` presentation provides a snapshot of operational health [4]:
*   **Volume:** 7,511 overall calls and 8,482 tickets written in March 2026.
*   **Resolution Rate:** Maintained a high resolution rate of 98.79% for GuideWell and 98.51% for GuideWell Source.
*   **Average Speed to Answer (ASA):** Increased from 1:11 in 2025 to 2:13 in 2026 for GuideWell, indicating a potential resource constraint or increased complexity.
*   **Customer Satisfaction:** Achieved an overall survey score of 9.7 out of 10.

### Major Incident Management and MTTR
The `April 2026 IT Operational Readiness Availability Report` tracks the frequency and resolution of critical outages [5]:
*   **Incident Reduction Goals:** Forecasted a 44% decrease in Priority 1 and Priority 2 incidents compared to 2025.
*   **Mean Time to Resolve (MTTR) Targets:** 
    *   Priority 1 (P1): Green (0-2.00 hours), Yellow (2.01-4.00 hours), Red (4.01+ hours).
    *   Priority 2 (P2): Green (0-4.00 hours), Yellow (4.01-6.00 hours), Red (6.01+ hours).
*   **Service Level Penalties:** The Term Sheet specifies that the final agreement will contain two tiers of service levels (expected and minimum), with financial credits due to the customer for failures to meet critical service levels [3].

## 3. Infrastructure and Capacity Metrics

To accurately price the engagement, providers must rely on the baseline infrastructure volumes. These figures represent the scale of the environment to be managed.

### Compute and Storage Baselines
Extracted from `Infrastructure Volumes - Scrubbed - 6112026.xlsx` [6]:
*   **Mainframe:** 9,202 MIPS (IBM Z16-607).
*   **Distributed Servers:** 4,176 Windows Servers and 3,164 Linux Servers.
*   **Virtualization:** 647 ESXi and AHV Hosts.
*   **Block Storage:** 16.24 PB.
*   **File (NAS) Storage:** 15.86 PB.
*   **Object Storage:** 6.43 PB.

### Data Center Quality and Uptime
The `Data Center Overview w Exec Summary` details the physical infrastructure resilience [7]:
*   **Uptime Record:** 100% uptime since inception over 20 years ago.
*   **Facility Tiering:** Designed to Uptime Institute standards with Tier 4 Power and Tier 3 Plus Cooling.
*   **Physical Footprint:** 75,000 square feet total, with 20,000 square feet of raised floor.

## 4. Strategic Objectives and OKRs

Project Lumina is not merely a "lift and shift" outsourcing engagement; it is a transformation initiative. The `Project Lumina - Engagement Package.pptx` outlines the strategic OKRs (Objectives and Key Results) expected from the partnership [8]:

*   **Objective 1: Provider-Enabled Maturity.** Accelerate operational maturity by infusing proven IT Service Provider processes, tools, and methodologies.
*   **Objective 2: Greater IT Agility.** Better respond to business, technology, and member needs by combining internal expertise with external capabilities.
*   **Objective 3: Sourcing Model Transformation.** Transition from resource-oriented (Mode 1) staff augmentation to outcome-oriented (Mode 4) managed services.
*   **Objective 4: Automation and AI Adoption.** Deploy AI, automation, and advanced monitoring to support cost reduction and improve operational efficiencies.

## Conclusion for PPM Integration

When mapping these files into a Project Portfolio Management (PPM) system (e.g., Jira Align, Planview), the master ontology must accommodate:
1.  **Financials:** Transition, Base, and Transformation cost structures, rather than flat budget figures.
2.  **Metrics:** MTTR targets (P1 < 2 hours), ASA thresholds, and Customer Satisfaction scores.
3.  **Scale:** Infrastructure unit volumes (MIPS, VMs, PB of storage) as the baseline for capacity planning.
4.  **Strategic Alignment:** Linking specific SOWs and SDCs (Service Delivery Contracts) to the overarching goals of moving to a "Mode 3/4" maturity model and leveraging AI/Automation.

***

### References
[1] `Project Lumina - Indicative Pricing Template.xlsx`
[2] `SW Licenses + Consumption - Scrubbed - 6112026.xlsx`
[3] `GuideWell - Project Lumina Term Sheet (MWS 7-2-26).docx`
[4] `Service Desk - March 2026 Review - Scrubbed 6112026.pptx`
[5] `April 2026 IT Operational Readiness_Availability Report Final Updated - Scrubbed - 6112026.pptx`
[6] `Infrastructure Volumes - Scrubbed - 6112026.xlsx`
[7] `Data Center Overview w Exec Summary Scrubbed 6112026.pdf`
[8] `Project Lumina - Engagement Package.pptx`
