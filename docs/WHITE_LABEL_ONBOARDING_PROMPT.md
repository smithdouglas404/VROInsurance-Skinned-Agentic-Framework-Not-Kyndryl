# White-Label Onboarding Super-Prompt

> **Purpose.** A single, self-contained brief that lets any agent spin up a faithful, fully-skinned demo of this dashboard for a new customer when given only the company name. Every step below is grounded in the existing wizard pipeline; nothing here invents new endpoints or models.

---

## 1. Trigger phrase

Paste this into a fresh agent session, replacing `{COMPANY_NAME}` with the customer's full legal name:

> **Skin a new white-label demo for `{COMPANY_NAME}`. Follow `docs/WHITE_LABEL_ONBOARDING_PROMPT.md` exactly. Do not deviate. Source every datapoint from the company's own filings; fill remaining gaps with web research; hard-wipe the tenant before reseeding.**

Optional follow-on inputs (the agent should still proceed with sensible defaults if any are missing):

- `ticker` — exchange symbol (helps disambiguate similarly-named companies)
- `country` — HQ country (disambiguates global vs local entities)
- `currency` — ISO code (defaults to whichever currency the annual report reports in)
- `locale` — BCP-47 (defaults from currency / HQ country)
- `annualReportUrl` — direct PDF URL of the latest annual report or universal registration document, if known
- `logoFile` — official logo PNG/SVG (otherwise the agent fetches one)

---

## 2. Hard rules (non-negotiable)

1. **Prefer real over invented.** Every primary datapoint (executive names, division revenues, KPI values, OKRs, climate metrics) must trace back to the uploaded annual/URD document or to one of the web-research rounds. The wizard *does* synthesize SAFe scaffolding (sprints, milestones, business-case templates, benchmarks) when the source material does not provide it — that is intentional and acceptable. What is not acceptable is fabricated revenues, headcounts, executive names, or financial figures.
2. **Surface gaps; do not fill silently.** If a required first-class field (CEO, revenue, employees, headquarters, ticker, brand colors) is missing from research, leave it NULL and let the data-quality audit flag it. Do not type a plausible value into the patch endpoint.
3. **Cite where you can.** Tables that have a `source` column (`division_kpis`, `climate_metrics`, `projects`) should be populated with the originating document name or URL. Tables that do not have a `source` column (e.g. `risks`, `alerts`) are exempt.
4. **The canonical seed path is `apply`.** `applyWhiteLabel` runs `purgeConfigData` followed by inserts inside a single DB transaction. It is invoked by three routes: `POST /api/white-label/apply/:id` (manual), `POST /api/white-label/switch/:id` (auto-applies if the target is `draft`/`researched`), and the async research worker (`researchJobProcessor.ts`, after `validateResearchDataPreApply` passes). Never insert tenant data outside this path.
5. **Grounded-fact dashboard writes happen after the apply transaction.** `applyGroundedFactsToDashboard` runs as a non-blocking post-step to fold authoritative figures from the annual report into already-seeded rows. A failure here does not roll back the seed — re-run `POST /api/white-label/extract-grounded/:id` to retry.
6. **Today is the system date.** Use the actual current date for "today" / "as-of" calculations. Do not bake a fixed year into seeds.
7. **One tenant per `config_id`.** All tenant-scoped tables filter by `config_id`. No row may ever reference another tenant's `config_id`.
8. **Re-runs are clean.** If the company already exists in `white_label_configs`, either delete it first (`DELETE /api/white-label/configs/:id` — this also runs `purgeConfigData`) or use `POST /api/white-label/rerun-research` (which deletes-then-enqueues a fresh async job). Never apply on top of a stale tenant.

---

## 3. Operator checklist

Before kicking off, confirm:

- [ ] Full legal name of the company
- [ ] Ticker / exchange (optional but recommended)
- [ ] HQ country
- [ ] Reporting currency
- [ ] Latest annual report or URD PDF (URL or file)
- [ ] Official logo file (PNG with transparent background preferred)
- [ ] Required env vars set: `PERPLEXITY_API_KEY`, `XAI_API_KEY`, `AI_INTEGRATIONS_ANTHROPIC_API_KEY`, `FMP_API_KEY`
- [ ] Authenticated as an `admin` or `editor` user (most wizard endpoints require it)

---

## 4. Pipeline

There are **two supported paths**. Pick one — do not mix them.

- **Path A (recommended for most demos): async, auto-applying.** A single `POST /api/white-label/research-jobs` enqueues a worker that runs all research, validates, and **automatically calls `applyWhiteLabel`** when validation passes. The operator only has to upload documents (Phase 2) and brand the result (Phase 6). Skip Phases 3 and 5 — they happen inside the worker.
- **Path B (manual, step-by-step — useful for debugging or document-first flows).** The operator drives every phase explicitly. Use this when you want to upload the annual report *before* any web research runs, or when you need to inspect the research payload before applying it.

The `POST /api/white-label/research` (sync) endpoint is the building block both paths share — Path A's worker calls it internally; Path B exposes it directly. Calling it manually after Path A is already in flight will conflict with the worker.

All endpoints below already exist in `server/routes.ts`.

### Phase 1 — Search & create config

**Endpoint:** `POST /api/white-label/search-company`
**Body:** `{ "query": "{COMPANY_NAME}" }`
**Returns:** Candidate matches from FMP, SEC EDGAR, and Perplexity. Use this to disambiguate when the company name is ambiguous (e.g. "Generali" vs "Generali Group").

**Then, pick a path:**

**Path A — async with auto-apply:** `POST /api/white-label/research-jobs`
**Body:** `{ "companyName": "{exact name from chosen candidate}" }`
**Effect:** Returns `{ jobId, configId }` immediately. The worker runs research, validates with `validateResearchDataPreApply`, and (if it passes) calls `applyWhiteLabel` to seed the dashboard. Poll `GET /api/white-label/research-jobs/:jobId` until `status === "completed"`.

**Path B — sync, no auto-apply:** `POST /api/white-label/research`
**Body:** `{ "companyName": "{exact name from chosen candidate}" }`
**Effect:** Runs the research synchronously, creates a `white_label_configs` row with `status: "researched"`, returns `{ research, configId }`. The operator must call `POST /api/white-label/apply/:id` later (Phase 5) to seed the dashboard.

**Failure mode (both paths):** A 409 from `research-jobs` means a config with a matching name prefix already exists. Either switch to it (`POST /api/white-label/switch/:id`) or wipe-and-restart (`POST /api/white-label/rerun-research` — deletes existing matching configs then enqueues a fresh job).

### Phase 2 — Annual report acquisition

1. **First try the IR site directly.** Most public insurers/banks publish their annual report or URD on `investors.{domain}` or `{domain}/investors`.
2. **If the URL isn't immediately known**, use Perplexity to locate it: ask `askPerplexityDirect` for *"the public PDF URL of {company}'s latest annual report or universal registration document"*.
3. **Download the PDF** and upload it via:
   - **Endpoint:** `POST /api/white-label/upload-documents` (multipart/form-data)
   - **Form fields:** `documents[]` (one or more PDFs, max 10), `configId`
   - **Effect:** PDFs are parsed (`parsePdfBuffer`), persisted into `uploaded_document_files`, then `analyzeUploadedDocuments` re-runs grounding using the high-reasoning model (`claude-sonnet-4-5`). Grounded facts are saved into `white_label_configs.grounded_facts`.
4. **Verify the upload** with `GET /api/white-label/uploaded-files/:configId` — at least one file with non-zero `pageCount` must be present.

**Why this matters:** Concrete numbers (revenue, AUM, division profits, climate metrics, executive names) come from the filed document, not from general web knowledge. Skipping this phase is the single biggest cause of fabricated data.

### Phase 3 — Web research grounding (background job)

**Endpoint:** `POST /api/white-label/research-jobs`
**Body:** `{ "companyName": "{COMPANY_NAME}" }`
**Effect:** Enqueues an async job that runs the four Perplexity rounds in parallel (overview, financials, projects, governance/OKRs/OCM with 18-month freshness) followed by the eleven Grok extraction calls (Q1–Q11). See `docs/research-pipeline-reference.md` for the full prompt-by-prompt spec.

**Poll:** `GET /api/white-label/research-jobs/:jobId` until `status === "completed"`.

**Failure mode:** If the job fails (`status: "failed"`), inspect `errorMessage`. Common causes: rate limits (retry after `quotaRetryAt`), Perplexity finding nothing useful (proceed anyway — Phase 4 will fill via documents), or invalid JSON from Grok (the wizard auto-falls-back to `claude-haiku-4-5`).

### Phase 4 — Grounded extraction

**Endpoint:** `POST /api/white-label/extract-grounded/:id`
**Effect:** Re-runs `extractGroundedFacts` against all uploaded PDFs, saves authoritative facts onto `white_label_configs.grounded_facts`, and (if the tenant is already applied) writes them through to dashboard rows via `applyGroundedFactsToDashboard`. This is the step that lets numbers in the annual report **override** anything Perplexity hallucinated.

**Verify:** `GET /api/white-label/grounded-facts/:id` returns non-empty arrays for `executives`, `financialKpis`, and ideally `climateMetrics` and `enterpriseRisks`.

### Phase 5 — Wipe-then-seed (transactional) — **Path B only**

> Skip this phase entirely on Path A. The async worker invokes `applyWhiteLabel` automatically after research validation passes.

**Pre-flight:** `GET /api/white-label/validate/:id` — fail loudly if it reports critical missing fields.

**Endpoint:** `POST /api/white-label/apply/:id`
**Effect (atomic, inside a single DB transaction):**
1. `purgeConfigData(tx, configId)` deletes from every tenant-scoped table for this `config_id` (see §5 for the exact list).
2. `applyWhiteLabel` then inserts the new tenant's data into the tables enumerated under "Seeded by `applyWhiteLabel`" in §5.
3. Sets `status: "applied"` and `appliedAt: NOW()` on the config row.

**Post-transaction (non-blocking):** `applyGroundedFactsToDashboard` folds authoritative figures from grounded PDFs into the just-seeded rows. A failure here does **not** roll the transaction back; re-run `POST /api/white-label/extract-grounded/:id` to retry.

**Verify:** Response contains `{ success: true, summary: "..." }`.

**Failure mode:** Any failure inside the transaction rolls all inserts back — the tenant is left empty, never half-seeded. Fix the cause and re-run. A 409 means another apply is already in-flight for this config.

### Phase 6 — Branding

1. **Logo file.** Save the customer's official logo to `client/public/logos/{slug}-logo.png` where `{slug}` is the lowercased, hyphenated company name (e.g. `axa-logo.png`, `generali-logo.png`). PNG with transparent background is preferred; if the source image has a background, use the background-removal tool first.
2. **Set `logo_url` via the patch endpoint:**
   - **Endpoint:** `PATCH /api/white-label/config/:id`
   - **Accepted fields (today):** `logoUrl`, `userAnswers`, `aiResearchData` only. Any other field passed in the body is ignored.
   - **Body:** `{ "logoUrl": "/logos/{slug}-logo.png" }`
3. **Brand colors, currency, locale, tagline.** These columns exist on `white_label_configs` but the patch endpoint does not currently accept them. To override what the wizard wrote, update them with a focused SQL `UPDATE white_label_configs SET primary_color = '...', secondary_color = '...', accent_color = '...', currency = '...', locale = '...', tagline = '...' WHERE id = '...'`. The frontend re-reads them on the next `GET /api/white-label/active`.
4. **Logo sizing.** Tenant-uploaded logos render at 2× the default SVG height (sm/md/lg = 48/64/80 px) — see `client/src/components/CompanyLogo.tsx`. Do not override unless the customer's mark requires a different aspect.

### Phase 7 — Activate

**Endpoint:** `POST /api/white-label/switch/:id`
**Effect:** Sets `appliedAt = NOW()` on this config and clears `appliedAt` on others, so `getActiveConfigId()` (in `server/storage.ts`) returns the new tenant on the next request. Cache invalidation is automatic; the dashboard re-renders with the new branding and data on next page load.

**Verify:** `GET /api/white-label/active` returns the new tenant's config row.

---

## 5. Tenant-scoped schema map

This section enumerates exactly which tables are touched by `purgeConfigData` and `applyWhiteLabel`. Tables in groups (a) and (b) are tenant-scoped; group (c) tables exist in the schema but are populated outside the core apply transaction (or not at all in this pipeline).

**(a) Wiped by `purgeConfigData` AND seeded by `applyWhiteLabel`** — these are guaranteed clean-and-fresh on every apply:

`company_overview`, `divisions`, `division_kpis`, `division_okrs`, `division_risks`, `portfolios`, `value_streams`, `arts`, `teams`, `program_increments`, `epics`, `sprints`, `projects`, `features`, `stories`, `tasks`, `dependencies`, `milestones`, `resources`, `project_financials`, `project_metrics`, `okrs`, `key_results`, `strategic_themes`, `climate_metrics`, `enterprise_risk_categories`, `enterprise_risks`, `risks`, `interventions`, `alerts`, `benchmarks`, `agent_task_queue` (config-scoped subset), `agent_activity_log` (config-scoped subset), `agent_memory` (config-scoped subset), `vro_metrics` (config-scoped subset), `notifications` (config-scoped subset).

**(b) Wiped by `purgeConfigData` (housekeeping — not seeded back):** `research_jobs`, `uploaded_document_files`. (Documents are re-uploaded in Phase 2 of the next run; jobs are re-enqueued.)

**(c) NOT in the apply transaction** — populated separately or post-apply:
- `business_cases` — seeded inside the same transaction by `generateRichBusinessCases` *only if* divisions and projects exist. Not purged by `purgeConfigData`; rely on `DELETE /api/white-label/configs/:id` to clean up old rows.
- `kpis` (top-level company KPIs) — **never populated by the wizard.** Neither `applyWhiteLabel` nor `applyGroundedFactsToDashboard` writes to this table. Frontend KPI tiles on the executive dashboards are derived from `division_kpis`, `vro_metrics`, `okrs`/`key_results`, and `project_metrics`, not from `kpis`. Treat the `kpis` table as out of scope for white-label onboarding; do not block on it being non-empty.
- `executive_insights`, `challenges` — created via separate flows (chat + manual seed). `challenges` is also populated by `applyGroundedFactsToDashboard` when the annual report exposes strategic challenges; `executive_insights` is not touched by the wizard at all.
- `capabilities` — purged but only re-inserted when explicit capability data is present in the research payload (or by `applyGroundedFactsToDashboard` from grounded facts).
- `policies`, `podcasts` — populated as a side effect of `applyGroundedFactsToDashboard` ("Grounded:" podcasts and regulatory policies extracted from filings). These tables are not seeded by the core apply; everything in them comes from grounded extraction.
- `dependencies` — primarily seeded by `applyWhiteLabel` (project-to-project dependencies; see §5(a)). `applyGroundedFactsToDashboard` may add a few *additional* rows on top — specifically dependencies of type `regulatory` / `market` / `technology` with names prefixed `Grounded:` — sourced from the annual report. These extra rows do not replace the core seed.

The pipeline must populate the **bold** fields per row at minimum; leaving them NULL is acceptable only when the source explicitly does not disclose them.

### Corporate
- `company_overview` — **company_name, employees, ceo, cfo**, cro, climate_director, adjusted_operating_profit_value/unit/year, assets_under_management_value/unit, sustainalytics_rating, msci_rating, **source**
- `executive_insights` — leadership quotes and inferred OKRs from Q6
- `business_cases` — generated from top-priority projects (see `generateRichBusinessCases`)
- `challenges` — strategic challenges derived from research

### Divisions
- `divisions` — **id, name, ceo, profit_2023, profit_2024, change_percent, color**, description, portfolio_id
- `division_kpis` — **division_id, name, value_2023, value_2024, target_2025, unit, trend, status, source** (industry-specific KPIs from Q3)
- `division_okrs` — **division_id, objective, key_results (JSON), owner**, due_date
- `division_risks` — **division_id, type, level, description, mitigation**

### Strategy
- `okrs` — **objective, owner**, division_id, due_date (4–6 company-level OKRs from Q10)
- `key_results` — **okr_id, name, target_value, current_value, unit**
- `kpis` — company-level KPIs (financial, operational)
- `strategic_themes` — **name, description**, portfolio_id (one per pillar from Q4)

### Portfolio (SAFe hierarchy)
- `portfolios` — **name**, strategic_themes link
- `value_streams` — **portfolio_id, name**, description
- `arts` — **value_stream_id, name**, train cadence
- `teams` — **art_id, name, role**
- `program_increments` — **art_id, name, start_date, end_date, status**
- `epics` — **portfolio_id, name, description**, business_outcome
- `capabilities` — **epic_id, name, description**

### Delivery
- `projects` — **name, division_id, status, priority, budget_total, budget_unit, start_date, end_date, safe_stage, source** (Q9 — at least one per division, 12–15 total)
- `features` — **project_id, name, story_points, target_pi**
- `stories` — **feature_id, project_id, name, story_points, sprint**
- `tasks` — **story_id, name, assignee, effort_hours**
- `milestones` — **project_id, name, target_date, status, pi_number**
- `dependencies` — **project_id, target_project_id, dependency_type, status**
- `resources` — **project_id, name, role, allocation, team**
- `project_financials` — **project_id, capitalex, opex, npv, irr, payback_months**
- `project_metrics` — runtime metrics (SPI, CPI, OKR progress, change adoption, sprint velocity)
- `sprints` — **art_id, pi_id, name, start_date, end_date**

### Risk
- `enterprise_risk_categories` — **id, name**, subtitle, icon, color
- `enterprise_risks` — **category_id, name, description, severity, trend**
- `risks` — **project_id, name, probability, impact, status, mitigation, owner**
- `interventions` — recommended actions for high-severity risks

### Sustainability
- `climate_metrics` — **category, metric_name, value, unit, target_value, target_year, base_year, progress, source**

### Operations
- `alerts` — **type, severity, title, description**, source_id (info-level alerts from Q5/Q6, action alerts from risks)
- `benchmarks` — peer comparison data
- `agent_memory` (config-scoped subset) — wiped where `metadata::text LIKE '%"configId":"<id>"%'`
- `agent_task_queue` (config-scoped subset) — wiped where `target_id` matches the config or any of its projects/portfolios
- `research_jobs` — research run history for this config
- `uploaded_document_files` — PDFs uploaded for this config

### Cross-cutting (also purged but not part of normal seed)
- `notifications` (where `source_id = configId`)
- `agent_activity_log` (entries referencing this configId in `details`)
- `vro_metrics` (where key prefix matches `dash-{configId}-` or `config_id = configId`)

---

## 6. AI model matrix

| Stage | Provider | Model | Env var | Why this one |
|---|---|---|---|---|
| Web research (4 parallel rounds) | Perplexity | `sonar` / `sonar-pro` | `PERPLEXITY_API_KEY` | Real-time web grounding with citations; freshness window is honored |
| JSON shaping (Q1–Q11 of 11 extractions) | xAI | `grok-3-mini` | `XAI_API_KEY` | Fast, deterministic JSON formatter at low cost |
| JSON shaping fallback | Anthropic | `claude-haiku-4-5` | `AI_INTEGRATIONS_ANTHROPIC_API_KEY` | Auto-engages if Grok times out or returns invalid JSON |
| Document ingestion (annual report → grounded facts) | Anthropic | `claude-sonnet-4-5` | `AI_INTEGRATIONS_ANTHROPIC_API_KEY` | Long-context, high-accuracy extraction from filings |
| Rich alerts, project/division generation, executive insights | Anthropic | `claude-sonnet-4-5` | `AI_INTEGRATIONS_ANTHROPIC_API_KEY` | Reasoning quality matters more than speed for these outputs |
| Search/discovery supplement | FMP + SEC EDGAR | n/a | `FMP_API_KEY` | Authoritative ticker, exchange, currency, and company-name disambiguation |

Gemini is installed as a connector but is not in the active onboarding path; it remains available as a future fallback for climate/IR data if other providers fail.

---

## 7. Acceptance checks (run after Phase 7)

Onboarding is complete only when **all** of the following hold:

1. `GET /api/white-label/active` returns the new tenant.
2. `GET /api/white-label/audit/:id` reports a data-quality score above the warn threshold (≥ 80) and zero `critical` issues **for fields the source actually discloses**. A "CFO/CRO is Unknown" critical is acceptable only if the annual report itself does not disclose the role; otherwise re-run grounded extraction (Phase 4) or manually `UPDATE company_overview SET cfo = '...' WHERE config_id = '...'` and re-run `POST /api/white-label/audit/:id` to re-score.
3. The dashboard home page loads with the new logo and brand colors. No broken-image icon. No "Demo Insurance Group" placeholder text anywhere. Note: the wizard fills generic blue/orange brand colors when research doesn't surface a brand palette — confirm against the customer's brand guidelines and override via SQL per Phase 6 §3 if they look wrong.
4. KPI tiles on the executive dashboards (Overview, Integrated Mgmt Agent, OKR Agent, Sustainability) are non-empty and currency-formatted in the tenant's reporting currency. These tiles read from `division_kpis`, `vro_metrics`, `okrs`/`key_results`, `project_metrics`, and `climate_metrics` — **not** from the standalone `kpis` table, which the wizard does not populate.
5. Every project (`SELECT COUNT(*) FROM projects WHERE config_id = '...' AND division_id IS NULL`) → **0**.
6. Every division has at least one OKR (`SELECT d.id FROM divisions d LEFT JOIN division_okrs o ON o.division_id = d.id WHERE d.config_id = '...' GROUP BY d.id HAVING COUNT(o.id) = 0`) → **empty**.
7. Every division has at least one KPI and at least one risk (same query against `division_kpis` and `division_risks`).
8. No row in any tenant-scoped table references a `config_id` other than the new tenant's:
   ```sql
   SELECT 'projects' AS t, COUNT(*) FROM projects WHERE config_id NOT IN (SELECT id FROM white_label_configs)
   UNION ALL SELECT 'divisions', COUNT(*) FROM divisions WHERE config_id NOT IN (SELECT id FROM white_label_configs);
   -- repeat for every table in §5; all counts must be 0
   ```
9. At least one PDF is registered in `uploaded_document_files` for the new `config_id`.
10. `white_label_configs.grounded_facts` is non-NULL and contains `executives`, `financialKpis`, and (where the document discloses them) `climateMetrics` and `enterpriseRisks`.

If any check fails, the onboarding is **not** done. Investigate and re-run the failing phase.

---

## 8. Failure handling

| Symptom | Likely cause | Action |
|---|---|---|
| Phase 1 returns 409 | Company already exists | `DELETE /api/white-label/configs/:id` first, or use `POST /api/white-label/rerun-research` |
| Phase 3 job stays `pending` long | Worker not picking up | Check `getAllJobs` queue; restart `Start application` workflow if stuck |
| Phase 3 job `failed` with quota error | Provider rate-limited | Wait until `quotaRetryAt`, then re-enqueue |
| Phase 4 returns "No uploaded documents" | Phase 2 was skipped | Upload at least one PDF before extracting |
| Phase 5 transaction rollback | Constraint violation in seed data | Read the error; usually a missing FK (e.g. project pointing at a division that wasn't inserted). Fix the research output and retry. |
| Phase 7 dashboard still shows old tenant | Browser cache or React Query cache | Hard refresh; `getActiveConfigId` is cached for 30 s |
| Acceptance check #8 finds orphaned rows | Pre-existing contamination from a prior run | Run `purgeConfigData` for the orphaned `config_id` (or `DELETE /api/white-label/configs/:id` if the config still exists) |
| Numbers look invented (e.g. round figures, no source) | Document grounding was skipped or failed | Re-run Phase 2 and Phase 4; verify `grounded_facts` is populated; re-apply |
| Report analysis fails on a large annual report | Provider rejected an oversized grounding window, or a permanent provider error | Oversized windows are split and resumed from saved checkpoints; permanent errors fail fast. Sections that still cannot be read are recorded in `grounded_facts.coverage` and shown as an amber "Partial coverage" notice — retry with `retryDocumentAnalysis`, never re-upload as a new company |
| A failed upload left a second draft company (e.g. "METLIFE INC" beside "MetLife, Inc.") | Report was uploaded through "new company" instead of the existing tenant's Documents manager | Do not merge or delete it. Archive it reversibly: set `status='archived'` and record `ai_research_data.archive.previousStatus`; archived configs are hidden from the company list |
| Curated facts (deals, news, profile markers) vanish after a report re-analysis | Analysis saves `grounded_facts` when it finishes, so edits made while it runs are overwritten | Re-extraction carries forward every non-report key, but run curated enrichment only after the analysis job completes (or re-run it afterwards; enrichments are idempotent) |

---

## 9. Self-healing (optional)

After a successful apply, an operator may run:

- `POST /api/white-label/audit/:id/auto-heal` — runs the data-quality agent up to 3 attempts, computing missing values where possible and re-researching where not.
- `GET /api/white-label/review-queue/:id` — surfaces items that the agent flagged for human review (ambiguous matches, low-confidence facts).

These are **not** part of the standard pipeline, but they are the recommended next step if any §7 acceptance check fails on a non-critical field.

---

## 10. Reference files (read these to verify before changing anything)

- `server/whiteLabelWizard.ts` — pipeline, prompts, purge, apply
- `server/whiteLabelEnrichment.ts` — `enrichWhiteLabelData()` apply-time entry point (realism + density)
- `server/whiteLabelDensity.ts` — `ensureTenantDensity()` automatic density backfill (see §12)
- `server/routes.ts` — all `/api/white-label/*` endpoints (lines ~6905–7635)
- `server/storage.ts` — `getActiveConfigId` (active-tenant resolution)
- `server/documentGrounding.ts` — grounded-facts extraction
- `server/perplexityClient.ts` — Perplexity rounds
- `server/researchJobProcessor.ts` — async research job runner
- `shared/schema.ts` — all tenant-scoped table definitions
- `client/src/lib/company-config-context.tsx` — how the frontend reads the active tenant
- `client/src/components/CompanyLogo.tsx` — logo rendering rules
- `docs/research-pipeline-reference.md` — full prompt-by-prompt spec for the 4 Perplexity + 11 Grok extraction calls

---

## 11. Known wizard quirks (observed during E2E tests)

These are real wizard behaviours that the operator should expect — they are not blockers but they are surprises:

1. **Brand colors default to generic blue/orange.** When the research rounds don't surface a brand palette, `applyWhiteLabel` writes `#003366` / `#0066cc` / `#ff6600` to `primary_color` / `secondary_color` / `accent_color`. The patch endpoint does not accept color fields today, so to fix you must `UPDATE white_label_configs SET primary_color = ... WHERE id = ...` per Phase 6 §3.
2. **Group CFO / CRO are often left as `Unknown`.** The grounded-extraction prompt biases toward business-line and transformation roles (COO, segment CEOs, Chief Transformation Officer) and frequently misses the parent-entity Group CFO and Group CRO even when the annual report names them. Backfill via direct `UPDATE company_overview SET cfo = '...', cro = '...' WHERE config_id = '...'` and re-run `/api/white-label/audit/:id` to clear the critical issue.
3. **`company_overview` unit columns can be wrong.** The wizard sometimes writes `$m` / `$bn` / `GW` into `adjusted_operating_profit_unit` / `assets_under_management_unit` / `proprietary_assets_unit` even when the company reports in EUR or another currency. Frontend formatters fall back to the `currency` column, so the rendered numbers are usually still right; the underlying row is misleading. Spot-check after every onboarding.
4. **Phase 2 may insert duplicate `uploaded_document_files` rows.** A single multipart upload can register the same PDF twice (one row from the upload step, one from the analyze step). This does not break anything (extraction de-duplicates by content), but `SELECT COUNT(*) FROM uploaded_document_files WHERE config_id = '...'` may exceed the number of files actually uploaded.
5. **Grounded `financialKpis` may be empty-shaped.** `extractGroundedFacts` sometimes returns `financialKpis` items where `metric` and `value` are undefined (only `unit` is filled). This is harmless — those rows are not consumed by the seed — but it makes `GET /api/white-label/grounded-facts/:id` look noisier than it is.
6. **Path A's auto-apply has already happened by the time `research-jobs/:jobId` returns `completed`.** Do **not** call `POST /api/white-label/apply/:id` after Path A; you'll trigger a 409. Go straight to Phase 6 (branding) and Phase 7 (activate).
7. **Climate tiles can render even when `climate_metrics` is empty.** The Sustainability page reads from `useClimateData()` which composes data from `climate_metrics` plus the tenant's `aiResearchData` JSON. So a 0-row `climate_metrics` table does not necessarily mean the Sustainability page is broken — visually inspect before declaring §7.4 a fail.

---

## 12. Completeness bar (full-onboarding quality target — DENSITY, not just existence)

> **Why this section exists.** The §7 acceptance checks only verify that every
> table has *at least one* row (every division has ≥1 KPI/OKR/risk, every project
> has a division). That lets a tenant "pass" while still being half-empty compared
> to the flagship demos. This section defines when a tenant is **fully onboarded**;
> it is not a prerequisite for making a safely-scoped, partially populated tenant
> visible in the app. Activation still requires a valid company identity and
> tenant-local data links. Missing density is reported as a quality gap, not a reason
> to keep the entire company hidden.

### Automatic enforcement (you no longer hand-backfill)

**The deterministic depth fill runs automatically on every apply.** The full density
audit remains the quality target; activation is allowed with partial coverage when
the tenant identity and cross-tenant link checks pass.
`ensureTenantDensity(configId)` (`server/whiteLabelDensity.ts`) runs as the final,
non-blocking step of `enrichWhiteLabelData()` — the single apply-time entry point
shared by the wizard apply (Phase Final), every re-apply, and the doc-grounding
endpoint. It audits each project's existing row counts and **deterministically
backfills only the per-project deficit** up to the §12 bar:

| Entity | Per-project target it fills to |
|---|---|
| `features` | 3–4 (each new feature also gets ~3 `stories`) |
| `resources` | 6–7 |
| `milestones` | 3–4 |
| `dependencies` | 2–3 |
| `interventions` | 12–15 |

**Project population and stream attribution.** Preserve projects extracted or
generated by the research pipeline, including clearly labeled inferred examples,
but do not add projects solely to meet a per-division count floor. A
project's division attribution does not establish its value-stream assignment:
leave `projects.value_stream_id` unset unless the project has an explicit
association. Modeled SAFe ART/team links may still support delivery planning, but
must not be written back as direct project-to-stream links or included in stream
project counts. Count only source-verified project-to-stream associations;
direct stored links without link-specific evidence remain visible but unverified.
A stream count of zero means no association has been source-verified, not that the
division has no projects. Keep the research-
supplied project source label separate from the modeled delivery-metrics disclosure,
and identify the source label as unverified unless it was independently reviewed.

Key properties:

- **Credit-free.** No AI calls for the volume backfill — content is generated
  deterministically (currency-aware cost rates, dates spread across each project's
  window, realistic role/feature/milestone names). The only AI touch is a single
  executive-insight generation, and **only** when the tenant being filled is the
  active config (so re-applying a background tenant never spends credits).
- **Idempotent.** Rows use deterministic ids (e.g. `${projectId}-dfres-0`) +
  `ON CONFLICT DO NOTHING`, so re-running adds **zero** duplicate rows. A re-apply
  (which purges + reseeds) re-levels the fresh rows from scratch.
- **Multi-tenant safe.** Every insert is stamped with the tenant's `config_id`;
  counts are measured per-`config_id`.
- **Test/CI gated off** via `SKIP_DENSITY_FILL=1` (and the existing
  `SKIP_STRATEGY_RESEARCH=1`), so the suite never triggers the backfill.

The deterministic `densityTopUp(current, min, target)` helper and the per-entity
`DENSITY_TARGETS` are unit-tested in `tests/whiteLabelDensity.test.ts`. The §12 bar
above remains the spec; this step is the machine that holds tenants to it. Run the
density audit below to confirm — but in practice a freshly applied tenant should
already pass without manual work.

### Curated company profiles (MetLife pattern)

When generated projects are generic, enrich the tenant in place with a curated, tenant-locked profile rather than wiping and reseeding (see `shared/metlifeProfile.ts` + `server/metlifeEnrichment.ts`):
- Keep project ids; rename projects and carry the rename through every generated child text (features, stories, milestones, interventions, dependencies, resources, business cases, epics) and cached `grounded_facts` keys.
- Each project is labeled **reported** (company-disclosed initiative; delivery plan modeled) or **modeled** (proposal), with document + printed page or a dated URL.
- Segment KPIs reuse scaffold rows, store current and comparator values, and are `evidence_verified`; unverified leftovers are marked `superseded`.
- News/M&A items need a specific dated URL. Executive overview text may cite only figures printed in the executive context (stored verified KPIs), or the narrative guard replaces it.

### Reference tenants (the bar)

The fully-populated flagships are **AXA**, **Burns & McDonnell**, **WTW**, and
**Tokio Marine**. Onboarding density targets are derived from them. (A smaller
company can have fewer divisions/projects, but the **per-unit ratios** below must
still hold — a 10-division company should land ~3–5 KPIs *per division*, ~3–5
features *per project*, etc.)

| Entity | Leaders' band | Per-unit rule (this is what to enforce) |
|---|---|---|
| `divisions` | 6–31 | Cover every reporting segment + its key child divisions |
| `division_kpis` | 30–110 | **≥3 per division** |
| `division_okrs` | 6–31 | **≥1 per division** |
| `division_risks` | 14–32 | **≥1 per division** (≥2 preferred) |
| `projects` | 40–64 | **≥1 per division**, target ≥40 for a large enterprise |
| `features` | 157–250 | **3–5 per project** |
| `stories` | 431–860 | **~3 per feature** |
| `tasks` | 792–2112 | **~2 per story** |
| `epics` | 40–75 | **~1 per project** |
| `program_increments` | 4–6 | 4–6 total |
| `arts` | 4–8 | ≥1 per value stream |
| `value_streams` | 3–6 | ≥3 |
| `portfolios` | 4–5 | ≥1 |
| `sprints` | 5–7 | ≥5 |
| `teams` | 12–23 | ≥1 per ART |
| `okrs` (company) | ≥5 | **≥5 OKRs, each with ≥3 `key_results`** |
| `key_results` | 129–238 | ≥3 per company OKR |
| `enterprise_risks` | 5–11 | **≥5** + populated `enterprise_risk_categories` |
| `risks` (project-level) | 131–300 | ≥1 per active project (leaders run ~3–5/project) |
| `interventions` | 4k–21k | **Never < a few hundred** — this is the AIOps action history; a near-zero count (e.g. Chubb's 17) reads as a dead demo |
| `dependencies` | 76–205 | **2–4 per project** |
| `resources` | 304–409 | **6–8 per project** |
| `milestones` | 179–285 | **3–6 per project** |
| `project_financials` | = project count | **exactly 1 per project** |
| `project_metrics` | 61–66 | ≥1 per project |
| `strategic_themes` | 3–5 | 3–7 |
| `capabilities` | 14–18 | ≥1 per epic where the source discloses it |
| `benchmarks` | 8–31 | ~28 peer rows |
| `climate_metrics` | varies | present wherever the filing discloses ESG data |
| `business_cases` | 6–13 | top 6+ projects |
| `executive_insights` | 1–14 | **≥1 current report** (the generator keeps one current report per config; the count accrues with use via refresh / chat flow) |
| `alerts` | 1–29 | ≥5 |
| `vro_metrics` | 18 | 18 (constant — fine everywhere) |

**Known by-design zeros (NOT gaps):** the flat `kpis` table is never populated by
the wizard (dashboards read `division_kpis` — see §5(c)). Do not treat `kpis = 0`
as a failure.

### Realism ≠ completeness

The credit-safe **project-realism pass** (`server/whiteLabelEnrichment.ts`,
`ensureProjectRealism`) makes the *numbers* on existing projects look real
(budgets, ROI, scope, velocity, OKRs). It **does not add missing volume** — it
cannot turn 22 projects into 40, or 6 dependencies into 80. Sequence it correctly:
**first populate the portfolio to the density bar above, then run realism** so the
realistic numbers are projected over a full portfolio. This sequencing is now wired
for you: inside `enrichWhiteLabelData()` the **volume** backfill
(`ensureTenantDensity`, see *Automatic enforcement* above) runs after the realism
pass, so the per-project children it adds land on already-realistic projects.

### Density audit (run after §7, before declaring done)

```sql
-- Replace :cfg with the tenant's config_id. Any row flagged BELOW BAR must be backfilled.
WITH c AS (SELECT :cfg::text AS id)
SELECT 'projects'      t, (SELECT count(*) FROM projects      WHERE config_id=(SELECT id FROM c)) n, '>=1 per division, ~40+' rule
UNION ALL SELECT 'features',            (SELECT count(*) FROM features            WHERE config_id=(SELECT id FROM c)), '3-5 per project'
UNION ALL SELECT 'stories',             (SELECT count(*) FROM stories             WHERE config_id=(SELECT id FROM c)), '~3 per feature'
UNION ALL SELECT 'tasks',               (SELECT count(*) FROM tasks               WHERE config_id=(SELECT id FROM c)), '~2 per story'
UNION ALL SELECT 'epics',               (SELECT count(*) FROM epics               WHERE config_id=(SELECT id FROM c)), '~1 per project'
UNION ALL SELECT 'dependencies',        (SELECT count(*) FROM dependencies        WHERE config_id=(SELECT id FROM c)), '2-4 per project'
UNION ALL SELECT 'resources',           (SELECT count(*) FROM resources           WHERE config_id=(SELECT id FROM c)), '6-8 per project'
UNION ALL SELECT 'milestones',          (SELECT count(*) FROM milestones          WHERE config_id=(SELECT id FROM c)), '3-6 per project'
UNION ALL SELECT 'project_financials',  (SELECT count(*) FROM project_financials  WHERE config_id=(SELECT id FROM c)), '=1 per project'
UNION ALL SELECT 'interventions',       (SELECT count(*) FROM interventions       WHERE config_id=(SELECT id FROM c)), 'hundreds+ (never <100)'
UNION ALL SELECT 'enterprise_risks',    (SELECT count(*) FROM enterprise_risks    WHERE config_id=(SELECT id FROM c)), '>=5'
UNION ALL SELECT 'executive_insights',  (SELECT count(*) FROM executive_insights  WHERE config_id=(SELECT id FROM c)), '>=1'
UNION ALL SELECT 'division_kpis',       (SELECT count(*) FROM division_kpis       WHERE config_id=(SELECT id FROM c)), '>=3 per division'
ORDER BY t;
```

An onboarding is **fully complete** only when every row of this audit meets its
rule. A tenant may be activated before then; show the measured gaps honestly and do
not invent company-reported facts to fill them.
