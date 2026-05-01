# Agent-First Dashboard Architecture

> Reference document for the Unipol/AXA Enterprise Transformation Dashboard.
> Audience: engineers, architects, demo presenters. Last verified against
> commits up to `8f0fff0`.

This document explains, with file paths and line numbers, **how the
agent-first dashboard works end-to-end**: how the Vercel AI SDK streams
structured UI specifications from Anthropic Claude, how those specs flow
through a fixed component registry into typed React widgets, how users
compose / pin / rearrange entire dashboards, and what was removed when
we migrated away from hard-coded layouts.

---

## 1. The Big Idea — “Agents own the UI”

Traditionally each dashboard page hard-codes its widgets (a KPI strip, a
chart, an alerts list, …). The agent's job is then reduced to filling
text into those slots.

The agent-first model inverts this:

1. The user asks a question (or opens a dashboard tab).
2. A short prompt + a **portfolio context block** (live numbers from the
   tenant's data) is sent to Anthropic Claude through the
   [Vercel AI SDK](https://sdk.vercel.ai/) `streamObject`.
3. The model returns, **incrementally streamed as JSON**, a *spec* drawn
   from a fixed Zod allow-list of components: which blocks to show,
   their props, their layout, and a 1-2 sentence commentary with sources
   and a confidence score.
4. The client renders those props through a **single switch statement**
   (`renderBlock` in `AgentSurface.tsx`) that maps each `component`
   literal to a typed React component.
5. Users can **pin, rename, reorder, resize and remove** sections, and
   the resulting `LayoutSpec` is persisted per-tenant per-user. Pinned
   layouts then feed back into the system prompt so the agent learns
   each user's structural taste over time.

The model never injects HTML, never picks unknown components, never
invents numbers — every payload is validated against Zod before it
reaches the renderer, and every datum comes from the portfolio context
block.

---

## 2. Stack & Vercel AI SDK Primitives In Use

### 2.1 Packages
| Package | Where | Purpose |
|---|---|---|
| `ai` | server only | `streamObject`, `streamText`, `generateObject`, `generateText`, `convertToModelMessages`, `tool`, `stepCountIs` |
| `@ai-sdk/react` | client only | `useChat`, `experimental_useObject as useObject` |
| `@ai-sdk/anthropic` | server | `createAnthropic` provider — Claude (sonnet-4-5, haiku-4-5) |
| `@ai-sdk/xai` | server | `createXai` — Grok 3 Mini (white-label wizard fast path) |
| `@ai-sdk/perplexity` | server | `createPerplexity` — `sonar` model (research, doc grounding) |
| Replit Gemini integration | server | `gemini-2.5-flash-image` for image generation in admin tools |

### 2.2 Server-side primitives

#### `streamObject` — the heart of the agent-first surface
Streams a Zod-validated JSON object back to the client one field at a
time. Used by every `/api/agent/*` route.

| File | Lines | Schema | Endpoint |
|---|---|---|---|
| `server/routes.ts` | 1153 | `widgetSpecSchema` | `POST /api/agent/widget` |
| `server/routes.ts` | 1189 | `insightSpecSchema` | `POST /api/agent/insight` |
| `server/routes.ts` | 1229 | `componentSpecSchema` | `POST /api/agent/ui` |
| `server/layoutCompose.ts` | 24 | `layoutSpecSchema` | `POST /api/agent/layout` (via `layoutComposeRunner`) |

All four use:

```ts
streamObject({
  model: anthropic('claude-sonnet-4-5'),
  schema: <one of the four spec schemas>,
  providerOptions: { anthropic: { structuredOutputMode: 'jsonTool' } },
  system: [...].join('\n\n'),
  prompt,
});
result.pipeTextStreamToResponse(res);
```

`structuredOutputMode: 'jsonTool'` forces Claude to emit JSON via tool
calling rather than free-form text — this is what makes incremental
parsing reliable for `useObject` on the client.

#### `streamText` — Ask-PM chat
| File | Line | Purpose |
|---|---|---|
| `server/copilot.ts` | 190 | Co-Pilot chat tab; pipes a `useChat` UI message stream back to the browser. |
| `server/routes.ts` | 1081 | Internal text streaming for the chat surface. |

#### `generateObject` — single-shot structured output
Used where we need one validated JSON object, not a streamed UI:

- `server/copilot.ts` (94, 155) — co-pilot insight bootstrap.
- `server/executiveInsights.ts` (377) — daily executive insight cache.
- `server/documentGrounding.ts` (258) — extract a structured summary from an uploaded document.
- `server/anthropic.ts` (58, 160, 225) — generic structured helper used by older flows.
- `server/aiIngestion.ts` (184, 258, 330, 391, 449) — five passes that turn a Perplexity research blob into rows in the data warehouse.
- `server/whiteLabelWizard.ts` (1810, 1836, 2218, 2690, 3023) — multi-stage white-label wizard, mixes Claude Sonnet, Claude Haiku and Grok 3 Mini for cost-tuned drafts.

#### `generateText` — non-structured calls
- `server/perplexityClient.ts` (68, 99) — Perplexity `sonar` research.
- `server/podcastGenerator.ts` (309) — long-form narrative generation.
- `server/anthropic.ts` (24, 87, 269) — direct prompt → text.
- `server/askPM.ts` (220) — “Ask the PM” one-shot answers.

### 2.3 Client-side primitives

| Hook | File | Endpoint streamed | Spec schema |
|---|---|---|---|
| `experimental_useObject` (aliased `useObject`) | `client/src/components/agent-first/AgentSurface.tsx:3` | `/api/agent/ui` | `componentSpecSchema` |
| `experimental_useObject` | `client/src/components/agent-first/GenerativeWidget.tsx:3` | `/api/agent/widget` | `widgetSpecSchema` |
| `experimental_useObject` | `client/src/components/agent-first/LayoutSurface.tsx:3` | `/api/agent/layout` | `layoutSpecSchema` |
| `experimental_useObject` | `client/src/components/agent-first/AgentCommandCenterRedesigned.tsx:26` | `/api/agent/insight` | `insightSpecSchema` |
| `experimental_useObject` | `client/src/pages/dashboard-governance.tsx:4` | `/api/agent/insight` | `insightSpecSchema` |
| `useChat` | `client/src/hooks/useAIChat.ts:1` | Co-Pilot chat | `UIMessage` parts |
| `useChat` | `client/src/components/AICoPilot.tsx:8` | Co-Pilot drilldown chat | `UIMessage` parts |

`useObject` gives us **partial-object reactivity**: the renderer redraws
on every JSON token Claude emits, so charts visibly fill in.
`MessageParts` (in `agent-first/MessageParts.tsx`) renders the rich
message-part union from `useChat` (text, tool calls, sources).

---

## 3. The Four Spec Schemas

Defined once on the server (`server/agentTools.ts`) and **mirrored on
the client** (`client/src/components/agent-first/componentSpec.ts`,
`insightSpec.ts`, `layoutSpec` reuses the server schema via
`shared/schema.ts` for typing only). The client mirror is what
`useObject` validates against, so the renderer can be 100% type-safe.

### 3.1 `widgetSpecSchema` — single widget answer
`server/agentTools.ts:342-373`

```ts
widgetSpecSchema = z.object({
  title:       z.string(),
  subtitle:    z.string().optional(),
  chartType:   z.enum(['bar','line','pie','kpi','list']),
  unit:        z.string().optional(),
  series:      z.array({ label, value, color? }).max(24).optional(),
  kpi:         { value, delta?, direction?('up'|'down'|'flat'), caption? }.optional(),
  bullets:     z.array(z.string()).max(8).optional(),
  commentary:  z.string().optional(),
  reasoning:   z.string().optional(),
  sources:     z.array({ label, href?, caption? }).optional(),
  confidence:  z.number().min(0).max(1).optional(),
});
```

Used by every dashboard hero (`<GenerativeWidget endpoint="/api/agent/widget">`).

### 3.2 `insightSpecSchema` — executive briefing
`server/agentTools.ts:575-605`

```ts
insightSpecSchema = z.object({
  headline:        z.string(),
  summary:         z.string(),
  highlights:      [{label, value, delta?, tone?}].max(6).optional(),
  recommendations: [{title, rationale, priority?}].max(5).optional(),
  confidence:      z.number().min(0).max(1).optional(),
  sources:         [{label, href?, caption?}].optional(),
});
```

Used by `AgentCommandCenterRedesigned` and the Governance dashboard
hero — the “executive briefing” shape.

### 3.3 `componentSpecSchema` — generative-UI surface (11-block registry)
`server/agentTools.ts:387-540` and mirrored in
`client/src/components/agent-first/componentSpec.ts:24-154`.

The schema is a `z.object({ intent, blocks: z.array(z.discriminatedUnion('component', […])) })`.
Every block carries a `layout: { colSpan?: 1|2, rowSpan?: 1|2 }`
(`blockLayoutSchema`, `agentTools.ts:380-390`) so the agent can size
each block in a 2-column / N-row grid.

Allow-list (also exported as `COMPONENT_REGISTRY` in
`client/src/components/agent-first/componentSpec.ts:160-172` so admin
tools and tests can iterate it):

| Component | Schema fields | Renderer line |
|---|---|---|
| **KpiTile** | `label, value, delta?, direction?(up\|down\|flat), tone?(positive\|negative\|neutral), caption?` | `AgentSurface.tsx:74` |
| **BarChart** | `title, unit?, series:[{label, value, color?}]≤20` | `:102` |
| **LineChart** | `title, unit?, series:[{label, value}]≤40` | `:132` |
| **AlertList** | `title, items:[{title, severity:critical\|high\|medium\|low, detail?, projectName?}]≤8` | `:162` |
| **CommentaryBlock** | `tone, title?, body, confidence?(0..1)` | `:191` |
| **RecommendationList** | `title, items:[{title, rationale, priority:critical\|high\|medium\|low}]≤6` | `:217` |
| **DataTable** | `title, columns:string[1..6], rows:string[][]≤20` | `:250` |
| **Timeline** | `title, items:[{date, title, detail?, status:done\|in-progress\|planned\|at-risk}]≤12` | `:287` |
| **ComparisonGrid** | `title, leftLabel, rightLabel, rows:[{left, right, category?}]≤10` | `:323` |
| **FunnelChart** | `title, unit?, stages:[{label, value}]2..8` | `:358` |
| **ProjectCard** | `name, status:on-track\|at-risk\|off-track\|on-hold\|done, owner?, budget?, spent?, progressPct?, okrPct?, highlight?` | `:396` |

Every numeric chart honours brand color (`var(--color-brand-primary)`)
and currency (see §8). Defensive `?? []` defaults were added to all
seven `block.X.map(...)` sites so a half-streamed payload never throws
`Cannot read properties of undefined (reading 'map')`.

### 3.4 `layoutSpecSchema` — entire dashboard
`server/agentTools.ts:548-572`

```ts
layoutSpecSchema = z.object({
  title:    z.string().min(2),
  subtitle: z.string().optional(),
  intent:   z.string().min(2),
  sections: z.array({
    id:     z.string().min(1),    // stable id, used by reorder/remove
    title:  z.string(),
    blocks: componentSpecSchema.shape.blocks, // recursive!
    width:  z.enum(['full','half']).default('full'),
  }).min(1).max(12),
  commentary: z.string().optional(),
  confidence: z.number().min(0).max(1).optional(),
  sources:    [{label, href?, caption?}].optional(),
});
```

A `LayoutSpec` is **a list of `ComponentSpec`-shaped sections**, so the
two layers compose: a section is a mini-surface, a layout is many
sections. This is what makes the user-facing pin/rearrange UX
trivial — every action is a pure transform over JSON.

---

## 4. Agent Endpoints

Common request body for all four (`server/routes.ts:1129`):

```ts
const agentObjectBodySchema = z.object({
  prompt:  z.string().min(1).max(4000),
  context: z.object({
    mode:        z.enum(['pmo','vro']).optional(),
    agent:       z.string().optional(),
    companyName: z.string().optional(),
    kpis:        z.record(z.any()).optional(),
    currency:    z.string().optional(),
    dataMode:    z.string().optional(),
  }).optional(),
});
```

Each handler runs `buildPortfolioContextString({ mode })` which
serialises the **live** portfolio numbers for the active tenant and
splices them into the system prompt. The model is told repeatedly:
*“Use ONLY data present in the portfolio context block — do not invent
numbers.”*

### 4.1 `POST /api/agent/widget` — `server/routes.ts:1140-1175`
- **Schema streamed:** `widgetSpecSchema`
- **Model:** `claude-sonnet-4-5`
- **System prompt highlights:** “smallest chart that conveys the
  answer”, “1-2 sentence agent commentary”, “confidence in [0,1]”.
- **Called by:** every dashboard hero via
  `<GenerativeWidget endpoint="/api/agent/widget" prompt={...} context={...} />`.

### 4.2 `POST /api/agent/insight` — `server/routes.ts:1176-1215`
- **Schema:** `insightSpecSchema`
- **Model:** `claude-sonnet-4-5`
- **System prompt:** mode-specific (PMO → delivery / RAID; VRO → ROI /
  OKRs); 2-3 sentence summary, 3-5 highlights, ≤4 prioritised recs.
- **Called by:** `AgentCommandCenterRedesigned`, `dashboard-governance`.

### 4.3 `POST /api/agent/ui` — `server/routes.ts:1216-1255`
- **Schema:** `componentSpecSchema`
- **Model:** `claude-sonnet-4-5`
- **System prompt:** lists the 11-block registry, “FEWEST blocks that
  answer the prompt — typically 2-5”, lead with KpiTile, end with
  CommentaryBlock, mode-specific framing.
- **Called by:** `<AgentSurface endpoint="/api/agent/ui">` (default).
  Currently used by the “Compose a quick answer” shelves on TMO and
  Command Center.

### 4.4 `POST /api/agent/layout` — `server/routes.ts:1270-1360`
- **Schema:** `layoutSpecSchema` (via `layoutComposeRunner`)
- **Model:** `claude-sonnet-4-5`
- **Body:** `agentObjectBodySchema.extend({ templateId: z.string().optional() })`.
- **System prompt assembly** (lines ~1290-1340):
  1. Base instructions (kebab-case section ids, 2-4 KpiTiles in
     summary section, mix block types, mode framing, no invented
     numbers).
  2. `buildUserLayoutPreferencesContext(userId)` — compact summaries
     of the caller's pinned layouts so the agent inherits their taste.
  3. If `templateId` present, `summarizeLayoutSpecForPrompt(template.spec)`
     telling the model *“preserve this section structure”*. Falls back
     to the user's default template if no `templateId` is sent.
- **Called by:** `<LayoutSurface>` mounted at `/dashboard/composed/:layoutId`,
  the *Compose dashboard* dialog inside `AgentCommandCenterRedesigned`,
  and the sidebar “Compose with agent” CTA.

The model call is wrapped in `server/layoutCompose.ts` so tests can
stub it (see `tests/agentLayoutComposeWiring.test.ts`).

### 4.5 Layouts CRUD — `/api/layouts/*`
Persistence for composed dashboards. Tenant-scoped (`configId`) ×
user-scoped (`userId`). All endpoints `isAuthenticated`.

| Method | Path | File / line | Notes |
|---|---|---|---|
| GET | `/api/layouts` | `server/routes.ts:1365` | `?pinned=1`, `?limit=N` |
| GET | `/api/layouts/default` | `:1380` | The user's default template |
| GET | `/api/layouts/:id` | `:1391` | |
| POST | `/api/layouts` | `:1403` | Body validated by `layoutSaveBodySchema` (`name`, `spec`, `pinned?`, `isDefaultTemplate?`). Spec validated against `layoutSpecSchema` so we never persist an unrenderable shape. |
| PATCH | `/api/layouts/:id` | `:1425` | Partial update; refine() requires at least one field. |
| DELETE | `/api/layouts/:id` | `:1446` | |

Storage interface (`server/storage.ts:511-521`):

```ts
listDashboardLayouts(userId, opts?: { pinnedOnly?: boolean; limit?: number })
getDashboardLayout(id, userId)
getDefaultDashboardLayout(userId)
createDashboardLayout(input)
updateDashboardLayout(id, userId, updates)
deleteDashboardLayout(id, userId)
```

Implementation uses Drizzle queries on the `dashboardLayouts` table
filtered by both `configId` and `userId`. Order:
`desc(pinned), desc(updatedAt)` so pinned items float.

---

## 5. The `dashboard_layouts` Table

`shared/schema.ts:2207`:

```ts
export const dashboardLayouts = pgTable("dashboard_layouts", {
  id:                varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId:          text("config_id").notNull(),  // tenant
  userId:            varchar("user_id").notNull(), // owner
  name:              text("name").notNull(),
  spec:              jsonb("spec").notNull(),      // LayoutSpec
  pinned:            boolean("pinned").default(false).notNull(),
  isDefaultTemplate: boolean("is_default_template").default(false).notNull(),
  createdAt:         timestamp("created_at").defaultNow().notNull(),
  updatedAt:         timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  defaultTemplateUnique: uniqueIndex("dashboard_layouts_default_unique")
    .on(table.configId, table.userId)
    .where(sql`${table.isDefaultTemplate} = true`),
}));
```

Notes:
- The unique partial index enforces *at most one* default template per
  `(tenant, user)`.
- `spec` is `jsonb` and validated against `layoutSpecSchema` at the
  REST boundary — we never trust what's already in the row blindly,
  but we don't have to migrate when the schema grows new optional
  fields either.
- `insertDashboardLayoutSchema` is generated with `createInsertSchema`
  and `.omit({ id, createdAt, updatedAt })`.

---

## 6. The Client Renderer

### 6.1 `agent-first/` folder — every primitive
```
client/src/components/agent-first/
├── AgentCommandCenterRedesigned.tsx  ← Hero of the executive command center
├── AgentCommentary.tsx               ← Reasoning + sources + confidence pill
├── AgentSurface.tsx                  ← componentSpec → React (11-block switch)
├── AgentWidgetCard.tsx               ← Card chrome (border, padding, “Agent” pill)
├── componentSpec.ts                  ← Client mirror of componentSpecSchema
├── DashboardShell.tsx                ← hero + sidecar + main grid layout
├── GenerativeWidget.tsx              ← widgetSpec → React (5 chartType cases)
├── insightSpec.ts                    ← Client mirror of insightSpecSchema
├── LayoutSurface.tsx                 ← layoutSpec → sections → AgentSurface(s)
├── layoutSpecMutations.ts            ← Pure transforms over LayoutSpec
├── MessageParts.tsx                  ← Renders @ai-sdk/react UIMessage parts
└── ToolCallIntervention.tsx          ← Inline approval UI for tool calls
```

`PendingInterventionsSidecar` and `AgentKpiTile` live one level up but
share the same design tokens.

### 6.2 `AgentSurface.tsx` — the renderer
```ts
const { object, submit, isLoading, stop, error } = useObject({
  api: endpoint,                  // default '/api/agent/ui'
  schema: componentSpecSchema,
});
```
Every block goes through `renderBlock` (lines 72-466) — a single switch
on `block.component`. This is the only place in the codebase that knows
how to draw an agent block, which is why adding a new block is a
3-step change:

1. Add the discriminated-union variant to `componentSpecSchema`
   (server + client).
2. Add a `case '<Name>':` to `renderBlock`.
3. Add it to `COMPONENT_REGISTRY` and to the system-prompt allow-list
   string in `/api/agent/ui` and `/api/agent/layout`.

Every numeric `.map(...)` site has a `?? []` fallback so the
incremental stream never throws while a chart is half-formed.

### 6.3 `GenerativeWidget.tsx` — single-widget hero
- Streams `/api/agent/widget` via `useObject`.
- Renders the 5 `chartType` shapes (bar/line/pie/kpi/list) using
  Recharts components themed with `var(--color-brand-primary)`.
- Bullet text uses a `renderInlineBold` helper (added after the literal
  `**bold**` regression) to convert `**foo**` markers into `<strong>`.
- Shows commentary + reasoning + sources + confidence via
  `<AgentCommentary>`.

### 6.4 `LayoutSurface.tsx` — multi-section dashboards
- Streams `/api/agent/layout` via `useObject` when the route is
  `/dashboard/composed/new`, or hydrates a saved spec when the route is
  `/dashboard/composed/:id`.
- For each section it renders an inner grid that re-uses the same
  block renderer as `AgentSurface` (the renderer is exported from
  `AgentSurface.tsx`).
- Edit affordances:
  - Reorder section ↑/↓
  - Rename section
  - Resize section between `full` and `half`
  - Reorder block within section
  - Resize block (`colSpan` 1↔2, `rowSpan` 1↔2)
  - Remove section / remove block
  - Pin layout (toggle `pinned` via PATCH `/api/layouts/:id`)
  - Save-as (POST `/api/layouts`)
- All edits go through pure functions in `layoutSpecMutations.ts`:
  `moveSectionInSpec`, `removeSectionInSpec`, `renameSectionInSpec`,
  `moveBlockInSpec`, `removeBlockInSpec`, `resizeBlockInSpec`. This
  means edits are unit-testable without a DOM and survive a full reload
  through the same `layoutSpecSchema`.

### 6.5 Page route
```ts
// client/src/App.tsx:78
<Route path="/dashboard/composed/:layoutId" component={ComposedDashboardPage} />
```
`ComposedDashboardPage` decides whether `:layoutId === 'new'` (compose
flow → mounts `<LayoutSurface>` in streaming mode) or treats the param
as an id (fetches `/api/layouts/:id`, hydrates `<LayoutSurface>`).

### 6.6 Sidebar — “My Dashboards”
`client/src/components/AgentSidebar.tsx:333-389`:
- Section header **My Dashboards**.
- “Compose a new dashboard” CTA → `/dashboard/composed/new`.
- Lists up to 6 pinned layouts via `GET /api/layouts?pinned=1`.
- Empty-state CTA when nothing is pinned yet.
- “+N more saved” link to a fuller list.

### 6.7 Widget Gallery (admin)
`client/src/pages/AdminWidgetGalleryPage.tsx`:
- Admin-only page (`/admin/widget-gallery`, gated by
  `/api/admin/widget-gallery/access`).
- Iterates `COMPONENT_REGISTRY` and renders one example of every block
  type using fixtures from `client/src/lib/widget-gallery-fixtures.ts`.
- Includes a sample composed `LayoutSpec` so reviewers can see the
  full surface end-to-end without invoking the model.

---

## 7. The Dashboards Themselves

Each dashboard page composes the same agent-first primitives in
slightly different ways. All are reachable from `AgentSidebar`. The
hero of every operational dashboard is a `<GenerativeWidget>` hitting
`/api/agent/widget`; sidecars and KPI strips are static. The “Compose
your own” pathway is the new `/dashboard/composed/:layoutId` route.

| Page | File | GenerativeWidget instances | AgentCommentary instances | Sidecar | Notes |
|---|---|---|---|---|---|
| Strategic landing | `client/src/pages/dashboard.tsx` | 0 | 0 | — | Static company overview; entry surface that links into the others. |
| TMO | `dashboard-tmo.tsx` | 3 | 3 | `PendingInterventionsSidecar agent="TMO"` | Hero + two follow-up agent shelves; local `AgentKpiTile` strip. |
| OKR | `dashboard-okr.tsx` | 3 | 1 | `PendingInterventionsSidecar agent="OKR"` | Hero + 2 secondary widgets, `<ActionItemsPanel>`, `<AgentKpiTile>` strip. |
| Risk | `dashboard-risk.tsx` | 2 | 1 | `PendingInterventionsSidecar agent="Risk"` | Hero + embedded `<RiskCenter embedded/>` inside an `<AgentWidgetCard>`. |
| Planning | `dashboard-planning.tsx` | 2 | 1 | `PendingInterventionsSidecar agent="Planning"` | Hero + `<AIRecommendations>`, Program Roadmap, Upcoming Deadlines cards. |
| OCM | `dashboard-ocm.tsx` | 2 | 1 | `PendingInterventionsSidecar agent="OCM"` | Hero + change-impact follow-up. |
| FinOps | `dashboard-finops.tsx` | 2 | 1 | `PendingInterventionsSidecar agent="FinOps"` | Hero + spend/forecast follow-up. |
| Governance | `dashboard-governance.tsx` | 2 | 0 | direct `useObject` call | Uses `/api/agent/insight` for the executive briefing instead of `/api/agent/widget`. |

Every hero call follows this pattern:

```tsx
<GenerativeWidget
  endpoint="/api/agent/widget"
  prompt={heroPrompt}                   // composed from local state
  context={{
    mode:        dataMode.toLowerCase(), // 'vro' | 'pmo'
    agent:       'OKR',                  // current agent persona
    companyName,                         // tenant display name
    currency,                            // tenant currency symbol
    kpis:        { /* live numbers */ },
  }}
/>
```

The `context` block is what the server's `buildPortfolioContextString`
extends with live tenant data before it reaches Claude. Page-specific
prompt phrasing is the only thing that varies between dashboards — the
infrastructure underneath is identical.

The `AgentCommandCenterRedesigned` component (lines ~115-460) is the
*executive* shell at the top of the experience: it has both a
`/api/agent/insight` hero (`useObject`) and a “Compose dashboard”
dialog that POSTs to `/api/agent/layout` and routes the result into
`/dashboard/composed/new`.

---

## 8. Tenant-Aware Brand Colour & Currency

### 8.1 Brand colour (`var(--color-brand-primary)`)
- The white-label config writes `--color-brand-primary`,
  `--color-brand-primary-light`, `--color-brand-primary-hover` onto
  `document.documentElement` when a tenant is loaded
  (`client/src/lib/whiteLabel.ts`).
- `client/src/lib/designTokens.ts:1-18` exports a `cssVar` map so
  components reference the var by name rather than the literal string:
  ```ts
  cssVar.brandPrimary === 'var(--color-brand-primary)';
  ```
- `agentColors.primary = cssVar.brandPrimary` (line 106) — every
  agent-first chart, badge and tile inherits from this token, so
  switching tenant from Unipol to AXA simply re-paints all charts.
- Recharts series in `GenerativeWidget` and the `BarChart` /
  `LineChart` blocks of `AgentSurface` accept `series[].color` from the
  spec but default to `cssVar.brandPrimary` when absent.

### 8.2 Currency
- The tenant's currency symbol (e.g. `€`, `$`) is exposed by
  `useCurrencySymbol` (`client/src/hooks/useWhiteLabel.ts`) and the
  shorthand alias `cs()` used in dashboard pages.
- Pages pass it down two ways:
  1. As `context.currency` in `GenerativeWidget` calls so the agent
     can print the correct symbol inside generated `value` strings.
  2. As inline formatting wrappers around any locally-computed numbers
     (KPIs, table cells, axis ticks).
- On the server, every endpoint that materialises currency in the
  prompt context uses `getServerCurrencySymbol(configId)` to pick the
  right symbol from the tenant config, so demo runs against AXA show
  Euros and Unipol shows Euros, while a US-based tenant would render
  in USD without any code changes.

---

## 9. Models & Providers Inventory

| Model | Provider | Used by | Why |
|---|---|---|---|
| `claude-sonnet-4-5` | Anthropic via `createAnthropic` | `/api/agent/widget`, `/api/agent/insight`, `/api/agent/ui`, `/api/agent/layout`, `executiveInsights`, `documentGrounding`, `podcastGenerator`, `askPM`, `copilot`, anthropic.ts default | Best structured-output quality + streaming reliability. |
| `claude-haiku-4-5` | Anthropic | `whiteLabelWizard.ts:1837` | Fast/cheap pass for low-stakes draft text. |
| `grok-3-mini` | xAI via `createXai` | `whiteLabelWizard.ts:1811` | Cost-tuned alternative for the wizard's bulk-research stage. |
| `sonar` | Perplexity via `createPerplexity` | `perplexityClient.ts:69` | Web-search-grounded research with citations. |
| `gemini-2.5-flash-image` | Replit Gemini integration | `server/replit_integrations/image/*` | Image generation for admin tooling. |

The Anthropic provider is centralised through a `getAnthropic()` helper
in `server/anthropic.ts` (and inlined `createAnthropic({ apiKey, baseURL })`
calls in agent endpoints). Both forms route through Replit's
`AI_INTEGRATIONS_ANTHROPIC_*` env vars so every Claude call is metered
through the same managed credential — there is **no** raw
`ANTHROPIC_API_KEY` in user code.

---

## 10. The Underlying Agents & Tools

### 10.1 Tool definitions — `server/agentTools.ts`
| Tool | Lines | Purpose |
|---|---|---|
| `fetchPortfolioSnapshot` | 58-108 | Returns aggregated tenant portfolio metrics for the model. |
| `fetchProjectDeepDive` | 113-… | Drill into one project: budget, OKR alignment, top risks, recent metrics. |
| `agentTools` export | 327 | The `ToolSet` Vercel AI SDK uses inside `streamText`. |

These tools are wired into the chat flow (`useChat` ↔ `streamText`) so
the model can chain calls — e.g. *“give me a portfolio snapshot, then
deep-dive on the worst project”*. They are **not** used by the
`streamObject` endpoints, which deliberately stay single-shot for
latency.

### 10.2 Agent personas
Each dashboard surfaces a named persona. They share infrastructure but
differ in prompt framing and the data source feeding the portfolio
context:

| Persona | Source data | Surface |
|---|---|---|
| TMO | Portfolio overview, KPIs, transformation roadmap | `dashboard-tmo.tsx` |
| OKR | Objectives + key-result progress | `dashboard-okr.tsx` |
| Risk | RAID register, intervention queue | `dashboard-risk.tsx` |
| Planning | Programme roadmap, deadlines, dependencies | `dashboard-planning.tsx` |
| OCM | Change-impact, adoption metrics | `dashboard-ocm.tsx` |
| FinOps | Budget vs spend, forecast, ROI | `dashboard-finops.tsx` |
| Governance | Executive briefings, decisions log | `dashboard-governance.tsx` |
| Co-Pilot | All of the above via the tool registry | `AICoPilot`, `AskPM` chat |

All personas read from the same `buildPortfolioContextString` so they
agree on the underlying numbers; the divergence is in *how* they
foreground them in their system prompts.

### 10.3 Background agents
- **Perplexity research** (`server/perplexityClient.ts`) — sonar-driven
  web research used to populate company / industry context. Gated
  behind explicit `triggerReapply: true` after the recent fix in
  `server/routes.ts` (lines ~7833 doc-upload and ~7928 PATCH config) so
  Perplexity no longer auto-fires on every document upload or config
  change.
- **Document grounding** (`server/documentGrounding.ts`) — extracts
  structured insight from uploaded PDFs.
- **AI ingestion** (`server/aiIngestion.ts`) — multi-pass
  `generateObject` pipeline that turns research blobs into rows in the
  warehouse.
- **White-label wizard** (`server/whiteLabelWizard.ts`) — Sonnet +
  Haiku + Grok cascade that bootstraps a brand-new tenant.
- **Podcast generator** (`server/podcastGenerator.ts`) — Sonnet
  long-form audio script.
- **Daily executive insights cache** (`server/executiveInsights.ts`) —
  Sonnet daily generation with read-through cache so the Command Center
  hero is instant on first paint.

---

## 11. What Was Hard-Coded (and Removed)

The agent-first migration happened in named tasks; relevant commits:

| Commit | Title | Effect |
|---|---|---|
| `a8dc80e` | Task #87 — Agent-First Dashboard Foundation + Command Center Redesign | Introduced `AgentSurface`, `AgentWidgetCard`, `AgentCommentary`, `DashboardShell`, the agent-first design tokens, and the redesigned Command Center. Replaced the previous static KPI/chart layout. |
| `e09b843` | Task #89 — Agent-first language on FinOps, Planning, OCM | Migrated three dashboards from hard-coded chart compositions to `<GenerativeWidget>` heros. |
| `77eaad1` | Roll out agent-first canvas to OKR, Risk, TMO | Same migration for the remaining operational dashboards. |
| `b7ac445` | Show new agent-first Risk dashboard in main navigation | Cut over the sidebar entry. |
| `ee83990` | Task #102 — Agent-first dashboard canvas smoke tests | Added end-to-end smoke tests for the new canvas. |
| `7877c20` / `3d25c06` / `4e48c7c` | Task #108 — Agent-Composed Dashboards | Added `dashboard_layouts` table, `LayoutSpec`, `/api/agent/layout`, `LayoutSurface`, `ComposedDashboardPage`, pin/save UX. |
| `8bbe0ca` | Task #111 — Drag widgets to rearrange composed dashboards | Drag-reorder for sections + blocks. |
| `1ad7c85` | Task #109 — Agent learns and respects user dashboard preferences | `buildUserLayoutPreferencesContext` injects pinned-layout summaries into the prompt. |
| `5bd2e12` | Task #115 — Template-aware compose flow | `templateId` body param + system-prompt template injection. |
| `f409809` | Task #114 — Default template for saved dashboards | Unique partial index, `getDefaultDashboardLayout`, sidebar surfacing. |
| `a318970` | Integration test for `/api/agent/layout` | Proves the route actually feeds pinned layouts into the system prompt and honours `excludeId`. |
| `63681b4` | “Add checks to prevent dashboard rendering errors during data streaming” | The `?? []` defaults on the seven `block.X.map(...)` sites in `AgentSurface`. |
| `8f0fff0` | “Improve AI-generated bullet points to correctly display bold text” | `renderInlineBold` helper in `GenerativeWidget`. |

**What's gone:**
- Hand-authored KPI strips, chart configs and alert lists in
  `dashboard-okr.tsx`, `dashboard-risk.tsx`, `dashboard-planning.tsx`,
  `dashboard-ocm.tsx`, `dashboard-finops.tsx`, `dashboard-tmo.tsx`,
  `dashboard-governance.tsx`. They now boil down to a
  `<DashboardShell>` plus a `<GenerativeWidget>` hero plus a
  `<PendingInterventionsSidecar>`, with the agent picking what to show.
- The static Co-Pilot insight tab — replaced by `useChat` +
  `MessageParts` in `AICoPilot.tsx` so message parts (text, tool calls,
  sources) render natively.
- Single-shot Anthropic calls migrated to the Vercel AI SDK during
  Task #71 / #73 / #75 (Perplexity), so there is **one** way to talk to
  models — `streamObject` for surfaces, `generateObject` for caches,
  `generateText` for plain text.
- The earlier “re-run Perplexity on every save” path — gated behind
  `triggerReapply: true` so silent re-runs stop happening.

**Currently being replaced** (Task #120, in progress): the *initial
seed* for the dashboard system templates is being moved from the page
files into editable `dashboard_layouts` rows so admins can tweak the
default each persona starts from.

---

## 12. Tests Around This Layer

- `tests/agentLayoutComposeWiring.test.ts` — proves `/api/agent/layout`
  injects the user's pinned layouts and the `templateId` summary into
  the system prompt, and honours `excludeId` so the active template
  isn't double-counted.
- `tests/agentToolsLayoutPrompt.test.ts` — covers the prompt-helpers in
  `agentTools.ts` (`buildUserLayoutPreferencesContext`,
  `summarizeLayoutSpecForPrompt`).
- `tests/dashboardLayouts.test.ts` — REST behaviour for `/api/layouts/*`
  (validation, ownership scoping, default-template invariant).
- `tests/dashboardLayoutsPersistence.test.ts` — Drizzle round-trip on
  the `dashboard_layouts` table, including the unique partial index for
  default templates.
- `tests/dashboardCanvasSmoke.test.ts` (Task #102 lineage) — smoke test
  for the agent-first dashboard canvas.
- `tests/agentTransformers.test.ts` — pure-function transformers used
  by the layout/edit pipeline.
- `tests/perplexityClient.test.ts`, `tests/applyWhiteLabel.test.ts`,
  `tests/preApplyValidation.test.ts`,
  `tests/documentGroundingOverrides.test.ts`,
  `tests/dataQualityScoring.test.ts`, `tests/currencyFormatters.test.ts`,
  `tests/agentSimulationTemplates.test.ts`, `tests/keyResults.test.ts`,
  `tests/initiativeCounts.test.ts` — adjacent suites that the agent
  surfaces depend on (research, white-label, currency formatting,
  KR/initiative aggregations).

Status: **156 / 156 tests passing**, `npm run check` clean.

---

## 13. Tenant Scoping (per-request resolver)

The dashboard is multi-tenant — every white-label config is its own logical
tenant, identified by `whiteLabelConfigs.id` (`configId`). Most user-data
tables (`projects`, `policies`, `businessUnits`, `kpis`, `alerts`,
`interventions`, `conversations`, `dashboardLayouts`, …) carry a `configId`
column and are scoped at the storage layer.

### Two resolvers, two contracts

| Resolver | File | When to use |
|---|---|---|
| `getActiveConfigId()` | `server/storage.ts` | Background jobs and any caller without an Express request — returns the **globally** most-recently-applied tenant. Cached for 30s. |
| `getRequestConfigId(req)` | `server/storage.ts` | Every `/api/*` handler that touches tenant-scoped data — returns the **per-request** tenant. |

### Transport

`getRequestConfigId(req)` reads the `x-config-id` HTTP header. The value is:

1. Trimmed and regex-checked (`/^[a-zA-Z0-9_\-]+$/`) so it can never carry SQL
   metacharacters into a `WHERE config_id = $1` clause.
2. Looked up against a 30-second cached whitelist of real
   `whiteLabelConfigs.id` values. Unknown / spoofed ids are rejected.
3. Fallback to `getActiveConfigId()` when the header is missing or invalid —
   so existing single-tenant clients keep working.

The whitelist cache is invalidated by `invalidateConfigCache()` whenever a
new white-label config is applied (so a freshly-onboarded tenant becomes
addressable within one request, not 30 seconds later).

### Storage signatures

The IStorage interface methods that touch tenant-scoped data accept
`configId?: string` as an **optional final** parameter. Implementations use
the supplied id when present and fall back to `getActiveConfigId()`
otherwise. Callers are expected to:

- Resolve the per-request id once at the route boundary
  (`const cfgId = await getRequestConfigId(req)`),
- Thread `cfgId` into every storage call inside the handler.

Currently scoped: `getProjects`, `getProject`, `createProject`,
`deleteProject`, `getProjectsByBusinessUnit`, `getInterventions`,
`createIntervention`, `updateInterventionStatus`, `getKpis`, `createKpi`,
`updateKpi`, `getAlerts`, `createAlert`, `updateAlertStatus`,
`createConversation`, `getConversation`, `listConversations`,
`deleteConversation`, `renameConversation`, `getMessages`, the dashboard
layout suite, and the executive insight history methods.

### Schema gaps that are intentional

A handful of tables deliberately have **no** `configId`:

- Junction tables (`policyBusinessUnitLinks`, `policyProjectLinks`, …) —
  scoping is inherited from their endpoints.
- Integration plumbing (`mcpServers`, `oauthCredentials`, `sourceSystems`)
  — global registry shared across tenants.
- Reference data (`projectTemplates`) — read-only catalog.
- `messages` — inherits scope from its parent `conversations` row via
  `conversationId` FK; tests against the parent enforce isolation.

### Background callers (global by design)

`server/agentSimulation.ts`, `server/reactiveMetricWatcher.ts`,
`server/executiveInsights.ts`, `server/portfolioData.ts`, and the
white-label wizard run from timers / cron / boot, with no Express request.
They keep `getActiveConfigId()` and write against the operator's most
recently selected tenant — see the header comment in each file.

### Browser transport

The client publishes the active tenant id to the API layer via
`setActiveConfigIdHeader(id)` (see `client/src/lib/queryClient.ts`).
`CompanyConfigProvider` calls it whenever `/api/white-label/active`
resolves a new tenant; from that point on, both `apiRequest()` and the
default `getQueryFn` attach `x-config-id` to every fetch. This is what
makes per-request scoping reachable from real browser sessions, not just
from cURL or tests.

**Per-tab override.** The outbound header resolver also checks for a
per-tab tenant override before the global id: if the URL contains
`?tenant=<configId>` (persisted into `localStorage.tenantOverride` on
first read), that value is used instead. This lets two browser sessions
on the same deployment view different tenants concurrently — one operator
switching `/api/white-label/active` no longer leaks into the other
session, because each session pins its own override.

### Authorization caveat

The current resolver only validates that the supplied `x-config-id` is
**syntactically valid** and **exists** in `whiteLabelConfigs`. It does
**not** yet verify that the authenticated user is a member of that
tenant. Because Replit Auth has no per-user → tenant mapping in the
schema today, an authenticated caller who knows another tenant's
`configId` could read scoped data through the wired endpoints. Closing
this gap requires a `userTenants` (or equivalent) table and is tracked
as a follow-up. Until then, treat `x-config-id` as a "which tenant
am I viewing" hint, not as an access-control boundary.

### Verification

- `tests/perRequestTenantScoping.test.ts` exercises the resolver
  (valid / unknown / illegal / missing headers) and proves cross-tenant
  isolation through `storage.getProjects(configId)` and
  `storage.getProject(id, configId)`.
- `tests/perRequestTenantScopingRest.test.ts` boots the real Express app
  and proves the resolver runs at the HTTP boundary: two `GET /api/projects`
  requests carrying different `x-config-id` headers return only the
  matching tenant's projects, and a spoofed/unknown header is rejected.
- Manual cURL: two requests to `/api/projects` carrying different
  `x-config-id` headers return only the matching tenant's projects.

---

## 14. Demo Cheat-Sheet

| Goal | Action |
|---|---|
| Show agent-first hero | Open any operational dashboard (TMO, OKR, Risk, Planning, OCM, FinOps). Watch the hero stream in. |
| Show composition | Sidebar → **My Dashboards → Compose a new dashboard**, then ask *“Compose an executive Value-Realization briefing for the AXA portfolio.”* |
| Show pinning | On the composed view, click pin — refresh — confirm it's still in the sidebar. |
| Show personalisation | Pin a couple of differently-shaped layouts, then ask the agent to compose a new dashboard without a template. The new layout will inherit the section style. |
| Show template-aware compose | Save a layout, mark it default, and compose from `/dashboard/composed/new` — the new spec reuses your section structure. |
| Show executive briefing | Open the Command Center hero — `/api/agent/insight` streaming. |
| Show chat with tools | Open Ask the PM, ask about the worst project. The model chains `fetchPortfolioSnapshot` → `fetchProjectDeepDive`. |
| Show admin gallery | `/admin/widget-gallery` (admin user) — every block type rendered against fixtures. |

---

*End of document.*
