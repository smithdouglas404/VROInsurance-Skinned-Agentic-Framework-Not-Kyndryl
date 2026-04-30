# Agent-First Dashboard Design Brief

> Task #87 — Foundation primitives + Command Center redesign.
> Owner: Dashboard squad. Status: foundation landed; sibling tasks roll out the
> remaining six dashboards on top of these primitives.

## 1 · Why agent-first

The Enterprise Transformation Dashboard is increasingly driven by the AI
agents (FinOps, Planning, OCM, OKR, Governance, TMO, Integrated Management).
Today the surface treats them as a side-panel — they comment on a static page
of widgets. The agent-first redesign inverts that: the agent **shapes** the
page (which widgets to render, which numbers to highlight, which interventions
to surface), and the human reads, intervenes, and approves.

Visual benchmarks: Lightdash (primary — generous breathing room, restrained
type, calm motion), Linear (information density without noise), Vercel
(elevated card surfaces), Stripe (inline-explanation patterns).

## 2 · Vercel AI SDK audit

| Capability               | Was used? | Now used?                  | Where                                                    |
| ------------------------ | --------- | -------------------------- | -------------------------------------------------------- |
| `streamText`             | Yes       | Yes (extended)             | `/api/ai/chat`, `/api/copilot/chat`, `/api/copilot/page-summary` |
| `useChat` (UIMessage)    | Yes       | Yes (extended to AICoPilot) | `useAIChat`, `AICoPilot` (now via `DefaultChatTransport`)|
| `tool()` definitions     | No        | **Yes — new**              | `server/agentTools.ts`                                   |
| Multi-step `stopWhen`    | No        | **Yes — new**              | `/api/ai/chat` (`stepCountIs(5)`)                        |
| `streamObject`           | No        | **Yes — new**              | `/api/agent/widget`, `/api/agent/insight`, `/api/agent/ui` |
| `useObject`              | No        | **Yes — new**              | `<GenerativeWidget>`, `<AgentSurface>`, hero of redesign |
| Full UIMessage parts     | Partial   | Yes                        | `<MessageParts>` renders text · reasoning · tool-* · source-url · data-* · step-start · file |
| `streamUI` (RSC)         | n/a       | Equivalent (no-RSC)        | Typed component-registry: `componentSpecSchema` (server) + `<AgentSurface>` (client) |

`DefaultChatTransport` (UIMessage protocol) supersedes the prior
`TextStreamChatTransport` use; `AICoPilot` now talks to `/api/ai/chat` and
gets tool calls / reasoning / sources back as first-class parts.

`streamUI` ships React Server Components and this app is Vite + Express with
no RSC runtime. The non-RSC equivalent is implemented as a typed component
registry: `componentSpecSchema` is a discriminated union of allow-listed
blocks (`KpiTile`, `BarChart`, `LineChart`, `AlertList`, `CommentaryBlock`,
`RecommendationList`); `<AgentSurface>` validates each `useObject` delta
against it and renders blocks from the client registry. Same UX (incremental
block arrival), deterministic security model — the model can never inject
HTML, scripts, or unknown components.

Deferred to sibling tasks: file/image parts in chat, persistent tool result
rendering across reloads, server-sent reasoning streams.

## 3 · Extended design tokens

`client/src/lib/designTokens.ts` (does **not** replace the existing token set —
all new entries are additive):

| Token group         | Purpose                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `agentColors`       | Indigo-leaning agent surface, accents, text. White-label-safe — no brand collisions.    |
| `commentaryColors`  | Background gradient for `<AgentCommentary>`, plus reasoning/source/confidence chip colors. |
| `widgetTokens`      | Card radius, padding, border, soft shadow used by every agent-first widget.              |
| `interventionTokens`| Per-status (`pending`/`approved`/`executing`/`dismissed`/`failed`) tone palette.         |
| `motionTokens`      | Lightdash-style restrained motion (180-220ms cubic-bezier, plus `reducedMotion`).        |
| `agentFirstTokens`  | Convenience export grouping all of the above.                                            |

Consumers should always reach for `agentFirstTokens.*` rather than hardcoding
hex values, so the white-label theme can override the indigo accent in one
place if needed.

## 4 · Foundation primitives

All under `client/src/components/agent-first/`:

### `<DashboardShell>` + `<DashboardRow>` + `<DashboardSurface>`

The canvas. Slot-style: `title`, `subtitle`, `titleSlot`, `actions`, `hero`,
`children` (main grid), `sidecar`. Each dashboard composes its own grid inside
`children`. Lightdash-style header rhythm; sidecar collapses below content on
mobile. `<DashboardSurface>` is the base card shape used by ad-hoc panels.

### `<AgentWidgetCard>`

Canonical widget anatomy: header (icon · title · badges · actions),
body (chart/KPI/table), optional inline `<AgentCommentary>`, optional footer.
Adds a `generative` flag to mark agent-composed cards with a soft indigo
surface and an "AI-generated" badge.

### `<AgentCommentary>`

Inline agent commentary primitive. Carries:

- `commentary` — the agent's 1–2 sentence reasoning, supports streaming with
  a typing indicator.
- `reasoning` — collapsed by default, expanded on demand.
- `sources` — citations with optional URL & caption.
- `confidence` — chip color/label keyed to high/medium/low thresholds.
- `compact` — when tucked inside another card to keep density tight.

### `<GenerativeWidget>`

Wraps `useObject` against `/api/agent/widget`. The agent picks the chart shape
(bar/line/pie/kpi/list) and supplies the data. Renders into the standard
`<AgentWidgetCard>` so generative widgets sit alongside static ones with no
visual incongruity. State coverage: loading, streaming, error, empty.

### `<ToolCallIntervention>`

Surfaces an agent `tool()` call as an interactive card. Tracks status
(`pending` / `approved` / `executing` / `dismissed` / `failed`), severity,
confidence, structured input (collapsible), and provides Approve / Dismiss
actions wired to the existing `/api/interventions/*` endpoints.

## 5 · Server tool calling + structured streams

`server/agentTools.ts` defines the tool set:

| Tool                            | Reads / Writes                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------ |
| `fetchPortfolioSnapshot`        | Read tenant projects → portfolio totals, status mix, top projects.                   |
| `fetchProjectDeepDive`          | Read project, risks, metrics for a single project id; `configId === activeConfigId` guard. |
| `listOpenInterventions`         | Read pending interventions (optional severity filter).                               |
| `proposeIntervention`           | **Write**: queues a new pending intervention via existing storage.                   |
| `recommendInterventionDecision` | **Read-only** advisory: returns an approve/dismiss recommendation + rationale.       |

There is intentionally no model-driven tool that mutates intervention status.
The earlier design considered an `executeIntervention` write tool; security
review rejected it because it would let the model approve/dismiss any
intervention by id without a tenant guard. The actual approve/dismiss
mutation stays a server-authenticated **human** action via
`POST /api/interventions/approve` and `POST /api/interventions/dismiss`,
both `isAuthenticated`-gated and tenant-scoped at
`storage.updateInterventionStatus` (refuses cross-tenant rows).

All tools call `getActiveConfigId()` so multi-tenant isolation is preserved.
Currency-sensitive output is normalised through `getServerCurrencySymbol()`
and the existing `applyCurrencyToText` transform on the chat stream.

The chat endpoint (`/api/ai/chat`) was extended with `tools: agentTools` and
`stopWhen: stepCountIs(5)` so the model can chain calls (snapshot → propose →
respond) inside a single user turn, and pipes the full UIMessage stream
protocol back to the client.

Three structured-stream endpoints (all `isAuthenticated`-gated; data scoped
to the active tenant via the storage layer):

- `POST /api/agent/widget`  — `streamObject` returning `widgetSpecSchema`. Consumed by `<GenerativeWidget>`.
- `POST /api/agent/insight` — `streamObject` returning `insightSpecSchema`. Consumed by the Command Center hero.
- `POST /api/agent/ui`      — `streamObject` returning `componentSpecSchema`. Consumed by `<AgentSurface>` (the streamUI-style surface).

All three seed the model with a pre-computed portfolio context block
(`buildPortfolioContextString`, currency-aware and tenant-scoped) so the
structured response stays fast and data-grounded.

## 6 · State-coverage rules

Every agent-first surface must cover all five states:

1. **Loading** — skeleton or spinner with a 1-line "what we're doing" caption.
2. **Streaming** — partial content shown immediately; typing indicator on
   the relevant element; "live" badge on the parent card.
3. **Empty** — explicit, friendly empty state (e.g. "No pending interventions.
   Agents will queue tool calls here when action is needed.").
4. **Error** — inline alert with the actual error message; never silent.
5. **Stale / fallback** — when an agent endpoint fails, the UI degrades to a
   deterministic local response (see `AICoPilot.fallbackRef`).

## 7 · Motion guidance

- Use `motionTokens.fadeIn` (180ms cubic-bezier) for content arrival.
- Use `motionTokens.slideIn` (220ms) for collapsible panels.
- Streaming text never animates per-token (lets the SDK pace itself); only the
  parent card fades in once.
- Respect `prefers-reduced-motion` — `motionTokens.reducedMotion` exists for
  hooks that need it (no hard-coded pulses or spinners > 1Hz).

## 8 · Command Center proof point

`client/src/components/agent-first/AgentCommandCenterRedesigned.tsx`
demonstrates every primitive together, in two modes (VRO and PMO) toggled via
a Tabs control:

| Slot                 | Pattern shown                                                              |
| -------------------- | -------------------------------------------------------------------------- |
| Hero                 | `useObject` against `/api/agent/insight` (streamed structured insight).    |
| Main grid · widget 1 | Static-but-restyled chart with inline `<AgentCommentary>`.                 |
| Main grid · widget 2 | KPI tiles + `<AgentCommentary>` (compact variant).                         |
| Main grid · widget 3 | `<GenerativeWidget>` against `/api/agent/widget` (single-chart spec).      |
| Main grid · widget 4 | `<AgentSurface>` against `/api/agent/ui` (multi-block streamUI surface).   |
| Sidecar              | `<ToolCallIntervention>` cards wired to live `/api/interventions`.         |

The redesigned cockpit is the only Command Center surface mounted from the
dashboard — the legacy `<AgentCommandCenter>` import was removed from
`client/src/pages/dashboard.tsx`. The standalone `/command-center` route
(`AgentCommandCenterPage`) — the operational interventions/discussions list
page — is unrelated and out of scope for this task.

## 9 · References

- Lightdash dashboard pages — content-first calm canvas, restrained type ramp.
- Linear inbox / project pages — dense but airy lists, status chip language.
- Vercel deployment overview — elevated card surfaces, soft indigo accents.
- Stripe Sigma / data tables — inline-explanation patterns and source caption.
