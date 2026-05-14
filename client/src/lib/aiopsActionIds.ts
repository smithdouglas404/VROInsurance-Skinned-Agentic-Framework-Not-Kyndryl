/**
 * Maps an `(agent, projectId | serviceId | valueStreamId | configId)` tuple
 * to the AIOps handoff action-id families emitted from
 * `server/aiopsSimulator.ts` `handoff()`.
 *
 * Used by intervention/recommendation rows on each agent dashboard so the
 * `useActionHighlight` hook can land on the *exact* row when the user clicks
 * an AIOps handoff badge (rather than the top-of-page banner).
 *
 * The same row may legitimately match multiple action-ids (e.g. a planning
 * intervention on project X may match `planning-scope-cut-X`,
 * `planning-rebalance-X`, `planning-vsm-X`). The hook uses a `~=` selector on
 * `data-action-ids` so any of the listed ids will hit.
 */

export type AiopsAgentKey =
  | 'finops'
  | 'planning'
  | 'pmo'
  | 'okr'
  | 'risk'
  | 'gov'
  | 'tmo'
  | 'ocm'
  | 'vro';

const AGENT_LABEL_TO_KEY: Record<string, AiopsAgentKey> = {
  finops: 'finops',
  planning: 'planning',
  'strategic planning': 'planning',
  pmo: 'pmo',
  okr: 'okr',
  risk: 'risk',
  governance: 'gov',
  gov: 'gov',
  tmo: 'tmo',
  ocm: 'ocm',
  vro: 'vro',
};

/** Normalize an `agentSource` / `agentFilter` string to the simulator key. */
export function normalizeAgentKey(agent: string | undefined | null): AiopsAgentKey | null {
  if (!agent) return null;
  const k = agent.toLowerCase().replace(/\s*agent\s*$/i, '').trim();
  return AGENT_LABEL_TO_KEY[k] ?? null;
}

export interface ActionIdContext {
  agent: string | undefined | null;
  projectId?: string | null;
  serviceId?: string | null;
  valueStreamId?: string | null;
  configId?: string | null;
}

/**
 * Return the candidate AIOps handoff action-ids that an intervention/row in
 * `agent`'s queue could correspond to, given the row's project/service/VS
 * context.
 */
export function actionIdsForRow(ctx: ActionIdContext): string[] {
  const key = normalizeAgentKey(ctx.agent);
  if (!key) return [];
  const ids: string[] = [];
  const { projectId: p, serviceId: s, valueStreamId: vs, configId: c } = ctx;

  switch (key) {
    case 'finops':
      if (s) ids.push(`finops-reserve-shortfall-${s}`, `finops-capacity-add-${s}`);
      if (c) ids.push(`finops-tool-spend-${c}`);
      break;
    case 'planning':
      if (s) ids.push(`planning-rightsize-${s}`, `planning-capacity-${s}`);
      if (p) ids.push(`planning-scope-cut-${p}`, `planning-rebalance-${p}`);
      if (vs) ids.push(`planning-vsm-${vs}`);
      break;
    case 'pmo':
      if (s) ids.push(`pmo-cost-savings-${s}`, `pmo-blocker-${s}`);
      if (p) ids.push(`pmo-scope-change-${p}`, `pmo-release-shift-${p}`);
      break;
    case 'okr':
      if (p) ids.push(`okr-realign-${p}`);
      if (vs) ids.push(`okr-vsm-link-${vs}`);
      break;
    case 'risk':
      if (s) ids.push(`risk-slo-breach-${s}`, `risk-incident-watch-${s}`);
      if (p) ids.push(`risk-residual-${p}`);
      break;
    case 'gov':
      if (s) ids.push(`gov-service-review-${s}`);
      if (p) ids.push(`gov-release-gate-${p}`);
      if (c) ids.push(`gov-dq-audit-${c}`, `gov-postmortem-${c}`);
      break;
    case 'tmo':
      if (p) ids.push(`tmo-staffing-${p}`);
      if (c) ids.push(`tmo-staffing-plan-${c}`, `tmo-dq-remediation-${c}`, `tmo-tool-rationalize-${c}`);
      break;
    case 'ocm':
      if (p) ids.push(`ocm-team-change-${p}`);
      if (c) ids.push(`ocm-skill-plan-${c}`, `ocm-culture-program-${c}`);
      break;
    case 'vro':
      if (vs) ids.push(`vro-stream-${vs}`);
      break;
  }
  return ids;
}

/** Convenience — joins ids with a space for the `data-action-ids` attribute. */
export function actionIdsAttr(ctx: ActionIdContext): string | undefined {
  const ids = actionIdsForRow(ctx);
  return ids.length > 0 ? ids.join(' ') : undefined;
}
