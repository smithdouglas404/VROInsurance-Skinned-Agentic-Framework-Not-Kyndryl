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

**Why:** The owner repeatedly found tasks represented as merged or complete while
their acceptance checklists remained largely unchecked, and expects task status
to be reconciled before it is reported.

**How to apply:** Before a consequential decision or completion claim, verify the
current authoritative record and the relevant acceptance checklist, then record
concrete evidence. If the source cannot be checked in the current mode, state
that limitation once, leave reconciliation unchecked, and never infer merge
eligibility from a stale local note.

## Manual Linear mirror and isolation

Keep Allianz VRO work in its dedicated “Allianz VRO — Unified Workbench” Linear project. Do not move or update issues in the owner's other projects. Keep synchronization manual unless the owner explicitly requests automation.

**Why:** The owner disabled automatic synchronization, requested a manual requirements/task sync, and specifically warned that their other Linear project must remain separate.

**How to apply:** Resolve the dedicated project before writes, reuse its existing documents/issues on subsequent syncs, preserve exact source Markdown alongside readable copies, and distinguish synced requirements from implemented or verified application behavior.
