---
name: Illustrative return scenario policy
description: Why editable investment assumptions remain separate from baseline financials and require tenant-specific write access.
---

Treat scenario exploration as an opt-in planning exercise, never an update to project financials or reported company performance. Saved comparisons retain the baseline applicable when saved.

**Why:** Strategy reviewers need to test alternative assumptions without accidentally endorsing them as the original investment case. Recomputing historical comparisons against a later project budget would change the meaning of a saved review.

**How to apply:** Keep baseline updates and scenario creation separate. If assumptions or model methodology evolve, preserve saved comparison snapshots rather than silently rebuilding history.

Allow local demo exploration, but fail closed for persistence unless an actual identity has explicit tenant edit permission. Do not enable authentication or grant global demo administrators tenant access as a side effect.

**Why:** The application historically bypassed authentication for its demo; sign-in was subsequently restored as an explicit access-control change. A global or anonymous demo role still cannot establish permission to save a specific company's financial assumptions.

**How to apply:** Authentication enablement and tenant-access administration require their own deliberate setup; an unavailable sign-in flow is not a reason to relax scenario write authorization.

Only compare recorded ROI against a required-return hurdle when the tenant editor explicitly marks that target approved and supplies an approval reference. An unapproved number, including 0% break-even, is not a hurdle.

**Why:** A numeric target alone does not establish that the company accepted it as its required investment return; treating break-even as a hurdle also overstates target attainment.

**How to apply:** Keep unapproved target inputs visible as unapproved, exclude them from below-hurdle counts and variance calculations, and preserve missing hurdle/actual values as missing.