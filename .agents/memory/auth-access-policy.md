---
name: Public demo with authenticated editing
description: Preserve public demo exploration without silently granting tenant or platform authority.
---

Keep public demo browsing and local scenario exploration separate from authority
to persist changes. Re-enabling sign-in was an explicit access-control change,
not a reason to turn the demonstration into a private-data portal.

**Why:** Earlier customization and scenario work intentionally deferred auth
restoration. The later access-control work authorized restoring the existing
identity provider while preserving demo browsing. Those older notes are not a
reason to reintroduce anonymous writes.

**How to apply:** Never infer membership from successful sign-in or a legacy
global role. Do not grant the first visitor administrator privileges. Tenant
editing and platform administration remain separate grants, and public PM
inquiries remain stateless without tenant edit access.

Verify positive browser write paths against the registered server routes, not
only denial cases or isolated permission helpers.

**Why:** Restoring strict tenant authorization exposed legacy browser requests
that omitted tenant context: edit controls could be correctly enabled while the
server rejected every save. Layered platform and tenant guards also imposed
unintended dual grants despite individually passing role checks.

**How to apply:** Any future access-policy change needs a real UI request test
with its tenant header plus registered-route tests for each intended role.
Platform management reads must use the same authority as platform writes.
