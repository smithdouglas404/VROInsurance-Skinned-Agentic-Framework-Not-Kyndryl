---
name: Reactive metric alert flooding
description: Why the dashboard spams SPI/CPI/OKR alerts and where the de-dup lives.
---

# Reactive metric alerts: two parallel systems

There are TWO independent reactive systems that both create `interventions`:

1. **Client demo simulator** — `client/src/lib/agentOrchestrator.ts` runs a loop
   every 60s that picks a RANDOM metric and assigns a RANDOM value (0.6–1.0 for
   perf indices, 5–30 for velocity), then calls `simulateMetricChange` →
   `reactiveMetricMonitor.ts`. This is a *demo*, not real telemetry.
2. **Server watcher** — `server/reactiveMetricWatcher.ts` (`runPeriodicMetricCheck`)
   reads real `project_metrics` and already de-dups within a 5-min window.

**Flood cause:** SPI warning band is `< 0.95` (critical `< 0.85`), so a random
0.6–1.0 value breaches ~87% of the time. The client monitor originally emitted a
fresh alert on EVERY breach tick (no cooldown), so SPI/CPI/OKR flooded.

**Why:** thresholds are the standard SPI/CPI convention and are NOT the bug — the
missing de-dup on the client path is.

**How to apply:** de-dup for the client path is a pure policy in
`client/src/lib/breachAlertPolicy.ts` (`decideBreachAlert`) — one alert per
*incident* (first breach → recovery), re-firing only on a NEW severity high or
after cooldown, keyed by `projectId::metricId`. If alerts still flood, check the
demo loop cadence/value range in agentOrchestrator, not the thresholds.
