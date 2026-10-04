---
name: Prudential project status spread
description: Standing guidance for delivery statuses in the active Prudential development portfolio.
---

# Prudential portfolio coverage

**Rule:** Every segment in the active Prudential development portfolio must have at least three projects. Keep project statuses varied based on existing delivery indicators; preserve completed and delayed lifecycle states, and do not change metrics or priority just to create visual variety. Restrict portfolio data edits to the active Prudential development tenant.

**Why:** The user set both a minimum of three projects per segment and the expectation that the portfolio not show every project as on track. Existing delivery indicators provide evidence for at-risk statuses.

**How to apply:** Before future per-tenant data edits, revalidate the active development config and count projects within each segment individually. If a segment falls below three, address that gap without modifying production or other tenants. Match status labels to recorded delivery evidence.