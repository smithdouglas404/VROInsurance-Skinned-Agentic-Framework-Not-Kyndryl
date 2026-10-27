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

## Readable type and bottom menu (owner-approved 2026-10-26)
The owner chose a 10px smallest size and 13px body text over the task's original 12/14 floor because it looks less busy. The owner also chose a bottom accordion menu over a left rail or top-bar menu to give the middle section more width. This is now the approved V2 reference.
**Why:** The original V2 used 7–11px text, which the owner found too small. Larger type made the screen look busy until the left column was removed.
**How to apply:** Do not raise the floor back to 12/14 or bring the left rail back without asking. The scale and menu are produced by the type-scale and layout-variant scripts in `scripts/`. Parity states drive navigation through the bottom menu.

## Approved route separation (owner-confirmed 2026-10-27)
The approved V2 Unified Workbench lives at `/value-office`; `/dashboard` remains the legacy dashboard. For Allianz, the Home page's primary entry goes to `/value-office`; other tenants keep `/dashboard`. V2 exits stay in `/value-office`, while legacy pages retain their existing routes.
**Why:** The owner corrected a route change that had placed the approved workbench at `/dashboard`, making the preview appear to be the wrong screen.
**How to apply:** Keep the V2 shell, its internal navigation, and its primary Allianz entry on `/value-office`. Do not replace `/dashboard` or migrate additional legacy pages without owner direction.
