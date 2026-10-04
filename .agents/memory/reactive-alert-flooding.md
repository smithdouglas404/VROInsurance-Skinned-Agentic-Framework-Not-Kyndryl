---
name: Synthetic activity and observed metric alerts
description: Distinguish populated synthetic planning data from random runtime automation and genuine telemetry.
---

Synthetic planning data is part of the populated demo portfolio, but random demo activity must not persist interventions, memories, patterns, or business-data drift, or execute autonomous actions. Local-only action memories must be local-only in behavior as well as storage.

**Why:** Independent client scenario and metric loops and a server simulator can produce plausible-looking output without any observed tenant event. Legacy fixture IDs caused correctly rejected ownership failures; loosening ownership validation would conceal the wrong data source.

**How to apply:** Keep deterministic, labeled initialization separate from periodic random simulation. Exclude labeled modeled telemetry from automatic observed-breach checks. Preserve real telemetry handling, explicit user actions, and server tenant/project validation. Investigate all independent producers rather than adjusting standard SPI/CPI thresholds to hide generated breaches.