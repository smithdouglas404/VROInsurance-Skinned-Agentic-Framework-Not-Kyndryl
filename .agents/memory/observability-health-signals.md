## AIOps demo presentation and isolation

The owner wants the normal project-linked operating experience used for Tokio Marine, not an evidence-audit replacement with all governance cards unassessed and no automation activity. Do not display the whole-tenant audit panel on AIOps & Observability.

**Why:** The owner explicitly rejected that audit panel and the newly introduced unassessed/not-run presentation while preparing a Prudential demo.

**How to apply:** Keep operating projections deterministic, scoped to the selected tenant's own projects/services, and read-only. Preserve projection provenance internally without presenting projected runs as stored execution history. Pin project links to their tenant. Do not copy Tokio Marine records or update Prudential's saved business data to reproduce the presentation.
---
name: Observability health signals (blast radius / predictive risk)
description: Why generated tenants showed all-green topology + zero predictive-risk, and the run-once-then-replay pattern that fixes it.
---

# Observability is two layers — catalog vs. health signals

The Operational Health / AIOps pages have TWO independent data needs, and a tenant
can have one without the other:

1. **Catalog** — services + dependencies + SOPs. Generated per tenant by the
   observability generator. It creates every service `status:"healthy"` and
   creates NO incidents and NO deploy gates.
2. **Health signals** — degraded/down service statuses + incidents + deploy
   gates. These drive the blast-radius simulator colors AND the Predictive Risk
   panel.

**The trap:** Predictive Risk is REAL pure compute over `incidents` /
`deploy_gates` / `services.status`. With only the catalog seeded, every generated
tenant computes genuine zeros and an all-green topology — it *looks* fake/broken
but the ontology is real; it just has no signals to compute over. Historically
only the curated Tokio Marine seed had signals, so only Tokio looked alive.

**Fix shape (mirror the other white-label passes):** a deterministic, credit-free
generator seeded by a hash of `config_id` derives degraded/down + incidents +
gates from the tenant's OWN services/deps/projects. Wired as a non-blocking step
of the single enrichment entry point so EVERY future tenant gets it, plus a
one-time backfill route for existing tenants.

# Replay-safety is the easy thing to get wrong here

First attempt used an all-or-nothing guard ("skip if any signal already exists").
That is NOT replay-safe: a run interrupted after writing statuses but before gates
is skipped forever, leaving the tenant permanently half-seeded.

**Correct pattern (now in place):**
- A "fully applied" marker in `grounded_facts` (alongside the other
  `*GeneratedAt`/`*NamedAt` markers). Skip only when the marker is set.
- Until marked, RECONCILE to the deterministic plan: add only the missing
  statuses/incidents/gates, deduped by a STABLE key (incident = serviceId+title,
  gate = serviceId+changeRef; both deterministic because the plan is seeded by
  config_id). A half-finished run completes on the next pass; a finished run adds
  zero.
- Only set the marker after a clean, complete reconcile.

**Curated seeds opt out by setting the marker themselves.** The reconcile would
otherwise layer its generic plan on top of a hand-authored seed (different
titles ⇒ not deduped ⇒ duplicates). The curated seed writes
`healthSignalsSeededAt` so the generator never touches it. Any future curated
observability seed must do the same.

**Why:** matches the established run-once-then-replay convention (realism /
observability catalog / value-stream naming) and survives the destructive
purge+reseed of a white-label re-apply with zero re-spend (signals are
deterministic, so they regenerate identically).

# Adjacent UI bug

The blast-radius SVG graph put click handlers on the node `<g>` but the `<text>`
labels of adjacent nodes overlapped and intercepted clicks on small/dimmed nodes.
Fix: a transparent generous hit-circle inside each node `<g>` plus
`pointerEvents:'none'` on the decorative circles and the label text.

## Do not confuse catalog-backed scenarios with measured telemetry

Real tenant service names and recorded status metadata do not make generated CPU,
environment profiles, cost assumptions, or synthetic weekly trends measured data.
Keep modeled capacity scenarios visibly labeled, disclose their assumptions,
and show capacity-addition costs alongside gross savings and net impact.
**Why:** zero simulated downsizing candidates previously appeared as a confirmed
zero-dollar savings outcome while scale-up costs were omitted; unsupported
historical-utilization language made the model appear to use actual monitoring.
**How to apply:** preserve source disclosure in resource-allocation summaries,
heatmaps, recommendations and page-level framing. Never force a positive savings
number or a more varied status mix merely to make the demonstration look real.

## Incident blast radius is a modeled view, not a stored incident fact

When an incident has no stored blast-radius payload, derive it at read time from
the same tenant's current services and dependencies, and preserve the modeled
provenance in the response. Do not write that calculation back as an observed
incident outcome.

**Why:** topology describes potential propagation, not verified outage impact;
persisting a derived graph estimate would make it look like an observed fact.

**How to apply:** incident details may compute and display service/hop exposure,
but keep user counts and financial impact unavailable unless measured evidence
is supplied.
