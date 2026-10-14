---
name: M&A rule provenance
description: Trace recommendations and inbox actions to their immutable originating policy revision.
---

Resolve M&A recommendation policy attribution through the immutable originating
rule ID saved on the item and the matching revision in its run snapshot. Keep all
lookups tenant- and deal-scoped. Compare with the currently active revision only
to disclose policy drift; never reattribute an old item to the current policy.
When its historical ID or snapshot is missing, show provenance as unavailable
instead of guessing.

**Why:** M&A operators need to understand which policy actually generated an
insight or action, while revisions may change after the item was created.

**How to apply:** persist the source rule ID at creation, resolve name/version
from the historical run snapshot, and link to that exact revision. Keep legacy
records unchanged and visibly unassigned when the source cannot be recovered.
