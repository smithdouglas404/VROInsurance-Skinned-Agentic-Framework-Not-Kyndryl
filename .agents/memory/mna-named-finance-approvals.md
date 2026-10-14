---
name: Named M&A finance sign-off
description: Separate public demo editing from verified reviewer authority and immutable financial decisions.
---
Finance sign-off requires an authenticated registered account explicitly assigned to the deal's finance roster; public demo editor/admin flags and typed approver names are not authority.

**Why:** Legacy demo editing intentionally permits anonymous exploration, but approval must identify an actual account and retain independent evidence rather than silently certifying anonymous activity.

**How to apply:** Preserve reviewer name/ID/role, amount, evidence digest and policy version atomically with the decision. Default segregation blocks self-approval and unknown submitters. Anonymous pending entries may be explicitly adopted as current responsibility, not reconstructed historical authorship; adoption still requires another reviewer under segregation. Never invent missing legacy decision snapshots, and do not describe private hidden history as missing history.

Exercise the actual UI request function when verifying policy saves and subsequent reviewer sign-off, rather than assembling a separate correct URL only inside the server test.

**Why:** Independently passing server and rendering checks can miss a Save button accidentally sending updates to a read-only endpoint.
