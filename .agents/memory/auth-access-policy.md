---
name: Public browsing and Allianz development access
description: Sessionless Allianz development roles and protected production, tenant and platform boundaries.
---

Company switching requires the owner's shared switch password, including a
return to the reference demo. Viewing the currently active company remains public.
Keep the password only in Replit Secrets; never copy its value into project
files, browser bundles, logs, or memory.

**Why:** The owner explicitly requested password protection for changing companies,
without asking to remove public dashboard browsing.

**How to apply:** Enforce verification on the server before company-switch writes.
Keep this separate from account sign-in and tenant authorization; a shared
switch password does not grant broader editing or administration rights.

The Switch Company entry route must verify the shared password before showing
the Client Dashboard Manager or its company list. Keep this gate specific to the
switch route; do not unintentionally gate public dashboard browsing or onboarding.

**Why:** The owner explicitly said users must not reach the client manager through
Switch Company without password validation.

**How to apply:** Validate access on the server, keep manager-list requests behind
a short-lived server-session grant, and show the password prompt before rendering
manager content. Keep company-switch writes protected as well.

Opening Switch Company must show the company selector, never automatically
resume a saved document-upload/setup draft. Ready companies should open their
existing dashboards, not repeat onboarding.

**Why:** The owner reported that completed onboarding was being reopened at
Upload Documents when they only wanted to switch companies.

**How to apply:** Treat switching and resuming setup as separate entry intents.
Preserve draft recovery only when setup is explicitly opened.

After the owner reaches the company selector and access is verified, selecting a
company should switch immediately without a second confirmation dialog.

**Why:** The owner said that access to the company sections should be enough to
select and change companies; the extra confirmation added no useful protection.

**How to apply:** Remove only the post-selection confirmation. Keep the existing
server-side access verification and switch authorization, and switch only after
the user explicitly selects a company.

Keep public demo behavior separate from identity-bound persistence and privileged
authority. Restore legacy routes that were public before auth when explicitly
requested, without treating the synthetic demo role as a real identity.

**Why:** The owner asked to restore pre-auth behavior without rolling back later
features. That authorizes public access only for legacy demo flows; personal
layouts, saved return scenarios, audit history, tenant administration, and
platform administration remain identity- or role-protected.

**How to apply:** Check which flows were public before auth. Keep those usable
for guests, but never infer real identity or membership from the legacy role.
Protect identity-bound writes and privileged APIs; keep tenant editing and
platform administration as separate grants, and public PM inquiries stateless.

Legacy demo middleware must not replace an already authenticated user's identity
with the synthetic demo identity.

**Why:** Replacing the verified identity caused tenant checks and audit records
to attribute an authenticated user's actions to the anonymous demo actor.

**How to apply:** Assign the demo identity only when the request has no verified
user; continue to use real tenant and platform policy checks for authenticated
requests.

Verify positive browser write paths against the registered server routes, not
only denial cases or isolated permission helpers.

**Why:** Restoring strict tenant authorization exposed legacy browser requests
that omitted tenant context: edit controls could be correctly enabled while the
server rejected every save. Layered platform and tenant guards also imposed
unintended dual grants despite individually passing role checks. A preview
screen can also show an enabled edit control while its exact route is absent
from the persona allowlist, or send a tenant query before company resolution.

**How to apply:** Any future access-policy change needs a real UI request test
with its tenant header plus registered-route tests for each intended role.
For development-only personas, including new connector intake/review endpoints, add each exact safe API path to the preview
allowlist; do not widen access by route prefix. Gate tenant queries until the
active company configuration has resolved. Test editor/admin writes, CFO denial,
and production/cross-tenant denial against registered routes. Platform
management reads must use the same authority as platform writes.

Diagnose authentication and authorization separately before promising access is
restored.

**Why:** A valid administrator grant cannot repair an unauthenticated browser
session. Local permission tests alone did not establish that the user's complete
sign-in and administration flow worked.

**How to apply:** Check the affected environment and the actual session's
authentication status, then its platform capability. Do not treat a missing
callback or a redirect loop as proof of an iframe-cookie cause. Stop further
auth changes when the user confirms access works unless another defect is verified.

Keep the verified app session lifetime separate from OIDC access-token expiry.
This app uses OIDC tokens to establish identity, not to make provider API calls,
so a valid signed server-side session should last for its configured cookie
lifetime even after the bearer token expires.

**Why:** Runtime logs showed successful OIDC sign-in followed seconds later by
401s when the short-lived access token expired. Tying app access to bearer-token
renewal turned an unrelated token expiry into repeated logout.

**How to apply:** Validate OIDC claims at sign-in, then bound app identity by the
httpOnly server-side session lifetime and continue checking tenant/platform
roles on every protected request. If provider API calls are added later, refresh
their access token independently; never discard the verified app identity just
because that bearer token expires. Reconnecting to a document job must remain
read-only.

White-label client management is explicitly public, including anonymous AI
research and document-analysis starts protected by per-IP rate limits. This is
a scoped product exception; unrelated platform-administration and tenant APIs
must retain their existing authorization.

**Why:** The owner explicitly chose to remove the white-label sign-in gate and
accepted public dashboard changes and AI usage subject to request limits.

**How to apply:** Keep the exception limited to client-dashboard workflows.
The current rate-limit counters are process-local, so use shared storage before
scaling the service to multiple server processes.

Keep the public home page free of a generic sign-in call-to-action. Public
browsing should not imply that an account is required; retain authorization for
protected editing and administration at those actions.

**Why:** The owner did not request a home-page login entry point and expects the
public landing experience to remain usable without signing in.

**How to apply:** Do not add a sitewide or home-page sign-in button by default.
Keep role checks on protected APIs and provide sign-in only in the specific
protected workflow that needs it.

Every client must have its own tenant, and client data must remain separated
across tenant boundaries. This applies to dashboards, research results, uploaded
documents, derived records, and background jobs—not only the main portfolio rows.

**Why:** The owner explicitly requires a separate tenant and data boundary for
each client; cross-client disclosure or writes are not acceptable.

**How to apply:** Resolve and validate the target tenant before each read, write,
or background operation. Scope queries and mutations by that tenant, preserve
the tenant identifier through async jobs, and treat active-dashboard selection
as separate from tenant ownership. Report any active-dashboard change caused by
an apply; it must never imply that client data has been merged.

For the ongoing Prudential data restoration, make changes only in the active
Prudential development tenant. Do not write production data or modify other
tenants.

**Why:** The owner explicitly restricted this restoration to the development
tenant and prohibited changes to production or other clients.

**How to apply:** Resolve the active company and environment before each
Prudential operation; use development-scoped reads and writes only, and stop if
the active tenant is ambiguous.

For the Allianz demo, the owner explicitly authorized no-sign-in development
workspace access: default Admin plus selectable CFO, CIO and Segment Lead.
Do not reinstate a real-account or browser-session prerequisite for these
development workflows. These roles are not Replit accounts and must never
authorize production, other tenants or platform administration. The owner
explicitly allowed an Admin to approve the same case they sponsored.

**Why:** After choosing demo personas and waiving sponsor-versus-funder separation,
the owner explicitly asked to remove the browser-session blocker rather than
continue testing around it. They were informed that development preview holders
can edit this workspace; production authentication remains unchanged.

**How to apply:** Restrict the exception to Allianz development workspace APIs
with an explicit tenant header, never a global public/admin bypass. Preserve
the selected role's actor ID in decisions and keep production authentication
and cross-tenant authorization intact.

# Funding exception and independent oversight

The owner-approved same-Admin exception concerns funding approval. It does not
waive independent review of baseline amendments or source corrections.

**Why:** Extending a funding exception to all review kinds would weaken a separate
control the owner did not explicitly remove.

**How to apply:** Keep requester/reviewer identities distinct for those reviews.
Development personas can demonstrate independent roles without creating real
accounts or claiming that two real people approved anything.

Finance approval authority must not imply general intake/editor authority.

**Why:** A shared editor guard can accidentally grant a Finance reviewer the
ability to create or rewrite the case they are meant to evaluate. The owner
wants demonstrable role-specific workflows, not a blanket editor bypass.

**How to apply:** Keep funding decisions and read-only generative questions
distinct from creation, source correction, baseline amendment and general case
editing. Check the capabilities shown to the client against the actual write
guards rather than relying only on the visible role name.

A Finance-only reviewer still needs shared company-scoped review state, not a
device-local copy. Allow the explicit Finance approve/return operation through a
narrow write capability; do not grant general editing, baseline or stage-gate
permissions to make that workflow work.

**Why:** The CFO needed to save a Finance decision and notify the owner without
becoming an editor; using device-local state would leave the decision invisible
to the rest of the company.

**How to apply:** Separate authorization to write a Finance decision from
authorization to edit the underlying case, and verify both shared state and
negative editor permissions through the actual role-aware browser flow.
