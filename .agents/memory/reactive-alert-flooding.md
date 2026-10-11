---
name: Synthetic activity and observed metric alerts
description: Distinguish populated synthetic planning data from random runtime automation and genuine telemetry.
---

Synthetic planning data is part of the populated demo portfolio, but random demo activity must not persist interventions, memories, patterns, or business-data drift, or execute autonomous actions. Deterministic modeled prompts may persist only as clearly labeled, non-actionable records; never fabricate approval, dismissal, execution, or outcome evidence. Local-only action memories must be local-only in behavior as well as storage.

**Why:** Plausible-looking decision fields can be mistaken for real owner evidence even when the prompt text is synthetic. Independent client scenario and metric loops and a server simulator can also produce output without any observed tenant event.

**How to apply:** Keep deterministic, labeled initialization separate from periodic random simulation. Use an explicit modeled state, exclude modeled prompts from observed-alert and decision counts, and clear only known generated placeholder decisions during repair. Preserve genuine owner actions, real telemetry, and server tenant/project validation.