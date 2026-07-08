---
name: OpenProject sync constraints
description: Hard-won lessons pushing the SAFe hierarchy into external OpenProject instances
---

- **Enabled work-package types are per-project and NOT editable via API v3.** PATCH `/api/v3/projects/{id}` with `_links.types` returns 200 but changes nothing; the update form doesn't expose `types`. Only the OpenProject admin UI (Project settings → Work package types) can enable Epic/Feature/User story. **How to apply:** resolve type ids from `/api/v3/projects/{id}/types` (enabled set), fall back to the default type, and retype in place on later runs once the user enables types.
- **Long pushes must be resumable bursts.** Dev-sandbox background processes get killed after ~2–3 min and external instances (Railway) accept ~1 item/sec; a full-portfolio push (500+ WPs) can't finish in one run. **How to apply:** keep the push idempotent (key = parentId|normalized subject), give every HTTP request a hard timeout (a single stalled fetch otherwise hangs the whole sync silently), and rerun in <2 min foreground bursts until converged.
- **Why:** first deep push stalled twice with zero visible progress (no fetch timeout, no per-item logging) and types 422'd on every create until the enabled-types lookup was added.
