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

Diagnose authentication and authorization separately before promising access is
restored.

**Why:** A valid administrator grant cannot repair an unauthenticated browser
session. Local permission tests alone did not establish that the user's complete
sign-in and administration flow worked.

**How to apply:** Check the affected environment and the actual session's
authentication status, then its platform capability. Do not treat a missing
callback or a redirect loop as proof of an iframe-cookie cause. Stop further
auth changes when the user confirms access works unless another defect is verified.

Treat renewal failures separately from revoked credentials; serialize refresh
token rotation for a session and preserve the last verified subject when an OIDC
refresh legitimately omits a new ID token.

**Why:** Long-running document jobs outlive short-lived access tokens. The
installed openid-client permits a refresh response without ID-token claims;
treating that valid response or a transient provider failure as logout can hide
the eventual job result behind repeated unauthorized status polls.

**How to apply:** Test expiry during concurrent polling and persistence failures,
not only initial sign-in. Reconnecting must read the existing job, never restart
billable analysis. The current single-process coordination assumption must be
revisited before adding server replicas.
