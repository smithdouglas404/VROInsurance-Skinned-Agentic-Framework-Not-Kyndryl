# Allianz development portfolio enrichment

This is an explicitly proposed planning portfolio. The tenant's extracted
Annual Report 2025 objectives and capabilities supply strategic rationale; they
do **not** establish that the proposed work packages, organizational assignments,
budgets, schedules or targets were announced by Allianz.

## What the enrichment does

- Adds distinct insurance, claims, investment, customer-data and assurance work
  packages with features, stories, tasks, proposed role pools, milestones,
  prerequisite relationships, draft business cases and outcome measure definitions.
- Repairs only identifiable legacy modeled assignments and the existing DORA /
  climate delivery links. Cloud and shared AI work belong to shared operations;
  customer journeys belong to customer experience; controls belong to resilience.
- Uses modeled cross-division ARTs and teams with tenant-local portfolio chains.
  Source divisions remain attached to their projects.
- Preserves existing project identity, names, descriptions, budgets, dates,
  status, telemetry and outcomes. Prior assignment fields are retained in the
  tenant's grounding metadata.
- Does not manufacture budget, spend, measured progress, KPI actuals, approved
  targets or sponsor approval for new proposals.

The visible **Projects** count is the number of stored assignments in the chosen
group. It is not a verification count. Planning projects count toward portfolio
breadth, but their unobserved delivery must not dilute health or driver metrics.

## Running and safety

Run `node --import tsx scripts/expand-allianz-portfolio.ts <explicit-config-id>`
in development only. The script refuses production execution and non-Allianz
targets. It validates report anchors and tenant-local references before writing,
uses a transaction, checks original project content, and fingerprints other
tenants' affected tables. Repeating it inserts no duplicate projects and does not
reset owner edits.

There is no startup mutation and no automatic reapply hook.

## Production and reapply are separate

The research payload is not a snapshot of the applied portfolio. Do not use the
standard research-only importer or destructive reapply to preserve the enriched
state. A complete tenant-scoped snapshot/reconciliation path must preserve all
projects and their linked records before promotion or reconstruction. Publishing
code alone does not copy the development portfolio into production.