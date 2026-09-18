---
name: Chat evidence disclosure
description: Why executive-facing chat keeps tool traces available but closed by default.
---

Keep successful technical tool traces optional and collapsed in executive-facing
chat; retain visible progress and failure messages outside the disclosure.
**Why:** an automatically expanded successful portfolio JSON result was mistaken
for an Ask the PM problem and displaced the readable answer. Removing traces
entirely would prevent inspecting the evidence.
**How to apply:** preserve click-to-open evidence when updating chat renderers.
Do not auto-expand successful output when streaming completes or history loads.
Keep developer-log styling inside the disclosure, separate from decision cards.