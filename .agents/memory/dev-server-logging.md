---
name: Development server error logging
description: Keep browser runtime reports from shutting down the application server.
---
Vite's logger must not terminate the server on every error message.

**Why:** The runtime-error overlay forwards browser reports through Vite's logger, including generic reports without a stack. Treating those log calls as fatal shut down the API and left previews unable to load data.

**How to apply:** Preserve error logging and overlays; let actual startup failures reject normally. Do not add process termination to logging callbacks.
