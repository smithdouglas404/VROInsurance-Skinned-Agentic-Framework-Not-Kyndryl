---
name: ECC open-source skills
description: Owner decision for integrating ECC skills into Allianz Value Operations.
---

Use the ECC open-source package and its original catalog/workflows; do not connect the hosted ECC product or a GitHub integration. Allianz-owned skill revisions belong in the application's backend database. The original packaged dashboard is the active Skills Library; the former custom VRO catalog/editor is removed. An app adapter adds database-backed ECC-format skill records, editable phase templates, managed-AI evaluation/follow-ups, fixture tests, human review, Admin activation/retirement, phase-limited attachment, and case/project/execution/review links without changing package source files.

**Why:** The owner explicitly chose the open-source route to keep skill governance inside the Allianz Flow experience and under local control, while preserving the existing case-linked skill history.

**How to apply:** Keep the packaged ECC UI as the active Skills Library and avoid reintroducing the old VRO catalog/editor. Keep the adapter ECC-specific and database-owned. The package's `skill-create` workflow is git-history-based and `learn-eval` is CLI/session-oriented; the current app uses the agreed managed-AI integration and must not claim native Claude Skills execution. Preserve original records, case links, execution events and review history.

Verify the installed package's UI capabilities before concluding that ECC has no
web catalog. Repository content and the published package may differ.

**Why:** A design review incorrectly declared the UI unavailable after inspecting
repository content, despite the installed package already providing the original
dashboard used by this application.

**How to apply:** Inspect the current package exports and the application's existing
adapter first. Design previews must use the original packaged interface, not revive
the former custom catalog under ECC branding.
