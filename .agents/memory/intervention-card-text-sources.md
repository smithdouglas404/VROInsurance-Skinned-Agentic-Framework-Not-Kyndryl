---
name: Intervention card text sources
description: Why fixing density-built interventions alone does not fix the user-visible "identical cards" defect — the background simulator is a second, dominant source.
---

Intervention card text (Proactive Actions / AI Agent cards) has TWO independent
producers, and the cards surface the **most-recent** interventions per project —
which are almost always the simulator's, not the density builder's.

- **Density builder** (`server/whiteLabelDensity.ts`, `-dfintv-` ids): a bounded
  set generated once at apply. Already differentiated per project.
- **Background agent simulator** (`server/agentSimulation.ts`): runs on a timer
  forever, creating new interventions from small FIXED pools
  (`SELF_APPROVED_ACTIONS`, `PENDING_ALERTS`). Over days this dominates the table
  (e.g. one tenant had 6k+ rows, ~99% word-for-word identical) and is what users
  actually see on cards.

**Rule:** any "identical intervention text" defect must fix BOTH the simulator
generators (embed the specific `project` name into title/suggestedAction/impact)
AND back-fill the existing rows — fixing density alone is invisible to users.

**Why:** the simulator's pools were also industry-wrong (insurance phrasing on a
medical-device tenant); the pools are global, so differentiation comes from
embedding the per-row project name + signal `type`, not from the pool.

**How to apply:** one-time tenant data fixes follow the repo's `scripts/` seed/
backfill convention (import `db` from `../server/db`, pin `config_id`, run an
idempotent UPDATE). Make text a deterministic function of `id`/`type`/
`project_name` (e.g. `abs(hashtext(id)) % N` buckets) so re-runs are byte-stable;
exclude `-dfintv-` density rows; pin the WHERE to one `config_id` so blast radius
is a single tenant (prove via an other-tenant checksum that must stay unchanged).
