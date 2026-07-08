---
name: Deployment image size limit
description: Why publishes fail with "image size is over the limit of 8 GiB" and how the ignore rules keep the payload small
---

The deployment image for this project hovers near Replit's 8 GiB cap (heavy nix base: nodejs-20 + python-3.11 + postgresql-16 modules, ~700 MB node_modules). A publish can fail with `image size is over the limit of 8 GiB` at the very end of an otherwise-successful build.

**Why:** The controllable lever is the workspace payload shipped in the Repl layer. Gotcha: in `.dockerignore`/`.gitignore`, a bare `*.sql` only matches files at the repo ROOT — nested dumps (e.g. `attached_assets/*.sql`, 130 MB) still ship unless given their own pattern.

**How to apply:** If a publish fails with the 8 GiB error, audit the shipped payload (walk the tree honoring `.dockerignore`) and add explicit patterns for nested bulk files. Dev-only dirs already excluded: `.local`, `.cache`, `.config`, `scripts/data-imports`, `screenshots`, `*.log`, `attached_assets/*.{pdf,zip,sql,...}` (top-level only). Never put new bulk source files at attached_assets top level without a matching ignore pattern; runtime assets go in attached_assets subdirectories.
