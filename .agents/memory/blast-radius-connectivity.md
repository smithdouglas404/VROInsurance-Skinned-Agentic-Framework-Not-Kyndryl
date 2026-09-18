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
*isolated* node you create a disconnected island. Enforce a single component
(union-find bridge pass), not just an isolated-node count.

**Rule — de-isolation (degree>=1) is STILL not enough; you need a MESH.** A thin
tree where every node has one edge still reads as "not linking" because a node
only scopes a blast radius if something DEPENDS on it (it must be an *upstream*).
A degree-1 leaf consumer has zero downstream → clicking it shows nothing. Fix is
density, not just connectivity: (1) each service depends on ~2 more-foundational
services (TARGET_UPSTREAM=2), ranked nearest-tier then fewest-dependents for even
fan-out; (2) explicitly guarantee every non-top-tier service has >=1 dependent
(non-empty blast radius). Top consumer-tier (lowest tier index) nodes stay
leaves by design — they sit atop the stack. Verify with `nontop_no_blast = 0`,
not just isolated = 0.

**Rule — rendering matters too.** Even good data reads as unlinked if edges are
near-invisible. In the selected state, keep non-blast edges visible (~0.3
opacity, not 0.18) so the topology stays legible while the blast path highlights.

**Why:** users judge the graph by whether clicking a service shows a meaningful
cross-service blast radius; islands and isolated nodes both defeat that.

**How to apply:** keep the floor a *pure function of the current graph* so it is
deterministic + idempotent (re-run adds nothing once every node is connected),
dedupe by upstream->downstream pair (and reverse), write through
`storage.scoped(configId)`, and wire it into the observability apply/reconcile
paths so new + replayed tenants self-heal. Curated/well-connected seeds are a
natural no-op.

# Operational selections must retain related data

Do not fix broad highlighting by reducing operational scope to directly owned
services. Preserve recorded transitive dependencies and shared services across
projects; selection must follow those relationships without rewriting them.

**Why:** densification combined with endpoint-based highlighting made cyclic
graphs appear universally affected. A direct-only redesign would hide legitimate
cross-project incident relationships rather than repair the selection.

**How to apply:** distinguish traversal highlights from recorded incident severity.
Use the same related-service scope for severity counts and their incident details,
and retain a direct/dependency breakdown. A dense graph alone is not evidence that
every connection represents a separate active incident.

# Dependency exposure is not customer or financial exposure

Do not convert service tiers or dependency scores into customer counts or hourly
revenue. Unknown user and financial impact must stay unavailable, including when
displaying older saved simulations. Present tier/path scores as relative model
priorities, never outage probabilities or percentages of affected customers.
**Why:** service-based estimates invented a customer and dollar baseline, then
summed shared dependencies as though each represented distinct customers/revenue.
This made a topology simulation look like measured business impact.
**How to apply:** preserve graph reachability and scope, use recorded service
counts, disclose ranking assumptions, and keep generated incident narratives from
claiming confirmed financial loss, failover spend or ROI without sourced inputs.
