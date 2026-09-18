---
name: Runtime provider authentication
description: Secret-store metadata alone does not establish whether the running app has a provider credential.
---
Treat provider authentication as a runtime fact, not a conclusion from secret-existence metadata alone.

**Why:** the secret metadata reported no Perplexity key, while the running workflow inherited a credential. An actual request established HTTP 401 invalid-key rejection; the earlier missing-key diagnosis was wrong.

**How to apply:** check sanitized runtime outcomes and distinguish missing credentials, rejected authentication, quota, throttling and timeout. Never inspect or log credential values. Agent-accessible research tools are not evidence that the application's own research provider is connected.