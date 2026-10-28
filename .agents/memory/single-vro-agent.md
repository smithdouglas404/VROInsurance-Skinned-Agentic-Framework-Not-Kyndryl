---
name: Single VRO Agent
description: Owner decision on the VRO agent boundary across lifecycle stages.
---

# Single VRO Agent

**Rule:** Use one logical VRO Agent to manage the VRO lifecycle. Opportunity intake, Business/Investment Case review, approved-project planning, KPI/value monitoring and source mapping are stage-specific Skills or jobs of that agent, not separate domain agents. When verifying a Monday-side agent, distinguish board presence and recorded execution from its active state, job triggers, attached skills/version and permissions.

**Why:** The owner explicitly corrected the proposed opportunity-agent and business-case-agent split and said the existing VRO Agent should be extended to manage all these VRO processes. Board metadata and activity logs can prove that an agent is subscribed and wrote output, while agent-management calls may still be denied; neither fact alone proves its full configuration.

**How to apply:** When designing app orchestration or Monday-side pre-validation, preserve one agent identity, governed Skills, audit trail and memory policy. Treat Monday AI as a constrained execution surface; do not imply it shares runtime, memory or approval authority automatically. Verify configuration under the owning Monday identity; until then report only the specific board/activity evidence and the unverified parts.

**Rule:** Opportunity pre-validation is advisory-only. Duplicate matches are candidates for human review, never automatic rejections; a strategic score of 3 or higher never auto-advances an opportunity.

**Why:** The owner identified the prior auto-reject/auto-advance behavior as incorrect and confirmed the corrected Monday job is advisory-only.

**How to apply:** Keep this boundary in the existing versioned VRO skill, typed output schema, prompts and tests. Only an authorized human changes lifecycle or approval state.
