---
name: Browser verification
description: Avoid false failures when checking asynchronous project and segment pages through Chromium CDP.
---

Use real pointer events to activate tabs and wait for the relevant query-backed
content before asserting its values.

**Why:** focusing a tab did not activate its panel in the verification browser.
Segment project summaries also mounted before their separate project query
completed, briefly showing zero coverage despite existing records.

**How to apply:** use CDP Input mouse events on the tab's bounding rectangle.
Wait for the expected loaded project coverage or completed loading state,
not merely the summary container's presence or a fixed sleep.