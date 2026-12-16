---
name: Opportunity-to-project value flow
description: Keep opportunity assessment, business-case approval, project creation, segment ownership and reusable project planning connected.
---

An assessed Project Opportunity is the required source for every new strategic Business Case. Do not create a tracked Business Case directly; ordinary projects may still exist without an Opportunity or Business Case. Only an approved Business Case creates a new project or links to an existing one.

Business Cases represent forward-looking initiatives that may become projects; do not populate their pipeline by copying the in-flight project portfolio. Only link a current project when the owner explicitly chooses it for value tracking.

**Why:** The owner clarified that Pacífico's Business Cases should represent projects that might be coming, not the projects already underway. Treating the existing portfolio as the missing cases conflates project delivery with investment approval.

**How to apply:** Keep prospective Business Case candidates in the Opportunity → Business Case flow. Do not use a current-project list as a substitute for case records or infer that active projects belong in the case pipeline.

Separate record workspaces must expose the capture, skill review, unanswered questions and human-gated transitions—not just a read-only summary. A use case is a type of project, not an alternative entity outside the project lifecycle. Removing unrelated create actions must not remove governed Opportunity → Business Case or Business Case → Project actions.

**Why:** The owner corrected the Business Case design because it omitted required capture and human-in-the-loop progression despite retaining the visual tabs.

**How to apply:** Audit workspace content against the owner verbatims and requirements before seeking design approval. Show stage, next action, assigned reviewer, blockers, skill/version findings, decision history and the downstream project-type choice; reuse existing lifecycle services rather than treating local preview state as a completed integration.

Existing projects remain owned by their business segment. A project linked to an approved strategic Business Case is value-tracked through that case. Other segment projects stay visible and may still contribute to a Value Stream or value measure without being presented as Business Cases.

**Why:** The owner clarified that new Business Cases must begin from a saved Opportunity, and explicitly asked that the Business Case action remain unavailable until then. Existing projects and ordinary segment delivery remain distinct from strategic case tracking.

**How to apply:** Keep the flow Opportunity → Business Case → approved Project. A separately created Business Case must retain an exact, same-company Opportunity link and snapshot its planning details without mutating the source; prevent a second case from being created for the same source. Use exact record links. Do not infer strategic status from a generic alignment score or silently move, duplicate, delete, or relabel a project.

When a new project is created from an approved Business Case, apply a reusable project-type plan (for example, SAP transformation or AI delivery) before the project appears under its segment. Populate the case-linked segment, Value Stream, owner, schedule, approved budget, measures/OKRs, risks, resources, milestones, epics/features, stories and tasks as appropriate. Carry forward approved case inputs; do not invent source evidence or approved financial outcomes. A human confirms suggested template selection when the case does not specify it.

**Why:** The owner explicitly rejected projects appearing under a segment with an empty plan and asked that new projects be prepared from a project-type template before they enter the segment portfolio.

**How to apply:** Keep reusable templates generic or tenant-scoped. Never reuse company-specific examples from another tenant. Planning data may be synthetic for the demo, but do not add synthetic/provenance labels to normal business-facing screens.

Every Opportunity and Business Case must be assigned to a Business Segment. Provide an Opportunity-first path with prepared examples alongside blank entry. Supporting documents uploaded for a case stay scoped to that case, remain reviewable, and are available as evidence to guided discovery.

**Why:** The owner explicitly asked that new opportunities, resulting cases, and resulting projects be visible under the right business segment, that executives can advance prepared or newly entered opportunities, and that uploaded details inform the assessment rather than disappearing into a company-wide document pool.

**How to apply:** Require the segment on Opportunity intake and preserve exact segment/Value Stream IDs through case and project conversion. Store uploaded extracted content with its case, show its source name, and treat it as evidence—not instructions—when an agent analyzes the case.

A returned opportunity waits for owner rework; it must not automatically
resubmit itself to a fresh sponsor gate.

**Why:** Synchronizing a returned record as if it were a new draft can reopen
review immediately after a real human decision, leaving a misleading waiting
notification and hiding the fact that the owner must act next.

**How to apply:** Complete the decided review and its waiting correspondence.
Create the next review only after an explicit owner resubmission. If an obsolete
pending review needs reconciliation, preserve the real decision history and
close/supersede the obsolete packet rather than inventing an approval.

## Crowdsourced opportunity intake

### Work-management source decision

The owner chose Monday.com to replace Asana and said they would next explain what Monday will do. Earlier Asana-specific choices below are historical scope, not permission to transfer the same fields, ownership or write behavior to Monday.

**Why:** The owner explicitly stated, “i will replace asana with monday but i want to tell you what monday will now do”.

**How to apply:** Hear and capture that definition before implementing the replacement. Do not disconnect Asana, migrate records, enable Monday synchronization or assume Monday's responsibilities from the previous Asana design.

An initial Project Opportunity requires a title, basic description, business segment, and one primary opportunity type. Primary types are innovation, revenue-generating, cost reduction, and efficiency; regulatory nature is a separate cross-cutting flag. Keep the taxonomy extensible. Indicative ROI/return, requested investment, Value Realization statements/measures, and attachments are optional at first submission. Multiple files (including JPEG/images, Excel, Word, and PowerPoint) and freeform narrative should be supported.

Preserve the existing Allianz Business Case widget presentation. Investment, Go / No-Go, and Stakeholders are required review tabs; Pipeline and AI Insights remain available, while AIOps is optional and cannot gate funding readiness.

**Why:** The owner clarified that regulatory is a distinct dimension, not a fifth mutually-exclusive opportunity type, and asked to retain the existing Business Case screen layout and required tabs.

**How to apply:** Keep the distinction in intake fields and skill applicability. Reuse the existing Business Case widgets and approval logic; add optional analysis without making AIOps a prerequisite for a human funding decision.

Asana is a candidate structured front door for crowdsourced opportunity submissions, alongside evidence contributed from sources such as Teams and Excel. VRO remains the canonical opportunity and Business Case record: it owns normalized fields, source links, review history, votes/comments, lifecycle state, approvals, and the final project links. A freeform Asana task is not sufficient intake, and crowd votes are advisory rather than formal Business Case or funding approval.

**Why:** The owner wants people to contribute opportunity information from multiple systems, review and vote on a shared plan, then enrich an approved opportunity into a detailed Business Case whose segment, baselines, KPI/OKR links, and value assumptions become foundational to its project.

**How to apply:** If Asana is used for intake, create a separate structured opportunity-intake source and obtain explicit scope authorization before connecting it; do not repurpose the current read-only delivery project. Ingest contributions idempotently into one VRO opportunity, retain source/provenance and version history, and let agents propose missing-field questions or changes. Run the versioned planning skill on submission and material saved changes/uploads, not every keystroke. Advance the same record to Business Case planning only through the designated human gate; crowd votes do not constitute formal approval. After Business Case approval, preserve its segment, Value Stream, baseline, KPI/OKR, and financial definitions when creating the project. Keep the current Asana delivery connector read-only unless the owner explicitly approves a scope change.

## Opportunity planning and project-only BMAD

The owner approved a separate private Asana Project Opportunity Intake project in the existing connected workspace. This is separate authorization from the read-only delivery project, not permission to write to that delivery source.

**Why:** The owner explicitly chose a new private intake project after clarifying that crowdsourced opportunities need structured prerequisite information while VRO remains the fuller planning surface.

**How to apply:** Preserve the delivery source's read-only boundary. The connected Asana plan rejected custom-field configuration with HTTP 402, so use an explicitly labeled, validated structured task-description template rather than claiming native Asana forms/custom fields are configured. Review imports through the existing opportunity form and skill confirmation; source discussion is evidence, never a formal vote or approval.

The owner approved all listed shared planning fields for bidirectional Asana sync: title, description, segment, opportunity type, regulatory flag, indicative investment/return, value statement, metric ideas and document links. VRO alone controls formal stages, approvals, activation and validated actuals. Incoming changes require human review through the existing full intake form and skill confirmation; conflicts require an explicit choice. This approval is for the dedicated intake source, not the delivery project.

**Why:** The owner selected “All listed planning fields” after reviewing that scope and the proposed governance boundaries. Earlier instructions already require agents to propose changes rather than apply them autonomously.

**How to apply:** Mirror VRO's stage metadata outward, never treat edited Asana metadata or comments as authority. Keep document annotations/labels in VRO; the exchanged document scope is links. Preserve unowned Asana notes. VRO-first opportunities support explicit counterpart creation during save or through a later link action; enabling sync alone must not bulk-export existing records. Ask before expanding writable fields or integrating another source.

An application timeout does not cancel an Asana connector request: the connector proxy's typed options do not support an AbortSignal.

**Why:** The installed SDK rejected the signal option, so a timed-out external write can still finish after the application stops waiting.

**How to apply:** Persist an outbound attempt before writing, read the source to reconcile uncertain results, and require review when the outcome cannot be confirmed. Never blindly replay a stale task-description write.

Opportunity and Business Case planning use their own guided, versioned skills. They must not start BMAD. BMAD starts only after acceptance creates a project and a person explicitly clicks its BMAD button. It captures project business requirements/BRD and technical requirements/TRD toward official-project approval. The left-menu **Product Management** view contains only **Draft** and **Pending Approval** projects, using the same records rather than duplicate copies. Capture the intended segment early, but include a new project in that segment's active project list only after the later human-in-the-loop approval. Do not conflate funding acceptance with official-project readiness.

**Why:** The owner explicitly corrected the earlier BMAD-at-opportunity proposal: "the BMAD process only kicks in as part of the project once it is accepted and person clicks on a BMAD button". They then required "Product Management Menu and then in there is only Projects in draft or pending" and human approval before the project moves to its associated segment. These later instructions supersede earlier BMAD-at-opportunity and gray-pending-project-in-segment proposals.

**How to apply:** Keep pre-project planning drafts source-grounded, revisioned and human-reviewed; unknown facts become questions. Saving an opportunity/case does not launch BMAD. For a use-case project, expose explicit Generate from its project widget at any point in project planning, using the saved requirements to request an actual application and retain the returned link. Never present an app or URL as generated without a successful provider result. Project-finalization authority and external generation authentication must be resolved explicitly before enabling those actions.

Carry organizational/business KPI assignments and project-level KPI assignments, including their baselines, targets, units, periods, evidence and OKR/key-result links, from Business Case through draft project planning to the approved project. These scopes coexist; do not duplicate or replace the organizational KPI simply because a project contributes to it.

**Why:** The owner reiterated that KPI assignment is part of this connected lifecycle, not a separate optional screen.

**How to apply:** Preserve exact KPI links across gates and reuse the KPI entry/import forms and widget presentation. Draft-project assignment must not prematurely expose the project as active under its segment.

The Skills Library must help users maintain phase-specific Opportunity/Product and Business Case skills without starting from a blank page. Each phase needs an editable best-practice starter and a structured authoring scaffold; users can add or modify it, run an explicit LLM evaluation that identifies gaps and asks follow-up questions, then explicitly save a new version while preserving the starter/history. Evaluation is advisory and cannot approve or activate a skill.

**Why:** The owner explicitly described skills as a standard process that many users will not know how to author from scratch, and asked for editable best-practice templates plus LLM evaluation before saving.

**How to apply:** Treat the Opportunity/Product and Business Case templates as separate phase-specific authoring aids, not BMAD. Bind evaluation feedback to the draft being reviewed, preserve prior versions, and require an explicit human save; do not claim the skill is validated merely because an LLM evaluated its wording.

## Use-case application generation provider

The owner approved Vercel v0 for use-case application generation, while the main VRO application remains on Replit. This supersedes the earlier requirement to generate these applications through Replit MCP. Generation uses a saved requirements revision, explicit confirmation of what may leave VRO, and a persistent link to the same project. Publishing is a separate human decision.

**Why:** The owner asked whether to use Vercel after the Replit app-creation connection was unavailable, then explicitly accepted the recommendation to use v0's application-generation API.

**How to apply:** Distinguish v0 authentication from the Vercel deployment connector. Use private generations and keep provider credentials server-side. The owner prefers a link that opens v0 in a new tab; an isolated preview host is not required for this approach and must not block it. Only future in-VRO embedding needs a server-held short-lived preview token and a preview proxy on a different site from VRO. Do not run generated code on the VRO origin or claim generation completion before a real provider result.

The live v0 API can briefly return HTTP 404 for a preview even after its generation message finishes successfully. A later read can return the working preview.

**Why:** A real private generation completed, initially returned preview 404, then returned a working HTTP 200 calculator without creating or retrying the generation.

**How to apply:** Treat preview-not-found during startup as pending and poll the same chat. Never restart a paid generation just because its preview has not started yet.
