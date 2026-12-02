---
name: Runtime provider authentication
description: Secret-store metadata alone does not establish whether the running app has a provider credential.
---
Treat provider authentication as a runtime fact, not a conclusion from secret-existence metadata alone.

**Why:** the secret metadata reported no Perplexity key, while the running workflow inherited a credential. An actual request established HTTP 401 invalid-key rejection; the earlier missing-key diagnosis was wrong.

**How to apply:** check sanitized runtime outcomes and distinguish missing credentials, rejected authentication, quota, throttling and timeout. Never inspect or log credential values. Agent-accessible research tools are not evidence that the application's own research provider is connected.

Keep bulk onboarding provider changes separate from live dashboard AI routing, and require an explicit selection before using a customer's direct API account.
**Why:** Direct Anthropic use was approved to recover a throttled Allianz import; changing a global provider would unnecessarily alter unrelated live requests and billing.
**How to apply:** verify the direct connection with a minimal sanitized request, preserve saved extraction checkpoints, and do not silently fall back to another billed provider when the selected credential fails.

Treat a provider's model availability as a runtime fact as well.
**Why:** the managed gateway rejected a documented model ID with HTTP 404 while
a successor model on the same gateway successfully extracted structured report data.
The terse model-not-found error appeared to the owner as a document-ingestion failure.
**How to apply:** distinguish unavailable models from invalid PDFs, authentication,
and quotas. Verify structured output through the selected provider, scope routing
changes to the affected surface, and resume the existing job through normal retry
rather than discarding uploads or silently changing API accounts.