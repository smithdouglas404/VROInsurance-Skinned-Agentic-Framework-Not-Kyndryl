# AIOps Area — How It Works & How To Read It

A 5-minute reading guide for the AIOps surface in the Enterprise
Transformation Dashboard.

---

## 1. What the AIOps area is

The AIOps area is your **operations-to-portfolio bridge**. It takes raw
ops telemetry (services, incidents, deploy gates, change requests) and
turns it into business-level signals an executive can act on:

- Which projects are at risk **today** because of an ops issue?
- Which agent (FinOps, Planning, Risk, Governance, …) should pick up the
  follow-up work?
- What's the projected savings or exposure?

There are two pages that work together:

| Page | URL | Role |
|---|---|---|
| **AIOps & Observability** | `/aiops-observability` | Raw telemetry: services, dependencies, incidents, deploy gates, scaling callouts |
| **Operational Health** | `/operational-health` | AI-derived risk + early-warning signals over that telemetry |

> Rule of thumb: **AIOps = telemetry in. Operational Health = risk out.**

---

## 2. How to read the AIOps & Observability page

The page is split into four sections. Each section's cards carry one or
more **handoff badges** (FinOps ↗, Planning ↗, Risk ↗, …). Clicking a
badge deep-links you straight to that agent's dashboard, lands you on
the exact recommendation row, and shows a banner explaining
*"you were sent here from <signal> → <action>"*.

### 2a. Resource Allocation — *Scaling Recommendations*

Per-service signals like:

> **Asset-Liability Management Platform** — Prod CPU 74% / memory 99%
> sustained — tightening SLO headroom. **Scale-Up** · **−$1k/mo**
> Handoffs: FinOps ↗ · Strategic Planning ↗ · Risk ↗

How to read it:

- **Scale-Up** (amber) = the service is hot, recommend adding capacity →
  cost goes up, reliability protected.
- **Scale-Down** (green) = over-provisioned, recommend right-sizing →
  cost saving.
- **Hold** (grey) = within healthy band.
- The dollar number is the **monthly delta**: positive = savings,
  negative = additional spend.
- Handoffs: which agents should action it. Click the badge to land on
  the corresponding recommendation row in that agent's dashboard.

### 2b. Automation — *Automation Backlog*

Operational tasks that can be agent-automated (cost anomaly tagging,
failed-job triage, reconciliations). Each emits a handoff to the
primary owner agent. Failed automations also emit a TMO triage handoff.

### 2c. Value Management — *Proactive Adjustments + Top Risk Services + Value Streams*

Three feeds:

- **Proactive Adjustments** — project-level recommendations (defer
  scope, rebalance squad, shift release) with handoffs to Planning,
  OKR, PMO, TMO, OCM, Governance, Risk.
- **Top Risk Services** — services with elevated incident risk,
  handoffs to Risk (open register), Governance (service review), PMO
  (log blocker on linked initiative).
- **Value Streams** — flow-health per stream with handoffs to VRO
  (review flow), OKR (link MBV → KRs), Planning (unblock).

### 2d. Governance — *Tile Watch*

Status of governance tiles (data quality, skill gap, tool sprawl,
cultural shift, etc.) with handoffs to Governance, TMO, OCM, FinOps.

---

## 3. How do I know what projects are impacted?

There are **three** complementary ways:

### 3a. Operational Health page → *Projects at Risk* card

Open `/operational-health`. The **Projects at Risk** list is the
canonical answer. Each row shows:

- Project name + division
- **Exposure level**: critical / high / medium / low
- **Risk score** 0–100
- **Rationale** (e.g. "2 SEV-1 incidents on Quotes API in last 24h, 1
  blocked deploy gate")
- **Open incident count** + **failing gate count**

Click any row → drills into the project's Overview tab with a new
**Operational Health card** showing:

- The exact incidents (SEV badge, service, title, started-at)
- The blocked deploy gates (change ref, decision, risk score)
- Recommended actions
- The originating service is **highlighted in violet** so you can see
  exactly which dependency triggered the warning

### 3b. The "Total tracked projects" stat (top of Operational Health)

The number tells you how many projects the AI is currently watching.
**Hover the stat** for the exact rule:

> A project is *tracked* when at least one service in
> `service_dependencies` is linked to it.

The tooltip also shows the **untracked count** with a link to
`/aiops-observability` so you can wire up the missing services. If a
project shows up in the portfolio but not in AIOps, this is why.

### 3c. From any AIOps card → click the project chip

On the AIOps page, services are tagged with their **linked project**.
Clicking the project name on a Scaling Recommendation, Top Risk
Service, or Proactive Adjustment row drills straight into that
project's detail page with the same Operational Health card pre-loaded
and the originating signal carried in the URL.

---

## 4. The flow in one sentence

> AIOps surfaces a signal → handoff badge deep-links you to the right
> agent dashboard → banner explains *why you arrived* → the matching
> recommendation row pulses → from there (or from Operational Health)
> you can drill into any **impacted project** to see the underlying
> incidents, blocked gates, and recommended actions.

---

## 5. Quick demo script

1. Start on `/aiops-observability`.
2. Point at **Scaling Recommendations** — explain the signal anatomy
   (service, rationale, $/mo, handoffs).
3. Click **FinOps ↗** on the top row → the FinOps dashboard opens with
   the banner *"you were sent here from <signal> → <action>"* and the
   matching row pulses immediately below it (no scrolling needed).
4. Click **Back to AIOps** in the banner → returns to the originating
   section.
5. Switch to `/operational-health` → walk through **Total tracked
   projects** (hover the tooltip), then **Projects at Risk**.
6. Click a project → land on the Overview tab; scroll to the
   **Operational Health** card — show the highlighted incident and the
   blocked gate that drove the risk score.

That's the full loop: telemetry → signal → agent → action → impacted
project → evidence.
