---
name: Operational M&A agent boundaries
description: Human-only operational follow-ups and the distinction between an evidence request and supporting evidence.
---
Owner assignments and requests for missing checklist evidence require human approval even under a HOOTL rule. Ownership labels must already be grounded in the same deal; they are not authenticated finance-review authority.

**Why:** Assigning accountability or asking for documents is useful operational assistance, but must not manufacture people, certify diligence, or grant financial authority.

**How to apply:** Evidence requests are separate open IMO follow-ups linked to the source checklist item, never completion or proof for that original item. Revalidate the reviewed state at approval, prevent duplicate open requests and recursive requests, and commit activity, inbox resolution and audit together. Keep finance, transaction value and closing decisions outside the agent action allowlist.

Verify the real generation prompt and recommendation-processing path with a stubbed model, not only direct inbox helper calls. Invalid individual operational proposals must be withheld visibly without discarding other grounded findings; infrastructure failures must still fail explicitly.

**Why:** Helper tests can pass while a higher-priority system instruction forbids the feature. Treating one bad proposal as a whole-run failure also encourages unnecessary repeat analysis.

Undo must refuse records edited after an automatic action even if their status and progress later return to the same values. Missing historical change-version evidence is not permission to reconstruct an unchanged record.

**Why:** Comparing values alone misses a human re-affirming or revising the record; undo must not silently override that later intent. Rule revision creation and activation also need a shared tenant/rule lock so simultaneous edits cannot create duplicate versions or multiple active revisions.
