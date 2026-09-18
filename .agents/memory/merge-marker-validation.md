---
name: Merge marker validation
description: Decorative equals-sign comments can trigger conflict-marker validation.
---

If merge continuation reports remaining conflict markers but anchored searches find none, check for decorative runs of equals signs inside comments.

**Why:** The merge verifier has treated an existing comment separator containing seven or more equals signs as an unresolved conflict, even when no real conflict markers remained.

**How to apply:** Replace only those decorative separators with dashes, then retry continuation. Keep actual conflict-resolution semantics unchanged.