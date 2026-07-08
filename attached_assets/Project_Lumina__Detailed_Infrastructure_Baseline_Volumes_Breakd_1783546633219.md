# Project Lumina: Detailed Infrastructure Baseline Volumes Breakdown

This document provides a detailed breakdown of the 17 infrastructure baseline volumes required for the Project Lumina indicative pricing and operational planning [1]. These metrics represent the scale of the environment to be managed and are the foundational units against which Base Charges will be calculated.

## 1. Application and Support Services

The application portfolio forms the core of the business services supported by the IT organization. The baseline assumes a dedicated capacity of 471 Full-Time Equivalents (FTEs) required to maintain the current application landscape [1]. This staffing level includes both ongoing support and minor enhancements, capped at up to 120 hours per enhancement. 

The master application inventory tracks a substantial footprint across the enterprise, requiring robust production support and scheduling mechanisms. The environment relies heavily on automated batch processing to maintain data flow between these systems.

| Resource Unit | Baseline Volume | Source |
| :--- | :--- | :--- |
| Application Maintenance Capacity | 471 FTEs | Indicative Pricing Template |
| Application Portfolio Size | 2,197 Applications | Infrastructure Volumes |
| Production Support | 51,673 Control-M Jobs | Infrastructure Volumes |

## 2. Compute Infrastructure

The compute environment is highly diverse, spanning legacy mainframe systems to modern virtualization platforms. The primary IBM Z16-607 mainframe operates at a significant baseline capacity, while the distributed environment is split between Windows and Linux operating systems. 

Legacy and specialized workloads continue to run on AIX and PowerVM servers. The private cloud environment is supported by a robust cluster of ESXi and AHV Hosts across VMware and Nutanix platforms. Notably, the current baseline indicates no significant workloads are hosted in public cloud environments under this specific scope.

| Resource Unit | Baseline Volume | Source |
| :--- | :--- | :--- |
| Mainframe Capacity | 9,202 MIPS | Indicative Pricing Template |
| Windows Server Footprint | 4,176 Servers | Infrastructure Volumes |
| Linux Server Footprint | 3,164 Servers | Infrastructure Volumes |
| AIX / PowerVM Footprint | 538 Servers | Infrastructure Volumes |
| Virtualization Infrastructure | 647 ESXi and AHV Hosts | Infrastructure Volumes |
| Public Cloud Workloads | 0 Cloud VMs | Indicative Pricing Template |

## 3. Storage Infrastructure

The enterprise data centers support massive data volumes across block, file, and object storage types. The block storage environment is primarily powered by Dell PowerMax and Pure Storage arrays. Unstructured file storage relies heavily on Dell Isilon, while object storage and archiving capacity is driven by Dell ECS.

| Resource Unit | Baseline Volume | Source |
| :--- | :--- | :--- |
| Block Storage | 16.24 PB | Indicative Pricing Template |
| File (NAS) Storage | 15.86 PB | Indicative Pricing Template |
| Object Storage | 6.43 PB | Indicative Pricing Template |

## 4. Digital Workplace and End User Computing

The digital workplace encompasses the tools, devices, and communication platforms used by the GuideWell workforce. The endpoint management scope covers a vast array of laptops, desktops, and thin clients deployed across corporate and remote locations. The enterprise voice and contact center infrastructure is equally expansive, comprising physical phones, call queues, IVR applications, and SIP trunks.

| Resource Unit | Baseline Volume | Source |
| :--- | :--- | :--- |
| Collaboration Environment | 14,000 Users | Infrastructure Volumes |
| Remote/Endpoint Devices | 26,230 CPUs/Devices | Infrastructure Volumes |
| Voice Technology | 8,400 Units | Infrastructure Volumes |

## 5. IT Service Management (ITSM) and Operations

The operational support volume dictates the required capacity for the Service Desk and IT Command Center. The Service Desk handles a high volume of direct user inquiries, while the centralized IT Command Center processes an even larger volume of automated alerts, system events, and escalated tickets. Across all resolver groups, the ITSM platform manages over half a million tickets annually.

| Resource Unit | Baseline Volume | Source |
| :--- | :--- | :--- |
| Service Desk Volume | 31,701 Tickets (Q1 2026) | Infrastructure Volumes |
| IT Command Center Volume | 185,016 Calls, Tickets, and Alerts (Q1 2026) | Infrastructure Volumes |
| Total ITSM Platform Volume | 556,840 Total Tickets (Annual) | Infrastructure Volumes |

***

### References
[1] `Project Lumina - Indicative Pricing Template.xlsx`
[2] `Infrastructure Volumes - Scrubbed - 6112026.xlsx`
