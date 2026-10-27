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

When totals conflict, derive checked/open counts from the unique IDs in the
active register. Label intermediate totals as dated snapshots, and keep review
rollups or work-package counts separate from requirement rows.

**Why:** A task brief and older embedded master snapshots can lag the active
register; counting review items alongside requirements would make both totals
misleading.

**How to apply:** Reconcile ID coverage and status counts before publishing a
master crosswalk or describing the remaining work.

## Outside AI status reports

The owner sometimes pastes status reports or code from other AI tools that call steps "Done" and name files, tables, endpoints and test counts. Treat them as proposals. Check every named artifact against the repository and database before accepting any claim. Bring in sound design ideas, such as bi-temporal valid-time vs system-time and exact-match-then-human-review entity resolution, by extending the existing VRO graph and Import Center. Do not create parallel tables or generic adapters.

**Why:** One such report claimed steps 1–4 were complete, but none of the files, tables, Import Center screen or webhook path it named existed. Its adapter would also have shown missing realized value as €0, and its schema had no tenant column and cascade-deleted history.

**How to apply:** For each claimed artifact, search the repository and query the database. Report the result to the owner item by item, split into what exists, what doesn't exist, and what's worth adopting. Do not share such a log with the client as a status record.

## Manual Linear mirror and isolation

Keep Allianz VRO work in its dedicated “Allianz VRO — Unified Workbench” Linear project. Do not move or update issues in the owner's other projects. Keep synchronization manual unless the owner explicitly requests automation.

**Why:** The owner disabled automatic synchronization, requested a manual requirements/task sync, and specifically warned that their other Linear project must remain separate.

**How to apply:** Resolve the dedicated project before writes, reuse its existing documents/issues on subsequent syncs, preserve exact source Markdown alongside readable copies, and distinguish synced requirements from implemented or verified application behavior.

## Build-mode execution expectation

In Build mode, do not substitute status narration, checklist reconciliation, or new requirements for implementation. Work the acceptance blocker first and continue all feasible work in the same scope; stop only when a specific external action or owner decision is required.

**Why:** The owner repeatedly corrected status-only responses while code and end-to-end acceptance gaps remained, and asked that the existing master checklist—not a new list—guide the work.

**How to apply:** Read the relevant source, implement the requested behavior, run focused verification, then update the existing checklist/handoff with evidence. If publication or an external permission blocks the remaining step, state exactly which action is needed and keep any other unblocked work within scope.

## Never bypass required application gates

Do not use direct database edits, synthetic identities, invented values, or alternate code paths to get around required authentication, source validation, human review, or lifecycle steps. A test is complete only when it passes through the supported end-to-end flow.

**Why:** The owner explicitly requires 100% completion and said never to bypass the required process or use workarounds.

**How to apply:** Use the registered UI/API flow and preserve actor, tenant, evidence, and decision checks. If required data or an authenticated human action is missing, stop at that gate, state exactly what is needed, and do not claim the record was approved or written.
