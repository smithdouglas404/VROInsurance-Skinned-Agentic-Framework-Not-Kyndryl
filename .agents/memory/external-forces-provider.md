---
name: Live external research provider
description: Provider and evidence rules for the Real-World Forces current-events scan.
---

The project owner requires current-events scans to use Replit-managed AI, not personal API keys. Use managed OpenAI when configured, otherwise the existing managed Anthropic connection with native web search. Keep unrelated AI routes on their existing providers. Only present a live force when its source URL is among the provider's returned search citations.

**Why:** The owner repeatedly requested Replit-managed access. The original OpenAI-only path remained unavailable despite a working managed Anthropic connection; the owner again requested the existing Replit service.

**How to apply:** Select the configured managed provider before requesting research, without automatic paid retries on another provider after failure. Preserve source-URL grounding, tenant industry and headquarters, and cached successful scans. Never fall back to personal credentials or uncited generated claims.