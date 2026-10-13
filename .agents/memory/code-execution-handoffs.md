---
name: Durable CodeExecution handoffs
description: Avoid depending on notebook variables after long extraction calls.
---

After a long or parallel `queryWithLLM` extraction, the CodeExecution worker may disconnect before the next call can replay its durable state. Treat in-memory variables as temporary and persist or consume results in the same call when practical.

**Why:** A successful five-query extraction was followed by worker-disconnect errors on later calls that expected its in-memory variables. Re-running work from persisted files allowed the update to finish.

**How to apply:** For long report-extraction jobs, write intermediate candidate data to a workspace file or chain validation and persistence into the extraction call. Keep follow-up calls small and independent.
