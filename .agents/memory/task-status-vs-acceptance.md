---
name: Task status vs. acceptance
description: Keep project queue status, merge state, acceptance evidence, and completion claims consistent.
---

Treat the live task record and the acceptance checklist as separate facts. A
“Merged” label describes integration state; it does not establish that the
requested acceptance criteria passed. The agent owns maintaining one accurate
checklist and must not make the owner discover mismatches.

Double-check decisions against the current authoritative source and concrete
verification before acting or repeating a status. If the source is unavailable,
state the uncertainty once and do not restate it as though it were new evidence.

Do not treat a scoped rule list, progress note, action count, or Linear task state
as the complete requirements baseline. Trace the owner’s available verbatim,
resolved choices, supplied sources, and row-level checklist into one master
document; keep domain rules distinct from screen requirements and implementation
evidence.

**Why:** The owner repeatedly found tasks represented as merged or complete while
their acceptance checklists remained largely unchecked, and expects task status
to be reconciled before it is reported. A 30-rule Monday integration catalog
also proved narrower than the requested end-to-end VRO baseline; a “300 rows”
progress note did not match the current 366-row checklist.

**How to apply:** Before a consequential decision or completion claim, verify the
current authoritative record and the relevant acceptance checklist, then record
concrete evidence. If the source cannot be checked in the current mode, state
that limitation once, leave reconciliation unchecked, and never infer merge
eligibility from a stale local note. Inspect the actual default route as well as
any new workspace route before claiming a redesigned screen is live.

## Manual Linear mirror and isolation

Keep Allianz VRO work in its dedicated “Allianz VRO — Unified Workbench” Linear project. Do not move or update issues in the owner's other projects. Keep synchronization manual unless the owner explicitly requests automation.

**Why:** The owner disabled automatic synchronization, requested a manual requirements/task sync, and specifically warned that their other Linear project must remain separate.

**How to apply:** Resolve the dedicated project before writes, reuse its existing documents/issues on subsequent syncs, preserve exact source Markdown alongside readable copies, and distinguish synced requirements from implemented or verified application behavior.

## Build-mode execution expectation

In Build mode, do not substitute status narration, checklist reconciliation, or new requirements for implementation. Work the acceptance blocker first and continue all feasible work in the same scope; stop only when a specific external action or owner decision is required.

**Why:** The owner repeatedly corrected status-only responses while code and end-to-end acceptance gaps remained, and asked that the existing master checklist—not a new list—guide the work.

**How to apply:** Read the relevant source, implement the requested behavior, run focused verification, then update the existing checklist/handoff with evidence. If publication or an external permission blocks the remaining step, state exactly which action is needed and keep any other unblocked work within scope.
