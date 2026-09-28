# Sign-in and edit access

The public dashboards remain a **read-only demo**, not a private-data portal.
Authentication is restored using the application's existing Replit OIDC sign-in;
there is no KPI-specific account system.

## Access policy

- Anonymous visitors may browse public demo data. They cannot make persistent changes.
- Signing in does **not** automatically grant a role or tenant membership.
- A row in `tenant_user_roles` grants a real user access to exactly one company:
  `viewer` can browse and save personal dashboard preferences; `editor` can change
  shared tenant records; `admin` can additionally manage tenant dashboard policy.
- The selected company must be sent explicitly in `x-config-id` for tenant writes.
  Missing/invalid tenants fail closed rather than falling back to the active demo.
- A legacy `user_roles` admin is a **platform administrator**, not an editor in
  every tenant. Platform management and integration configuration require this
  separate role. Tenant KPI editing still requires tenant membership.
- Platform-management reads and writes use the same policy. A platform admin
  does not need a second tenant membership to manage platform settings or
  white-label configuration. Only the active-company, company-catalog, and
  favicon endpoints remain public within white-label administration.
- Public Ask the PM inquiries remain stateless. Conversation persistence and
  proposal creation require tenant edit access.
- UI capabilities are fetched per tenant; loading, errors, and tenant switches
  cannot carry forward an earlier tenant's edit permission.

## Provisioning access

No existing demo identities or roles are promoted automatically. Have the person
sign in first, then a trusted database operator can grant the appropriate
`tenant_user_roles` membership using the actual OIDC user ID from `users` and the
intended `white_label_configs.id`. Use parameterized SQL, e.g.:

```sql
INSERT INTO tenant_user_roles (config_id, user_id, role)
SELECT $1, u.id, $3
FROM users u
WHERE u.id = $2
  AND EXISTS (SELECT 1 FROM white_label_configs c WHERE c.id = $1)
  AND $3 IN ('viewer', 'editor', 'admin')
ON CONFLICT (config_id, user_id)
DO UPDATE SET role = EXCLUDED.role, updated_at = now();
```

Verify the exact account and company before executing a grant. Use `viewer` unless
shared editing is required; grant platform administration separately only when
needed. Do not use email matching, the first login, a synthetic demo account, or a
global admin role as implicit tenant authorization. Removing the membership
immediately prevents subsequent writes; the browser capability display refreshes
on its normal query lifecycle.

## Runtime requirements and behavior

### Operator-controlled platform recovery

If a verified owner's global role was never provisioned, the deployment operator
can set `PLATFORM_ADMIN_RECOVERY_USER_ID` to that account's exact registered OIDC
user ID. The account must still sign in normally and exist in `users`. The value
is deployment configuration, never an email address, request header, or first-login
rule. An existing `user_roles` row always takes precedence, including an explicit
demotion. This grants platform administration only, not tenant editing, and does
not modify database records. Remove the variable to remove this fallback.

### Authentication runtime

The pre-existing `users`, `sessions`, and `tenant_user_roles` database tables must
exist. Runtime auth uses the existing `DATABASE_URL`, `SESSION_SECRET`, and
`REPL_ID` configuration. Do not put their values in source files or logs.

- `/api/login` starts Replit sign-in; `/api/callback` completes it.
- `/api/logout` clears the local session even if the provider is unavailable.
- `/api/auth/user` returns 401 without a real authenticated user.
- `/api/auth/capabilities` returns the selected tenant's shared UI policy.
- Missing sign-in returns 401, insufficient membership/role returns 403, and an
  unavailable permission lookup fails closed.
- Cookies are secure, HTTP-only, and SameSite=Lax. Test sign-in through the
  proxied HTTPS preview or deployed HTTPS domain, not a plain HTTP local browser.

All feature API writes are registered behind the shared boundary. The non-API
`/mcp` JSON-RPC endpoint requires platform-admin sign-in as well. Historical
unauthenticated machine writers/webhooks are not exempted from this policy:
non-browser integrations need an explicitly scoped service-auth design before
they can resume unattended writes. Do not restore the anonymous bypass for them.