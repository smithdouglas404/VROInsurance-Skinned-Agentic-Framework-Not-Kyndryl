---
name: Business-case risk = delivery health, never priority
description: Why generated business cases must NOT derive risk from project priority, and how the white-label apply enforces it.
---

# Business-case risk must come from delivery health, not priority

**Rule:** A business case's `risk_level` is derived from its anchor (first linked)
project's DELIVERY HEALTH — status, predictability, flow efficiency, and
budget-burn-vs-scope-delivered — never from project `priority`.

**Why:** A user was angry that EVERY generated business case read "high risk."
Root cause was a double bug: (1) the white-label wizard seeded almost the whole
portfolio as `priority = "critical"`, and (2) risk was computed as a function of
priority, mapping critical→high. So all cases inherited "high." Priority (how
important / how urgent) is a different axis from risk (how likely to fail). They
must stay decoupled. Likewise "Ops Risk" (operationalRiskScore) is computed LIVE
from project predictability/flow — when those were missing/default it pinned high;
it self-corrected once the realism pass projected realistic health.

**How to apply:**
- The realism pass now also assigns a realistic project priority MIX (don't mark
  everything critical) — but priority is presentation only; it must never feed risk.
- Risk recompute runs as a credit-free, idempotent step of the single apply entry
  point (so new tenants get it) AND in the existing-tenant backfill runner. It
  recomputes only when the band actually changes (reruns converge to 0 updates).
- Never fabricate: if a case's anchor project can't be resolved, SKIP it (leave the
  stored value) rather than inventing a band. `rejected` cases stay high by policy.
- A correct portfolio shows a SPREAD of risk bands (low/medium/high), not all-high.
  Validated on Chubb: 6/6 high → 2 high / 2 medium / 2 low.

## Status and priority in project navigation
Show delivery status and priority as separately labeled measures on project lists and details. Preserve lifecycle labels such as Planning and Completed rather than forcing every project into a risk label; unknown status is not evidence of either good or poor health.

**Why:** an at-risk project displayed a prominent, unlabeled Medium priority badge on its detail page, making the status appear to change after clicking through. Planning projects also fell into a catch-all Critical display.

**How to apply:** use the stored delivery status consistently across navigation surfaces, without changing that record just to match priority or card styling. Status colors should not be taken from priority.
