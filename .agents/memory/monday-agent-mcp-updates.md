---
name: Monday Agent job updates
description: Safe update and read-back behavior for Monday Agent jobs through the configured MCP.
---

**Rule:** After an instruction-only `manage_agent_jobs` update, immediately list the job and verify its instructions, enabled state, model and trigger IDs. Do not interpret the update response's trigger summary as authoritative.

**Why:** An update response reported zero triggers and an empty trigger list even though a subsequent read-only list showed the original triggers were still enabled.

**How to apply:** Omit trigger fields when only changing instructions, then confirm the saved job with a fresh list call. Do not re-send trigger definitions unless intentionally changing them.
