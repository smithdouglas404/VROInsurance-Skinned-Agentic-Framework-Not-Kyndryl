---
name: Publish verification
description: Distinguish data-copy success from application startup health, and require type checking before bundling.
---

Keep a TypeScript validation gate in the actual production build, not only in
optional development checks.
**Why:** a merge removed a group of route imports while retaining their uses.
The bundler successfully emitted JavaScript, but the published server crashed
before serving requests. A successful bundle is not a successful startup.
**How to apply:** fail publishing builds on type errors and verify route
registration after merges that touch shared server imports.

Verify production data and live application health independently.
**Why:** a production data replacement succeeded while the newly published
server crashed. Recommending another destructive data copy would not fix the
crash. Earlier observations can also become stale while publishing completes.
**How to apply:** refresh the deployment state, compare current production
records with development, then probe the live API. Once the intended data
matches, repair and republish code while preserving the production database.

An inactive deployment does not establish that its production database is absent.
**Why:** deployment metadata returned no active build or public URL while the
managed production database remained accessible with older tenant records.
**How to apply:** use read-only production queries before claiming production
state or data is missing. Compare schema and tenant records independently;
normal schema publishing does not synchronize development records.

Do not describe build/data parity as a complete demo-readiness check.
**Why:** matching environments and passing string-based link tests still allowed
a shared return arrow to point at an unregistered route.
**How to apply:** test actual navigation against registered destinations and
loaded page content, including return links, not just expected href strings.
State the tested scope explicitly rather than assuring every interaction works.