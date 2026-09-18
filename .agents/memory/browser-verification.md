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

Compare rendered text using the UI's displayed precision and casing.
**Why:** browser `innerText` reflects CSS uppercase transforms and rounded
display values; matching raw model precision or source-label casing caused
false failures even though the financial panel was correct.
**How to apply:** normalize case for prose assertions and check rounded display
values separately from the exact numerical calculations tested in unit tests.

Select a CDP target whose type is `page`, not simply the first discovery result.

**Why:** Chromium can list an extension background page before the actual app
tab. Navigating that target leaves an empty document and falsely suggests the
application failed to render.

**How to apply:** choose the intended blank/app page explicitly and include the
current URL/title in timeout diagnostics. Expand collapsed sections before
asserting that their content is visible.