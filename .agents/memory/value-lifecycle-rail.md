---
name: Value lifecycle rail
description: Allianz cockpit lifecycle visual and the intended relationship between Skills, agents, recommendations and human review.
---

Use the Allianz light palette and the connected horizontal capsule rail (Discover → Plan → Execute → Measure → Optimize), with directional arrows between stages. Show the relevant Skill/agent involvement across the stages. Optimize combines Skills and AI recommendations, but proposed business-record changes still go to the Action Inbox for human review; the agent must not silently write them. Keep the Opportunity → Business Case → Project record flow distinct from value streams, which are cross-cutting value propositions. Keep the cockpit compact and readable; preserve the current AI Insights panel while the owner reviews it.

**Why:** The owner explicitly prefers the connected reference rail in Allianz colors, wants Skills and agents visible throughout the lifecycle, and expects Optimize recommendations to follow human review. The owner also approved “Unified Workbench” as the name for the shared VRO shell. Earlier screens confused value streams with business-record stages and introduced excessive scrolling.

**How to apply:** Use “Unified Workbench” for the shared VRO shell and reuse this visual language across related screens without forcing every workflow into the same layout. Keep project and value-stream hierarchies distinct. Do not treat visual Skill markers as proof of runtime execution or approval behavior.

Record workspaces should open as separate, full application views from the bottom navigation rather than being squeezed into the cockpit's central panel. Opportunity, Business Case, and Project each need their own record-focused screen; the cockpit center stays focused on portfolio/value-realization metrics and links to relevant work. A Project workspace may show its already-associated Business Case read-only, but must not offer creation of a new Opportunity or Business Case from that record view.

**Why:** The owner said the cockpit middle should summarize value-stream-linked projects and objective impact, while detailed record work needs room for value, financial, delivery, and evidence context. Mixing creation actions into a Project view obscures the record relationships and encourages the wrong lifecycle transitions.

**How to apply:** When designing a record route or bottom-navigation destination, give that record type its own full workspace and use existing captured fields. Show missing fields as unavailable; don't fabricate values or silently create related records. Keep the linked Opportunity → Business Case → Project relationship visible without conflating the screens.
