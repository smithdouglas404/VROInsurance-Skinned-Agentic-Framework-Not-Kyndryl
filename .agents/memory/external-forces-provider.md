---
name: Live external research provider
description: Provider and evidence rules for the Real-World Forces current-events scan.
---

The project owner requires current-events scans to use Replit-managed OpenAI web search, not a personal OpenAI API key. Keep unrelated AI routes on their existing providers. Only present a live force when its source URL is among the provider's returned search citations.

**Why:** The owner explicitly chose Replit's managed key and requested live, source-backed research.

**How to apply:** Use the Replit-managed OpenAI integration for the Real-World Forces scan only. Fail closed when managed credentials are unavailable, and do not fall back to uncited generated claims or report-analysis providers.