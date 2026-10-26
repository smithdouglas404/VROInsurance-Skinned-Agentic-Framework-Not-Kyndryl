---
name: Monday source ownership and temporal ontology
description: Owner direction for the Asana replacement, shared mapping model and methodology-aware temporal knowledge graph.
---

Monday replaces Asana and is intended as the system of record for incoming opportunity, Business Case and project information. The owner also wants approved project-related updates to flow back and Monday structures for relationships, agent insights and recommendations.

Monday/MCP-derived records and uploaded data, including Excel, must map through one standard business ontology. Project methodology must preserve Waterfall versus scaled-agile terminology and structure. Agents must traverse a temporal graph capable of explaining investment, case and relationship changes over time, not just current state.

**Why:** The owner explicitly expanded the Monday role beyond task synchronization to governed lifecycle data, methodology-aware mapping and historical agent reasoning.

**How to apply:** Retain existing lifecycle/approval functionality while defining source ownership and mappings. Do not assume a chat MCP connection creates runtime sync, a connected-board link is a temporal graph, or earlier Asana permissions transfer automatically. Do not invent historical facts or silently force Waterfall structures into SAFe.

The owner confirmed that formal approvals stay in the VRO Action Inbox and are mirrored to Monday; each project gets one methodology-specific plan board; and selected existing Asana links migrate only after a preview.

**Why:** The owner explicitly chose all three of these operating rules when presented with alternatives.

**How to apply:** Do not re-ask those same decisions or implement their rejected alternatives. Still verify the correct Monday account/workspace, board capabilities and particular record/mapping manifest before writes. Choosing previewed migration does not authorize deleting Asana records or transferring every existing link automatically.

The owner wants native Monday AI to perform opportunity/Business Case pre-validation, triage and follow-ups before information enters VRO, with features and configurable business rules captured rather than lost in prompts.

**Why:** The owner supplied five agent/rule/webhook/UI/test references and explicitly asked to implement appropriate validation on Monday and map it to the existing ontology.

**How to apply:** Prefer supported native agent jobs/AI blocks for soft checks, retain typed/authenticated VRO enforcement and Action Inbox decisions, and preserve the supplied text separately from corrected requirements. Source examples do not override the existing separation of forecast from Finance-validated actuals or authorize automatic duplicate rejection/lifecycle advancement.

Monday WorkForms have documented GraphQL provisioning and read-back calls (`create_form`, `create_form_question`, `form(formToken)`, `activate_form`); `existing_column_id` and `show_if_rules` require API version 2026-07 or later. As of 2026-10-25, most native Agent GraphQL mutations require unstable API version `dev`.

**Why:** The verified platform documentation distinguishes supported WorkForms APIs from the less stable Agent API; assuming both can be provisioned the same way risks shipping an unsupported runtime or a form that was never read back.

**How to apply:** Provision and verify WorkForms with the documented API/version, but use Monday Agent Builder UI until stable Agent API support and actual account triggers are confirmed. Never infer that a WorkForm submission trigger exists; inspect it in the customer account.

For integration-app webhooks, Monday signs some event requests with an Authorization JWT; validate the app Signing Secret, `exp`, and exact registered callback `aud`. The challenge exchange proves endpoint control only, and authenticated webhooks must be created with an integration-app token.

**Why:** Monday's current authorization and webhook documentation identifies `aud` and `exp` as verification claims; treating the challenge as event authentication or assuming a body-matching `dat` claim would break or weaken real event handling.

**How to apply:** Store the exact callback URL and app Signing Secret securely, fail closed if either is missing, and treat authenticated webhook events as prompts to re-read the source item before mapping or changing VRO records.

Centralize customer source connections, document/Excel intake, saved mappings and ontology/lineage inspection in the Admin experience. Contextual upload entry points should lead to that shared workflow, not maintain independent importers.

**Why:** The owner wants clients to inspect genuine connection, saved mapping and graph evidence, connect their own Monday and select their own boards, rather than trust an opaque or simulated integration.

**How to apply:** Show separately verified source access and runtime sync/projection health; persist source-scoped mappings and expose clickable source-to-ontology lineage. Preserve existing documents and history on disconnect.

For the current Allianz workspace, use Monday's direct GraphQL API and webhooks for application runtime integration, not Monday MCP. The direct API accepts a Monday personal API token; keep it in Replit Secrets, not adapter/database configuration. A Replit OAuth Client ID flow is not required for this single-workspace token setup.

**Why:** The owner explicitly chose the Monday API over MCP and corrected the mistaken OAuth setup; the app requires durable backend sync, while MCP is an agent-tool connection rather than the app's runtime sync path.

**How to apply:** Use `MONDAY_API_TOKEN` securely for the current workspace. Do not ask for a Client ID or put the token in chat. If the product later needs multiple customer-owned Monday accounts, design a separate per-account OAuth authorization flow rather than reusing the shared demo token.

The Monday account/workspace being connected for this work is a demo environment, not production.

**Why:** The owner explicitly said this is the demo account to use.

**How to apply:** Use it for VRO demonstration setup only. Keep demo/synthetic data from being represented as Finance-validated actuals, while avoiding unnecessary internal demo labels in the UI.

Admins and authorized editors may submit files through the central Import Center. Admins manage connections and approved mappings; editors use approved mappings and the existing review process.

**Why:** The owner explicitly selected shared Admin/editor submission rather than Admin-only intake.

**How to apply:** Do not re-ask this choice or remove editor submission access. Submission does not grant credential management, mapping approval, Finance authority or permission to bypass human review. Enforce tenant and role scope server-side.
