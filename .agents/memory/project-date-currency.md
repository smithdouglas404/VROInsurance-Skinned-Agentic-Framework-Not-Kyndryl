---
name: Project date currency
description: Open (non-completed) projects must finish in the future; how dates + milestones are re-anchored at white-label apply time.
---

## Rule
- A project that is NOT `completed` (active / at-risk / delayed / critical / planning) must have an `end_date` in the future. Only `completed` projects are allowed to end in the past.
- Each milestone's `target_date` must fall inside its project's `[start_date, end_date]` window.

**Why:** generated tenants (and even curated seeds) were showing OPEN projects with 2024/2025 finish dates relative to a 2026 "now", which reads as obviously broken/incoherent to the user. Coherence of all displayed data is a hard standing requirement.

**How to apply:** `ensureProjectDateCurrency(configId)` in `server/whiteLabelEnrichment.ts`, wired as **step 1b of `enrichWhiteLabelData()`** (the single entry point shared by every new-tenant apply, every re-apply, and the doc-grounding endpoint), so every current AND future tenant self-heals.

## Implementation notes
- Pure gate `needsDateReanchor(status, start, end, now)`: true when an open project's `end < now`, when `end <= start` (inverted/zero-length), or when start/end is missing. `completed` always false. Null milestone target_dates are left as-is (absent ≠ incoherent; assigning one would be fabrication).
- When a project window IS re-anchored: new window comes from `projectDatesForStatus(status)` (relative to now, never a hardcoded year); milestones re-projected from the OLD window onto the new one via `remapDateToWindow(... fallbackFrac)` (frac clamps to [0,1] so output is always in-window).
- When a project window is already fine but some milestone is OUT of window: do NOT touch the project; re-project that project's milestones using `oldStart/oldEnd = min/max of the milestone target span` so relative spacing is preserved and all land inside. Skip projects whose milestones are all already in-window (keeps it idempotent — a second run re-anchors 0 projects and 0 already-good milestones).
- Curated seeders (WTW/AXA) bypass `projectDatesForStatus`; this pass is what keeps them current too.
- Gated off in tests/CI via the same `SKIP_*` env guards as the rest of enrichment.
- One-off dev backfill runner: `.local/fix_project_dates.mts` (loops distinct project config_ids).
