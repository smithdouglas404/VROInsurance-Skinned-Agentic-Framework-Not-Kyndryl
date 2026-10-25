---
name: Browser verification
description: Avoid false failures when checking asynchronous project and segment pages through Chromium CDP.
---

Use real pointer events to activate tabs and wait for the relevant query-backed
content before asserting its values.

CDP polling expressions must return serializable primitives, not DOM nodes. Native HTML dialogs can have an implicit accessibility role without an explicit role attribute.

**Why:** DOM-valued polling caused serialization errors before checks reached the UI; an explicit-role-only selector missed a correctly opened native dialog.

**How to apply:** Return booleans from readiness checks and select native dialogs as native elements, or use an accessibility-aware locator. When a pointer click fails, inspect the element under its coordinates before assuming state logic is broken: overlapping styles in the integrated view can intercept a correctly located control.

After requesting a reload, wait for a changed navigation epoch before testing restored state.

**Why:** a reload request can return while the previous document still satisfies a generic ready check, producing false failures while React unmounts that old document.

**How to apply:** capture `performance.timeOrigin`, request the reload, then wait for a different origin together with query-backed readiness before checking restored preferences or records.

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

Wait for finite ancestor animations to finish before reading pointer coordinates,
and use instant scrolling for automated clicks.

**Why:** a sheet can have fully mounted text while it is still sliding into view.
Coordinates captured during that animation can miss its expand button and create
a false drill-down failure.

**How to apply:** await finite ancestor animations, scroll the target into view,
then measure and dispatch real pointer events. Do not replace this with a blind
delay or a synthetic click that bypasses the visible interaction.

When a browser test switches authenticated roles in the same page, refresh the
tenant-keyed query with the verified response before asserting role-specific
controls. Resolved inbox actions disappear from the default open-only view, and
required decision notes must be entered before checking that approval is enabled.

**Why:** the reviewer session was valid on the server while the mounted query
still held the prior role; tests also waited for resolved cards that were
intentionally hidden and for an approval button that correctly required a note.

**How to apply:** assert the authenticated API identity, update/refetch the exact
finance query in the isolated browser harness, then verify the rendered action.
For teardown, terminate Chromium before closing Vite and the fixture server.

Assert review identity using record type and stable identifier, not a display
name alone.

**Why:** an Opportunity and its Business Case can legitimately share a name.
Removing the Opportunity's pending review must not imply that the independently
pending Business Case disappeared too.

**How to apply:** scope assertions to the actual gate and record type/ID, then
check the resulting state and notification separately.

On the Allianz VRO proxied preview, CDP phone emulation with a scoped persona can
report a 402px visual viewport while `innerWidth` and `documentElement.scrollWidth`
remain 860px.

**Why:** the embedded/proxied browser's visual viewport and layout viewport do not
always track each other after persona-scoped requests, so the apparent overflow
may be a harness mismatch rather than the app's phone layout.

**How to apply:** record screen, visual, layout and document widths together;
verify responsive rendering in the actual app preview before passing a mobile
no-overflow check. Never change the app or suppress overflow to satisfy CDP alone.

In JSDOM/Node UI tests, configure mutation-cache garbage collection as well as
query-cache garbage collection on the test QueryClient.

**Why:** the browser-style environment activates TanStack's five-minute mutation
GC timers. A test can finish every assertion and unmount successfully but leave
those timers holding its worker open; increasing the test timeout does not fix
that cleanup failure.

**How to apply:** use test-only zero GC for both queries and mutations, then
unmount, clear the client and close JSDOM. Diagnose open resources when assertions
pass but the worker times out. Do not change production cache behavior, skip the
test, or force-exit the process to conceal the leak.