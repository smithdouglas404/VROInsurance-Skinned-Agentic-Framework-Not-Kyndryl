---
name: Deployment image size limit
description: Why publishes fail with "image size is over the limit of 8 GiB" and how the ignore rules keep the payload small
---

The deployment image for this project hovers near Replit's 8 GiB cap (heavy nix base: nodejs-20 + python-3.11 + postgresql-16 modules, ~700 MB node_modules). A publish can fail with `image size is over the limit of 8 GiB` at the very end of an otherwise-successful build.

**Why:** The controllable lever is the workspace payload shipped in the Repl layer. Gotcha: in `.dockerignore`/`.gitignore`, a bare `*.sql` only matches files at the repo ROOT — nested dumps (e.g. `attached_assets/*.sql`, 130 MB) still ship unless given their own pattern.

**Workflow-log flood:** A publish also failed with `failed to push repl layer: io.Copy(.../workflow-logs/...): read/write on closed pipe` — the background demo simulator (12s tick, several console.log lines per tick) grew `.local/state/workflow-logs/*/start_application.shell.exec.0` to 14 GB and the layer push choked copying a still-growing file. Per-tick simulator chatter is now gated behind `SIM_VERBOSE`; keep it off by default and never add unbounded per-tick logging to background loops. If this recurs, truncate the workflow-log files and silence the spammer. Second offender found later: the express request logger appended the FULL JSON response body to every /api log line (~40 MB/min); bodies are now truncated to 120 chars in the logger — keep that truncation.

**How to apply:** If a publish fails with the 8 GiB error, audit the shipped payload (walk the tree honoring `.dockerignore`) and add explicit patterns for nested bulk files. Dev-only dirs already excluded: `.local`, `.cache`, `.config`, `scripts/data-imports`, `screenshots`, `*.log`, `attached_assets/*.{pdf,zip,sql,...}` (top-level only). Never put new bulk source files at attached_assets top level without a matching ignore pattern; runtime assets go in attached_assets subdirectories.

**Publish exclusion policy:** Keep local-only Agent state, caches, browser profiles and Git history explicitly excluded in both `.replitignore` and `.dockerignore`.

**Why:** This workspace accumulates multi-gigabyte development state that the application does not need. Cover both publishing snapshots and Docker contexts without deleting local state or source documents. A successful local build alone does not establish what a remote publishing attempt included or why it failed.
