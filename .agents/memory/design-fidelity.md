---
name: Approved design fidelity
description: Approved client-facing designs (V2 Unified Workbench) must be implemented to exact visual parity; reinterpretation is a contract risk.
---

An approved design shown to the client must be implemented as it was approved: the same layout, components, spacing, typography, lifecycle visual and Allianz-light colors. Port the approved mockup source code into the app and connect it to live data. Do not redesign it or make a "close enough" version.

**Why:** The owner is a consultant whose client expects the delivered screen to match the approved design exactly. Earlier deviations from V2 were described as risking a lawsuit or the loss of the contract. The owner also judged earlier work as half-finished because tasks were switched and declared done before they were verified.

The approved V2 source is `allianz-value-v2/UniversalValueWorkspaceV2` in the mockup sandbox, not `allianz-value-journey/ConnectedJourney`. The app's copy must remain byte-identical until data wiring starts. Any later refactor must keep the same markup and classes, and parity must be re-proved with the pixel-diff scripts in `scripts/v2-parity-*`.

**How to apply:**
- Work on one item at a time. Do not start the next item until the current one is verified.
- An item is done only when a side-by-side screenshot at the same viewport matches the approved V2 source, the existing workflows and data still work, and type checks and tests pass.
- Never use a plan entry, partial code or a development-only check as proof that something is complete. Production requires a separate check after publishing.
