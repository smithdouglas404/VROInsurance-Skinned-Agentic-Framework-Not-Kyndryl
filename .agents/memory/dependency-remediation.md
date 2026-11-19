---
name: Dependency remediation constraints
description: Canonical package graph and multipart boundary behavior to preserve during security upgrades.
---

**Rule:** npm and its lockfile are the canonical dependency graph for this application. Do not introduce a second root lockfile without an explicit package-manager migration.

**Why:** The application's run/build tooling uses npm. An unused pnpm lockfile retained divergent vulnerable versions and caused scans to report a different graph from the application's installed dependencies.

**How to apply:** Update and verify the npm lockfile and actual parent-to-dependency runtime resolution. Do not infer the active package manager merely from leftover dependency-store directories.

**Rule:** Keep registry lockfiles portable without bypassing Replit's managed package firewall.

**Why:** Managed installation can write Replit-internal tarball URLs into a lockfile. A warm local install succeeds while GitHub-hosted runners cannot reach those URLs.

**How to apply:** Use npm's registry-resolution omission option when regenerating the lockfile through the managed installer. Preserve exact versions and integrity hashes, verify no internal-only URLs remain, and distinguish local validation from an actual clean external CI run.

**Rule:** A security-driven Node runtime upgrade must cover CI jobs as well as Replit and the package engine constraint.

**Why:** Local verification can pass on the new runtime while CI still selects an older, unsupported Node release and fails immediately.

**How to apply:** Check every runtime selector and test the CI configuration alongside the application runtime, rather than assuming the development module controls CI.

**Rule:** Multipart upgrades must preserve the advertised inclusive upload limit, tested both at the cap and one byte above it.

**Why:** Newer Multer compensates internally for Busboy's equality threshold. Carrying forward an older extra-byte allowance silently widened the application's accepted upload size.

**How to apply:** Keep browser and server limits aligned, test the real multipart parser, and remove obsolete compensations rather than weakening boundary assertions.
