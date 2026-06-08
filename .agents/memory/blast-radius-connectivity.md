---
name: Blast-radius / service-dependency connectivity floor
description: Why AI-generated observability graphs read as "weak cross-links" and the floor that fixes it.
---

# Blast-radius dependency graph connectivity

The Operational Health blast-radius view draws the per-tenant `services` /
`service_dependencies` graph, and `computeBlastRadius` traverses it.

**Symptom:** "weak cross-links" / most services show an empty blast radius.
**Root cause:** the AI-generated observability catalog produces many services but
a *sparse* dependency list, leaving a large fraction of services with zero edges
(isolated nodes). An isolated node has no blast radius and the graph reads as
disconnected.

**Rule — edge direction:** an edge is `upstreamId -> downstreamId` and the BFS
means "when upstream breaks, downstream is affected." So the MORE-foundational
service (higher tier index, tier-3 = shared infra) must be the **upstream** of a
less-foundational consumer (tier-0 = customer-facing). Get this backwards and
the blast radius propagates the wrong way.

**Rule — a connectivity floor must BRIDGE, not just de-isolate.** Guaranteeing
"no zero-degree node" is not enough: if you connect an isolated node to another
*isolated* node you create a disconnected island. Connectedness must DOMINATE
target selection (prefer an already-connected target across all valid-direction
tiers) so isolated nodes merge into the existing component. Verify with a
connected-component count, not just an isolated-node count.

**Why:** users judge the graph by whether clicking a service shows a meaningful
cross-service blast radius; islands and isolated nodes both defeat that.

**How to apply:** keep the floor a *pure function of the current graph* so it is
deterministic + idempotent (re-run adds nothing once every node is connected),
dedupe by upstream->downstream pair (and reverse), write through
`storage.scoped(configId)`, and wire it into the observability apply/reconcile
paths so new + replayed tenants self-heal. Curated/well-connected seeds are a
natural no-op.
