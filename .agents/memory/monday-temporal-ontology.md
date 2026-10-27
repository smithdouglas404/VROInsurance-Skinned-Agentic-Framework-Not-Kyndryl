---
name: Monday source ownership and temporal ontology
description: Owner direction for the Asana replacement, shared mapping model and methodology-aware temporal knowledge graph.
---

Monday replaces Asana and is intended as the system of record for incoming opportunity, Business Case and project information. The owner also wants approved project-related updates to flow back and Monday structures for relationships, agent insights and recommendations.

Monday/MCP-derived records and uploaded data, including Excel, must map through one standard business ontology. Project methodology must preserve Waterfall versus scaled-agile terminology and structure. Agents must traverse a temporal graph capable of explaining investment, case and relationship changes over time, not just current state.

**Why:** The owner explicitly expanded the Monday role beyond task synchronization to governed lifecycle data, methodology-aware mapping and historical agent reasoning.

**How to apply:** Retain existing lifecycle/approval functionality while defining source ownership and mappings. Do not assume a chat MCP connection creates runtime sync, a connected-board link is a temporal graph, or earlier Asana permissions transfer automatically. Do not invent historical facts or silently force Waterfall structures into SAFe.

The SAFe relational hierarchy documented in `shared/schema.ts` and `docs/ONTOLOGY.md` is the existing product baseline. The temporal VRO graph should map to those tables and fields rather than replace them or create parallel SAFe storage. Methodology-specific entities without an existing table are graph extensions, not a database migration.

**Why:** The owner said the existing SAFe ontology was approved, and the master requirements identify the missing work as the method-neutral temporal graph and correct Waterfall/SAFe mapping.

**How to apply:** Crosswalk existing SAFe tables and fields before adding graph entities. Keep Waterfall in a distinct profile based on PMI/PRINCE2 artifacts; do not infer that optional management products exist or migrate/backfill records without a reviewed mapping and explicit apply step.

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

Personal-API-token board hooks must not assume the integration-app OAuth JWT exists. Use a unique per-endpoint high-entropy callback secret, store only its hash, bind the endpoint to one adapter/board and mapped columns, then re-read Monday before recording a temporal VRO fact.

**Why:** The selected runtime credential is a Monday personal API token, while Monday's JWT signing flow is tied to integration-app OAuth. Treating a challenge as event authentication or trusting webhook payload values would leave the PAT webhook unauthenticated or stale.

**How to apply:** Keep the generated secret only in the registered callback URL and compare its hash in constant time; do not log it or let AI/webhook updates alter approvals or Finance-validated actuals. Deliver refresh notifications only to clients subscribed to the matching VRO tenant.

Centralize customer source connections, document/Excel intake, saved mappings and ontology/lineage inspection in the Admin experience. Contextual upload entry points should lead to that shared workflow, not maintain independent importers.

**Why:** The owner wants clients to inspect genuine connection, saved mapping and graph evidence, connect their own Monday and select their own boards, rather than trust an opaque or simulated integration.

**How to apply:** Show separately verified source access and runtime sync/projection health; persist source-scoped mappings and expose clickable source-to-ontology lineage. Keep source records distinct from canonical VRO entities until an explicit mapping exists. Preserve existing documents and history on disconnect.

Temporal relationship revision identity must stay stable when a mapping changes its target: key the logical relationship by source record, predicate and target type, while putting the target entity ID in the idempotency key.

**Why:** Including the target ID in the logical key makes a corrected link look like a second current edge instead of superseding the old edge, which breaks both current and recorded-as-of graph views.

**How to apply:** When writing relationship revisions, keep the logical key constant across target changes and use a new idempotency key for the revised target. Test that current reads show the replacement and historical reads retain the prior target.

An unlinked import must not use its external source key as the canonical key of a business entity. Keep the source record and its locator as provenance, assign a stable internal VRO identity to the mapped graph entity, and connect them with a typed mapping edge; canonical lifecycle records still require their governed write path.

**Why:** External identifiers are source-owned and may be corrected or reused. Treating them as VRO identity conflates source provenance with a canonical record, while writing lifecycle tables directly can bypass required sections and approvals.

**How to apply:** Reuse the internally assigned identity for revisions from the same source record, resolve exact canonical links explicitly, and preserve source evidence without changing lifecycle records through the generic import path.

Ontology entity, field, relationship, or import-alias changes require a new ontology version. Saved skill runs must bind that version and the graph snapshot so a later ontology or source change marks old findings stale before they are acted on.

**Why:** A saved result can remain internally consistent while its field meanings or typed relationships have changed; versioning makes that change visible instead of silently reusing old advice.

**How to apply:** Bump `VRO_ONTOLOGY_VERSION` when the shared mapping contract changes, and keep current-version plus source-graph freshness checks on every skill-run response.

For the current Allianz workspace, use Monday's direct GraphQL API and webhooks for application runtime integration, not Monday MCP. The direct API accepts a Monday personal API token; keep it in Replit Secrets, not adapter/database configuration. A Replit OAuth Client ID flow is not required for this single-workspace token setup.

**Why:** The owner explicitly chose the Monday API over MCP and corrected the mistaken OAuth setup; the app requires durable backend sync, while MCP is an agent-tool connection rather than the app's runtime sync path.

**How to apply:** Use `MONDAY_API_TOKEN` securely for the current workspace. Do not ask for a Client ID or put the token in chat. If the product later needs multiple customer-owned Monday accounts, design a separate per-account OAuth authorization flow rather than reusing the shared demo token.

The Monday account/workspace being connected for this work is a demo environment, not production.

**Why:** The owner explicitly said this is the demo account to use.

**How to apply:** Use it for VRO demonstration setup only. Keep demo/synthetic data from being represented as Finance-validated actuals, while avoiding unnecessary internal demo labels in the UI.

Admins and authorized editors may submit files through the central Import Center. Admins manage connections and approved mappings; editors use approved mappings and the existing review process.

**Why:** The owner explicitly selected shared Admin/editor submission rather than Admin-only intake.

**How to apply:** Do not re-ask this choice or remove editor submission access. Submission does not grant credential management, mapping approval, Finance authority or permission to bypass human review. Enforce tenant and role scope server-side.

Monday board provisioning tools can partially succeed when concurrent schema writes hit account locks; a reported timeout may still leave the requested column or board in place. The system `Name` column also cannot be renamed through the standard column-update API.

**Why:** Retrying a timed-out creation without reading the board can make duplicate columns, while trying to rename `Name` returns an API validation error.

**How to apply:** Provision boards and columns sequentially, read back the schema after any timeout before retrying, remove only confirmed agent-created empty duplicates, and treat the default `Name` column as the entity title instead of adding a redundant second title field.

Monday Agent configuration calls may unexpectedly surface an agent as ACTIVE after it was created INACTIVE, and later configuration can leave its global identity blank. This occurred while configuring a VRO agent; every job and trigger was disabled, access was read-only, identity was reapplied, and the agent was explicitly deactivated and read back as INACTIVE with identity present.

**Why:** Assuming the initial inactive state and identity persist through later configuration could start unattended processing or leave jobs without the intended cross-lifecycle guardrails.

**How to apply:** Configure knowledge, skills and jobs first, set the global identity last, then read back identity, agent state, board permissions and every Job/trigger enabled flag. Explicitly deactivate and verify if configuration shows ACTIVE; keep it inactive until owner-approved review, permissions and runtime checks pass.

Temporal graph projections for native AI runs should retain tenant-scoped run, skill, mapping and ontology identifiers, effective/recorded timestamps, fingerprints and deliberate outputs, but not duplicate raw run inputs.

**Why:** Agent inputs can contain sensitive business details; immutable fingerprints and generated outputs provide traceability without copying the full input into another data store.

**How to apply:** Project only the minimum evidence needed to reproduce the decision context. Keep raw inputs in their existing protected store and never broaden tenant scope to simplify graph queries.

Graph references do not establish the target node's source ownership or metadata. A canonical node's provenance must come from its own source row, not the first record that links to it.

**Why:** A bulk SAFe projection can encounter a project or portfolio as a relationship target before it processes that entity's own row, which otherwise leaves misleading source pointers and metadata history.

**How to apply:** Mark reference-only edges, avoid recording target metadata from them, and promote canonical source identity only from a reviewed direct projection. Verify the post-apply graph has no source-identity conflicts.
