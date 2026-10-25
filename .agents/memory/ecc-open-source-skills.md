---
name: ECC open-source skills
description: Owner decision for integrating ECC skills into Allianz Value Operations.
---

Use the ECC open-source package and its original catalog/workflows; do not connect the hosted ECC product or a GitHub integration. Allianz-owned skill revisions belong in the application's backend database.

**Why:** The owner explicitly chose the open-source route to keep skill governance inside the Allianz Flow experience and under local control.

**How to apply:** Keep the ECC source UI unmodified and make it the active Skills Library. Any application/database adapter must be ECC-specific, not a return to the former custom VRO Skills Library. Preserve historical case-linked skill records until their provenance and approvals can be migrated safely. The packaged dashboard is a read-only catalog; its authoring/evaluation instructions are CLI/agent workflows, so do not claim in-app DB authoring or approval until that adapter exists.
