# VRO administration: connections, imports, saved mappings and ontology

## Status and source of truth

Implementation addendum to the existing Monday plan and native AI requirements,
not a replacement interface or a second task list. ADM01–ADM12 belong in the same
master checklist. Preserve the approved light Unified Workbench styling.

The owner requests a visible, genuine administration flow that demonstrates:
connect the customer's Monday account, choose its boards, map source data, save
and reuse mappings, import information and inspect the resulting ontology/graph.
Portfolio and Business Case documents must use a central import/mapping section
rather than separate standalone upload processes on each screen.

The original owner wording is preserved in `research/allianz-vro-owner-verbatim.md`.
This document is interpretation and acceptance criteria, not a quotation or a
claim that these screens or connections have been implemented.

## 1. Existing components and verified gaps

Inspection located:

- `client/src/pages/MCPConfigPage.tsx`: connection, ingestion, mapping and
  SAFe-oriented exploration tools.
- `client/src/pages/ProjectIngestionPage.tsx`: project ingestion experience.
- `client/src/App.tsx`: `/mcp-config` and `/ingestion` routes.
- `server/routes.ts`: source-system status/connect, field-mapping and ingestion
  endpoints.

The generic source-system connect endpoint currently checks for credential
presence and then writes `connected` without an upstream provider verification.
Do not use that status as evidence that Monday authenticated, that a board is
readable or that runtime synchronization is working. Reuse useful components,
but replace this behavior and inspect tenant/role enforcement on each route.

Existing SAFe-only descriptions and display lists are not evidence of the
requested editable, methodology-aware mapper or temporal graph.

At the initial catalog inspection, Monday API was in `connect` state. On
2026-10-26 the owner's `MONDAY_API_TOKEN` authenticated a direct API request and
was used to create/read back the private Opportunity Intake board
`18437060319`. This verifies that token's API access and that board only. It does
not verify the customer-owned connect/reconnect/disconnect flow, per-customer
board selection, saved mappings, webhook subscriptions or application sync.

## 2. Proposed Admin navigation

| Section | User purpose |
| --- | --- |
| MCP & Data Connections | See real connection scope, transport and health; connect, test, reconnect or disconnect a permitted source. |
| Import Center | Upload and stage documents/workbooks for an opportunity, case, project or portfolio. |
| Saved Mappings | Create, preview, version, review and reuse field/relationship mappings. |
| Ontology & Lineage | Inspect business entities and how source fields and records mapped into them. |
| Runs & Audit | See ingestion, validation, synchronization and graph-projection results and exceptions. |

Do not label API runtime access as a working MCP connection. A Replit Agent
workspace connection, an application's customer connection, its chosen board
scope and runtime sync health are distinct facts. Present the actual transport
and capabilities without exposing credentials.

## 3. Connection and board-selection flow

1. An authorized administrator selects Monday and starts the supported secure
   authorization flow. No pasted secrets in chat, browser storage or ordinary
   database metadata.
2. The server verifies the provider account, permitted workspace/resources and
   required permissions. Record verification outcome/time and safe identifiers.
3. Show the actual accessible workspaces/boards, including pagination, unavailable
   resources and permission errors. Do not substitute sample board names.
4. The administrator selects the intended board(s) and business purpose:
   opportunity/case intake, portfolio execution, project methodology plan, or
   approved relationships/insights. Preserve one plan board per project.
5. Load actual column IDs, types, labels, relationships and representative
   authorized records. Continue into the shared mapping workflow.
6. Show separate states for authorized, unconfigured scope, unmapped, ready to
   import, actively syncing, paused and failed. A stored `connected` string is
   not a successful health check.

Disconnect stops/reconciles this application's jobs/subscriptions and invalidates
its authorized source access. Revoke the specific grant where supported and
appropriate. Do not delete Monday boards, canonical VRO records, documents,
historical graph facts or audit evidence. Do not disconnect another tenant's
connection or the developer's unrelated workspace integration.

Connecting a different account/board must re-check scope and mapping compatibility;
never reuse another account's column IDs or saved mapping automatically.

## 4. Shared import and mapping workflow

```text
Choose connected board OR upload document/workbook
  -> identify business destination and delivery methodology
  -> parse/stage source with evidence locations
  -> choose/create saved field + relationship mapping
  -> preview converted values and proposed record changes
  -> validate, resolve missing references and review conflicts
  -> save/version mapping separately from applying data
  -> authorized apply to canonical VRO records
  -> durable temporal-graph projection
  -> inspect results, lineage and exceptions
```

### Source and destination

- Support opportunity, Business/Investment Case, project and portfolio contexts.
- Existing screen upload entry points should open this central workflow with
  context preselected, not start a second importer. The old direct-upload
  workflows should be replaced only once functional parity is verified.
- Keep existing attachments, associations, file access and evidence links intact.
- For a file, distinguish “retain as supporting evidence,” “create records” and
  “update existing records.” A document upload alone must not silently create
  financial facts or advance an approval stage.
- For Excel, select workbook/sheet/header/rows and record keys; use templates and
  instructions where already required. Preview all intended sheets and
  relationships rather than only a convenient first worksheet.
- Handle supported documents/images with explicit extraction status and page,
  slide, sheet, row or region evidence locations. Do not claim OCR/extraction
  succeeded for unsupported, encrypted, malformed or unreadable files.

### Mapping design and persistence

Persist mappings server-side, scoped to company, source account/workspace/board
or file profile, schema version, destination type and methodology.

Each mapping records:

- Source stable field/column ID and current label/type.
- Target canonical ontology field or relationship, with business label.
- Approved conversion/lookup, units, currency, reporting period and requiredness.
- Entity key/update semantics and relationship resolution, including segment,
  Value Stream, Business Case, project and multiple KPI references.
- Missing, invalid, duplicate and conflicting value handling.
- Version, owner/reviewer, status, creation/change times and validation examples.
- Source schema fingerprint and change/drift detection.

Allow editing and testing a draft mapping. Saving a mapping does not apply source
data. Reuse only compatible approved mappings; never silently reinterpret a
Waterfall phase as a SAFe PI or treat a source approval label as a VRO decision.
Do not execute arbitrary user-entered code as a transformation.

Preview create/update/unchanged/rejected counts and representative before/after
values with source evidence. Verify permissions, lifecycle rules, protected
financials, row identities and cross-tenant references before apply.

Keep imported source values separate from human planning edits and proposed
source corrections. Re-uploads and source retries must not duplicate records.

## 5. Apply and graph behavior

Record the source snapshot, mapping version, validation result, reviewer and
applied change set. Commit canonical changes atomically where practical and
use durable projection/outbox processing for graph updates.

Expose distinct `staged`, `validated`, `applied`, `graph pending`,
`graph projected` and `failed/partial` outcomes. Never display graph success
because a file merely uploaded or a mapping was saved.

For each resulting entity or relationship, preserve source identity, evidence
location, original value, conversion, canonical value, mapping version, source
revision and effective/recorded times. Retain corrections rather than replacing
history. Keep AI suggestions distinct from adopted facts and signed decisions.

## 6. Ontology and lineage explorer

Provide two clearly distinguished views:

1. **Ontology:** available business entity/relationship types and field
   definitions, including methodology profiles and requiredness.
2. **Mapped data:** actual imported entities/relationships and their source,
   mapping, validation and temporal lineage.

Selecting an item should show its business definition, current canonical fields,
linked source board/file, field-by-field mappings and transformations, record
relationships, validation exceptions and import/evaluation history.

Support drilling from a project/KPI/case to its source row or permitted evidence;
and from a source field to affected canonical fields/entities. Include as-of
history where supported by the temporal graph. Clearly show unmapped or
graph-pending records rather than drawing fabricated nodes.

Permission-filter graph traversal and source drilldowns. Keep credentials,
private provider tokens and unauthorized personal/sensitive content out of the
client-facing proof view.

## 7. Confirmed Import Center permissions

Administration of connections and approved mapping configuration is privileged.
The owner selected **“Admins and authorized editors (recommended)”** when asked
who may submit files through the central Import Center.

Admins manage source connections and approved mappings. Authorized editors may
submit files using approved mappings and the existing review process. Submission
does not authorize editing source credentials, approving a mapping, applying
protected changes, approving funding or bypassing the Action Inbox.

Enforce company scope and role permissions server-side. Read-only users cannot
submit imports. Disconnect/delete/credential operations, source-field changes
and imports require explicit authorization, not just hidden buttons.
This is a confirmed requirement, not evidence that runtime enforcement is built.

## 8. Checklist and Linear traceability

Extend existing features rather than create a duplicate backlog:

| New requirements | Existing feature / issue | Acceptance focus |
| --- | --- | --- |
| ADM01–ADM04 | F04 / INN-402 | Central Admin connection UX, real verification, tenant-owned authorization/disconnect and actual board selection. |
| ADM05–ADM08 | F02 / INN-400 | Persisted versioned mappings, central upload registry, shared preview and governed apply/projection. |
| ADM09 | F03 / INN-401 | Clickable ontology and source-to-canonical temporal lineage. |
| ADM10 | F08 / INN-406 | Real jobs, exceptions, audit, schema drift and graph-projection health. |
| ADM11 | F07 / INN-405 | Authorized admin/import roles, safe connection handling and evidence visibility. |
| ADM12 | F10 / INN-408 | Rehearsal proving the complete flow, persistence, disconnect and isolation. |

## 9. Required acceptance rehearsal

Use an authorized test scope with real source read-back, not seeded connection
badges:

1. Connect Monday and demonstrate a provider-verified account.
2. Select a real board; preview its columns and records.
3. Create/save a mapping, reload and show that it persists.
4. Import selected rows, review changes and apply through the right authority.
5. Show canonical records and the graph projection, then click through lineage.
6. Upload a representative Excel workbook and a supporting document through the
   same center; demonstrate sheet/entity matching and evidence retention.
7. Re-import unchanged inputs; show no duplicates.
8. Change a source schema; show mapping drift and review rather than bad writes.
9. Disconnect; show stopped access/sync with preserved history and documents.
10. Connect a different account/board; require scoped mapping verification.
11. Prove tenant and role isolation and that protected approvals/actuals cannot
    be overwritten by source labels or uploaded values.

Keep all ADM requirements open until functioning UI, persistence, runtime
authorization and end-to-end evidence satisfy these checks.
