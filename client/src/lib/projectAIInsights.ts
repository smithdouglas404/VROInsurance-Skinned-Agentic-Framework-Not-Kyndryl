/**
 * Rich AI Insights generator for Project Detail page.
 *
 * Takes a normalised project blob and returns structured insights, recommendations
 * and predictive indicators (if no action is taken). Pure function — no I/O.
 */

export type InsightSeverity = 'critical' | 'high' | 'medium' | 'low' | 'positive';

export interface AIInsightItem {
  title: string;
  detail: string;
  action?: string;
  severity: InsightSeverity;
  metric?: string;
}

export interface PredictiveIndicator {
  horizon: string;          // "30 days" / "90 days" / "End of FY"
  outcome: string;          // What will happen
  impact: string;           // Quantified impact
  probability: number;      // 0-100
  severity: InsightSeverity;
}

export interface ProjectAIInsights {
  recommendations: AIInsightItem[];   // Actionable next steps
  vroValue: AIInsightItem[];          // Value-realisation perspective
  pmoSignals: AIInsightItem[];        // Delivery/operations signals
  predictiveIndicators: PredictiveIndicator[];  // What happens if no action
  executiveSummary: string;           // One-paragraph TL;DR
  overallHealth: 'green' | 'amber' | 'red';
  confidence: number;                 // 0-100
}

interface ProjectInput {
  id: string;
  name: string;
  status?: string;                    // green/amber/red/active/at-risk/critical
  priority?: string;                  // critical/high/medium/low
  safeStage?: string;
  startDate?: string;
  targetEndDate?: string;
  currentPI?: number;
  totalPIs?: number;
  velocity?: number;
  predictability?: number;            // 0-100
  flowEfficiency?: number;            // 0-100
  epicProgress?: number;              // 0-100
  expectedROI?: string;               // rich string
  roiValue?: number;                  // numeric IRR
  portfolioTheme?: string;
  budgetSpent?: number;               // in unit (e.g. €m)
  budgetTotal?: number;
  budgetUnit?: string;                // €m / $m
  deliverablesDone?: number;
  deliverablesTotal?: number;
  timelineElapsed?: number;
  timelineTotal?: number;
  artName?: string;
  description?: string;
  aiRecommendation?: string;
  aiInsight?: string;
  prediction?: string;
}

interface ProjectContext {
  milestones?: Array<{ name: string; status?: string; targetDate?: string }>;
  resources?: Array<{ role: string; allocation?: number | string }>;
  dependencies?: Array<{ name: string; health?: string; impactIfDelayed?: string }>;
  risks?: Array<{ description?: string; severity?: string }>;
  features?: Array<{ status?: string }>;
  today?: Date;
}

const fmtPct = (n: number) => `${Math.round(n)}%`;
const fmtMoney = (n: number, unit: string = '€m') => `${unit.startsWith('€') ? '€' : unit.startsWith('$') ? '$' : ''}${n.toFixed(1)}${unit.replace(/[€$]/, '')}`;

function statusToHealth(status?: string): 'green' | 'amber' | 'red' {
  const s = (status || '').toLowerCase();
  if (s === 'red' || s === 'critical' || s === 'off-track') return 'red';
  if (s === 'amber' || s === 'at-risk' || s === 'yellow') return 'amber';
  return 'green';
}

export function generateProjectInsights(
  p: ProjectInput,
  ctx: ProjectContext = {}
): ProjectAIInsights {
  const today = ctx.today ?? new Date();
  const milestones = ctx.milestones ?? [];
  const resources = ctx.resources ?? [];
  const dependencies = ctx.dependencies ?? [];
  const risks = ctx.risks ?? [];
  const features = ctx.features ?? [];

  const budgetSpent = p.budgetSpent ?? 0;
  const budgetTotal = p.budgetTotal ?? 0;
  const burnPct = budgetTotal > 0 ? (budgetSpent / budgetTotal) * 100 : 0;

  // Timeline elapsed %
  let elapsedPct = 0;
  if (p.startDate && p.targetEndDate) {
    const start = new Date(p.startDate).getTime();
    const end = new Date(p.targetEndDate).getTime();
    const now = today.getTime();
    if (end > start) elapsedPct = Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
  } else if (p.timelineElapsed && p.timelineTotal) {
    elapsedPct = (p.timelineElapsed / p.timelineTotal) * 100;
  }

  const burnVsTime = burnPct - elapsedPct;   // +ve = overspending vs schedule
  const deliverablePct = p.deliverablesTotal ? ((p.deliverablesDone ?? 0) / p.deliverablesTotal) * 100 : 0;
  const epicPct = p.epicProgress ?? 0;
  const predictability = p.predictability ?? 0;
  const flowEff = p.flowEfficiency ?? 0;
  const velocity = p.velocity ?? 0;

  const overdueMilestones = milestones.filter(m =>
    m.status !== 'completed' && m.targetDate && new Date(m.targetDate) < today
  );
  const upcomingMilestones = milestones.filter(m => {
    if (!m.targetDate || m.status === 'completed') return false;
    const days = (new Date(m.targetDate).getTime() - today.getTime()) / 86400000;
    return days >= 0 && days <= 60;
  });
  const completedMilestones = milestones.filter(m => m.status === 'completed').length;

  const redDeps = dependencies.filter(d => (d.health || '').toLowerCase() === 'red').length;
  const amberDeps = dependencies.filter(d => ['amber', 'yellow'].includes((d.health || '').toLowerCase())).length;

  const highRisks = risks.filter(r => ['high', 'critical'].includes((r.severity || '').toLowerCase())).length;
  const totalRisks = risks.length;

  const completedFeatures = features.filter(f => ['done', 'completed', 'released'].includes((f.status || '').toLowerCase())).length;
  const inProgressFeatures = features.filter(f => ['in-progress', 'in-development', 'iteration-execution'].includes((f.status || '').toLowerCase())).length;

  const health = statusToHealth(p.status);

  // ============ RECOMMENDATIONS ============
  const recommendations: AIInsightItem[] = [];

  // 1. Budget vs schedule
  if (burnVsTime > 15) {
    recommendations.push({
      title: 'Budget burn exceeds schedule pace',
      detail: `Spent ${fmtPct(burnPct)} of ${fmtMoney(budgetTotal, p.budgetUnit || '€m')} budget while only ${fmtPct(elapsedPct)} of timeline has elapsed (${fmtPct(burnVsTime)} ahead).`,
      action: `Convene a finance review with the ${p.artName || 'ART'} owner; rebaseline forecast or shift contingency to back-half deliverables.`,
      severity: burnVsTime > 25 ? 'critical' : 'high',
      metric: `${burnVsTime > 0 ? '+' : ''}${burnVsTime.toFixed(0)} pp vs schedule`,
    });
  } else if (burnVsTime < -15 && elapsedPct > 30) {
    recommendations.push({
      title: 'Under-spend may indicate slow execution',
      detail: `Burn is ${fmtPct(Math.abs(burnVsTime))} behind elapsed time (${fmtPct(burnPct)} spent vs ${fmtPct(elapsedPct)} elapsed). Ramp-up may be slower than planned.`,
      action: 'Check resource on-boarding velocity and vendor PO status; release blocked invoices.',
      severity: 'medium',
      metric: `${burnVsTime.toFixed(0)} pp vs schedule`,
    });
  }

  // 2. Predictability
  if (predictability > 0 && predictability < 70) {
    recommendations.push({
      title: 'Low PI predictability needs commitment review',
      detail: `Predictability of ${fmtPct(predictability)} is below the 80% SAFe threshold. Teams are over-committing or scope is unstable.`,
      action: 'Run a 2-hour PI commitment retro with Scrum Masters; trim WIP and re-baseline next PI capacity at -15%.',
      severity: predictability < 50 ? 'high' : 'medium',
      metric: `${fmtPct(predictability)} predictability`,
    });
  }

  // 3. Flow efficiency
  if (flowEff > 0 && flowEff < 40) {
    recommendations.push({
      title: 'Flow efficiency is low — too much wait time',
      detail: `Flow efficiency of ${fmtPct(flowEff)} suggests stories spend most cycle time in queues, not active work. Typical SAFe target is 50–60%.`,
      action: 'Map the value stream; identify the biggest queue (most often code review or environment provisioning) and apply a WIP limit.',
      severity: flowEff < 25 ? 'high' : 'medium',
      metric: `${fmtPct(flowEff)} flow eff.`,
    });
  }

  // 4. Overdue milestones
  if (overdueMilestones.length > 0) {
    recommendations.push({
      title: `${overdueMilestones.length} milestone${overdueMilestones.length > 1 ? 's' : ''} past due`,
      detail: `Overdue: ${overdueMilestones.slice(0, 2).map(m => m.name).join('; ')}${overdueMilestones.length > 2 ? `, +${overdueMilestones.length - 2} more` : ''}.`,
      action: 'Re-plan with the RTE in the next ART sync; communicate revised dates to stakeholders within 5 working days.',
      severity: overdueMilestones.length > 1 ? 'critical' : 'high',
      metric: `${overdueMilestones.length} overdue`,
    });
  }

  // 5. Dependencies at risk
  if (redDeps > 0) {
    recommendations.push({
      title: `${redDeps} red dependency block${redDeps > 1 ? 's' : ''} in flight`,
      detail: `Cross-team dependencies are reporting red status. These typically slip the PI by 1–2 sprints if not unblocked within the next iteration.`,
      action: 'Escalate to the Solution Train sync; agree owner + unblock SLA in writing this week.',
      severity: 'high',
      metric: `${redDeps} red dep${redDeps > 1 ? 's' : ''}`,
    });
  }

  // 6. Resource thin / single-points
  const resCount = resources.length;
  if (resCount < 5) {
    recommendations.push({
      title: 'Team is sub-scale for SAFe delivery',
      detail: `Only ${resCount} named resource${resCount === 1 ? '' : 's'} on the project. SAFe ARTs typically run with 7–11 FTE per project workstream.`,
      action: `Open an immediate hiring requisition with the ${p.artName || 'ART'} talent partner; consider a vendor squad as a 6-month bridge.`,
      severity: resCount < 3 ? 'high' : 'medium',
      metric: `${resCount} FTE`,
    });
  }

  // 7. High risks
  if (highRisks > 0) {
    recommendations.push({
      title: `${highRisks} high-severity risk${highRisks > 1 ? 's' : ''} not yet mitigated`,
      detail: `Top open risk: ${risks.find(r => ['high', 'critical'].includes((r.severity || '').toLowerCase()))?.description || 'see risk register'}.`,
      action: 'Assign mitigation owner per risk; set 30-day burn-down KPI on the risk register.',
      severity: 'high',
      metric: `${highRisks}/${totalRisks} high`,
    });
  }

  // 8. Stage-specific
  if (p.safeStage === 'pi-planning') {
    recommendations.push({
      title: 'PI Planning stage — lock objectives now',
      detail: 'Project is still in PI planning. Each week of delay before iteration execution costs ~2% of the PI value.',
      action: `Hold the 2-day PI Planning event in the next 10 working days; confirm 3–5 PI objectives per team.`,
      severity: 'medium',
    });
  }

  // 9. ROI confidence reinforcement (positive when on-track)
  if (health === 'green' && p.roiValue && p.roiValue > 20 && burnVsTime < 5) {
    recommendations.push({
      title: 'On track to deliver ROI commitment',
      detail: `Health is green, burn is in line with schedule, and forecasted IRR of ${fmtPct(p.roiValue)} is above the 20% portfolio hurdle.`,
      action: 'Maintain pace; consider accelerating Wave-2 scope to capture early benefits.',
      severity: 'positive',
      metric: `${fmtPct(p.roiValue)} IRR`,
    });
  }

  // ============ VRO VALUE INSIGHTS ============
  const vroValue: AIInsightItem[] = [];

  vroValue.push({
    title: 'Strategic alignment',
    detail: `Project is anchored in the "${p.portfolioTheme || 'enterprise'}" portfolio theme${p.artName ? ` and runs on the ${p.artName}` : ''}. ${p.expectedROI || 'Expected ROI not set.'}`,
    severity: 'positive',
  });

  if (p.roiValue && budgetTotal > 0) {
    const expectedNetBenefit = (p.roiValue / 100) * budgetTotal * 3; // 3-yr horizon
    vroValue.push({
      title: 'Forecast net value',
      detail: `Modelled net benefit ≈ ${fmtMoney(expectedNetBenefit, p.budgetUnit || '€m')} over 3 years on a ${fmtMoney(budgetTotal, p.budgetUnit || '€m')} investment, assuming ${fmtPct(p.roiValue)} IRR holds.`,
      severity: p.roiValue > 25 ? 'positive' : 'medium',
      metric: `${fmtMoney(expectedNetBenefit, p.budgetUnit || '€m')} NPV`,
    });
  }

  if (deliverablePct > 0) {
    vroValue.push({
      title: 'Outcome delivery progress',
      detail: `${p.deliverablesDone ?? 0} of ${p.deliverablesTotal ?? 0} committed outcomes delivered (${fmtPct(deliverablePct)}). Epic progress sits at ${fmtPct(epicPct)}.`,
      severity: deliverablePct >= elapsedPct ? 'positive' : deliverablePct >= elapsedPct - 15 ? 'medium' : 'high',
      metric: `${fmtPct(deliverablePct)} delivered`,
    });
  }

  if (completedMilestones > 0) {
    vroValue.push({
      title: 'Milestone realisation',
      detail: `${completedMilestones} of ${milestones.length} milestones complete. ${upcomingMilestones.length > 0 ? `Next 60-day window has ${upcomingMilestones.length} milestone${upcomingMilestones.length > 1 ? 's' : ''}: ${upcomingMilestones.slice(0, 2).map(m => m.name).join('; ')}.` : 'No milestones in the next 60 days — re-check the cadence.'}`,
      severity: completedMilestones / Math.max(1, milestones.length) >= 0.5 ? 'positive' : 'medium',
      metric: `${completedMilestones}/${milestones.length}`,
    });
  }

  if (features.length > 0) {
    vroValue.push({
      title: 'Feature throughput',
      detail: `${completedFeatures} features released, ${inProgressFeatures} in-flight, of ${features.length} total committed. Velocity ${velocity || 'n/a'} story-points / sprint.`,
      severity: 'positive',
      metric: `${completedFeatures}/${features.length}`,
    });
  }

  // ============ PMO DATA FEEDS / OPERATIONAL SIGNALS ============
  const pmoSignals: AIInsightItem[] = [];

  pmoSignals.push({
    title: 'Budget utilisation',
    detail: `${fmtMoney(budgetSpent, p.budgetUnit || '€m')} spent of ${fmtMoney(budgetTotal, p.budgetUnit || '€m')} (${fmtPct(burnPct)}). Schedule elapsed: ${fmtPct(elapsedPct)}.`,
    severity: Math.abs(burnVsTime) <= 10 ? 'positive' : burnVsTime > 10 ? 'high' : 'medium',
    metric: `${fmtPct(burnPct)} burn`,
  });

  pmoSignals.push({
    title: 'PI execution',
    detail: `Currently in PI ${p.currentPI ?? '—'} of ${p.totalPIs ?? '—'}. SAFe stage: ${(p.safeStage || 'unknown').replace(/-/g, ' ')}.`,
    severity: 'positive',
    metric: `PI ${p.currentPI ?? '?'}/${p.totalPIs ?? '?'}`,
  });

  if (predictability > 0 || velocity > 0 || flowEff > 0) {
    pmoSignals.push({
      title: 'Delivery KPIs',
      detail: `Velocity ${velocity || 0} sp/sprint · Predictability ${fmtPct(predictability)} · Flow efficiency ${fmtPct(flowEff)}.`,
      severity: predictability >= 80 && flowEff >= 40 ? 'positive' : predictability < 60 || flowEff < 30 ? 'high' : 'medium',
    });
  }

  pmoSignals.push({
    title: 'Resourcing',
    detail: `${resCount} named resource${resCount === 1 ? '' : 's'} allocated${resources.length > 0 ? ` across ${new Set(resources.map(r => r.role)).size} distinct roles` : ''}.`,
    severity: resCount >= 7 ? 'positive' : resCount >= 4 ? 'medium' : 'high',
    metric: `${resCount} FTE`,
  });

  if (dependencies.length > 0) {
    pmoSignals.push({
      title: 'Dependencies health',
      detail: `${dependencies.length} cross-team dependencies tracked: ${redDeps} red, ${amberDeps} amber, ${dependencies.length - redDeps - amberDeps} green.`,
      severity: redDeps > 0 ? 'high' : amberDeps > 0 ? 'medium' : 'positive',
      metric: `${redDeps + amberDeps}/${dependencies.length} at risk`,
    });
  }

  if (totalRisks > 0) {
    pmoSignals.push({
      title: 'Risk register',
      detail: `${totalRisks} open risk${totalRisks === 1 ? '' : 's'} on the register, ${highRisks} rated high/critical.`,
      severity: highRisks > 0 ? 'high' : 'medium',
      metric: `${highRisks}/${totalRisks} high`,
    });
  }

  // ============ PREDICTIVE INDICATORS — IF NO ACTION TAKEN ============
  const predictiveIndicators: PredictiveIndicator[] = [];

  // Budget overrun forecast
  if (burnVsTime > 10 && elapsedPct < 95) {
    const remainingTime = Math.max(1, 100 - elapsedPct);
    const projectedFinalBurn = burnPct + ((burnPct / Math.max(1, elapsedPct)) - 1) * remainingTime;
    const overrunPct = Math.max(0, projectedFinalBurn - 100);
    if (overrunPct > 5) {
      const overrunAmt = (overrunPct / 100) * budgetTotal;
      predictiveIndicators.push({
        horizon: 'Project end',
        outcome: `Budget overrun of ${fmtMoney(overrunAmt, p.budgetUnit || '€m')} (${fmtPct(overrunPct)} above plan)`,
        impact: `${fmtMoney(overrunAmt, p.budgetUnit || '€m')} unplanned spend; portfolio reserve depleted; finance committee escalation likely.`,
        probability: Math.min(90, 50 + burnVsTime),
        severity: overrunPct > 15 ? 'critical' : 'high',
      });
    }
  }

  // ROI erosion
  if (p.roiValue && (overdueMilestones.length > 0 || burnVsTime > 15)) {
    const slipMonths = overdueMilestones.length * 1.5 + Math.max(0, burnVsTime / 10);
    const irrErosion = Math.min(p.roiValue * 0.4, slipMonths * 1.2);
    predictiveIndicators.push({
      horizon: '6 months',
      outcome: `IRR erodes from ${fmtPct(p.roiValue)} to ~${fmtPct(p.roiValue - irrErosion)}`,
      impact: `Loss of ~${fmtPct(irrErosion)} IRR ≈ ${fmtMoney((irrErosion / 100) * budgetTotal * 3, p.budgetUnit || '€m')} NPV foregone over the 3-yr horizon.`,
      probability: 65 + Math.min(25, overdueMilestones.length * 8),
      severity: 'high',
    });
  }

  // Predictability spiral
  if (predictability > 0 && predictability < 70) {
    predictiveIndicators.push({
      horizon: 'Next 2 PIs',
      outcome: 'Commitment credibility erodes with stakeholders',
      impact: `At ${fmtPct(predictability)} predictability, expect 1–2 missed PI objectives per ART, downstream replanning of dependent projects, and a confidence haircut at the next portfolio review.`,
      probability: 70,
      severity: predictability < 50 ? 'high' : 'medium',
    });
  }

  // Dependency cascade
  if (redDeps > 0) {
    predictiveIndicators.push({
      horizon: '60 days',
      outcome: `${redDeps} dependent workstream${redDeps > 1 ? 's' : ''} slip by 1–2 sprints`,
      impact: 'Cascading slip across the Solution Train; downstream features de-scoped from the next PI; integration testing window compressed.',
      probability: 75,
      severity: 'high',
    });
  }

  // Talent / scale
  if (resCount > 0 && resCount < 4) {
    predictiveIndicators.push({
      horizon: '90 days',
      outcome: 'Key-person dependency triggers single-point-of-failure',
      impact: 'A single departure or extended absence stalls 60–80% of in-flight work for 4–6 weeks; vendor day-rate premiums eat into ROI.',
      probability: 60,
      severity: 'medium',
    });
  }

  // Risk materialisation
  if (highRisks > 0) {
    predictiveIndicators.push({
      horizon: 'This FY',
      outcome: `${highRisks} high-severity risk${highRisks > 1 ? 's' : ''} materialise${highRisks === 1 ? 's' : ''}`,
      impact: 'Each high risk historically translates to ~5–10% schedule slip and ~3–7% budget impact when not actively mitigated.',
      probability: 55 + highRisks * 8,
      severity: 'high',
    });
  }

  // Regulatory / compliance projects: penalty exposure
  const isRegulatory = /regulat|complian|risk|govern|dora|csrd|solvency/i.test(p.name + ' ' + (p.description || ''));
  if (isRegulatory && (overdueMilestones.length > 0 || health !== 'green')) {
    predictiveIndicators.push({
      horizon: 'Filing window',
      outcome: 'Regulatory deadline at risk',
      impact: 'Possible supervisory engagement, public remediation plan, and reputational exposure with rating agencies. Remediation cost typically 2–4× original delivery cost.',
      probability: 50,
      severity: 'critical',
    });
  }

  // Always include a baseline "do-nothing" indicator if list is short
  if (predictiveIndicators.length === 0) {
    predictiveIndicators.push({
      horizon: 'Next quarter',
      outcome: 'Project remains on plan with normal variance',
      impact: 'No material deviation expected; maintain monthly steering review cadence and refresh ROI assumptions at each PI boundary.',
      probability: 80,
      severity: 'positive',
    });
  }

  // ============ EXECUTIVE SUMMARY ============
  const summaryBits: string[] = [];
  summaryBits.push(`${p.name} is currently ${health === 'green' ? 'on track' : health === 'amber' ? 'at risk' : 'off track'}`);
  summaryBits.push(`with ${fmtPct(burnPct)} of budget consumed against ${fmtPct(elapsedPct)} of timeline`);
  if (p.roiValue) summaryBits.push(`forecasting ${fmtPct(p.roiValue)} IRR`);
  if (overdueMilestones.length > 0) summaryBits.push(`${overdueMilestones.length} milestone${overdueMilestones.length > 1 ? 's' : ''} are past due`);
  if (redDeps > 0) summaryBits.push(`${redDeps} red dependenc${redDeps > 1 ? 'ies' : 'y'} need escalation`);
  if (highRisks > 0) summaryBits.push(`${highRisks} high-severity risk${highRisks > 1 ? 's are' : ' is'} unmitigated`);
  if (recommendations.filter(r => r.severity === 'critical' || r.severity === 'high').length === 0 && health === 'green') {
    summaryBits.push('no immediate intervention required');
  }
  const executiveSummary = summaryBits.join(', ') + '.';

  // Confidence score
  let confidence = 50;
  if (predictability > 0) confidence += (predictability - 50) * 0.4;
  if (milestones.length > 0) confidence += 10;
  if (resources.length >= 5) confidence += 10;
  if (features.length > 0) confidence += 5;
  if (overdueMilestones.length > 0) confidence -= overdueMilestones.length * 5;
  if (redDeps > 0) confidence -= redDeps * 8;
  confidence = Math.max(20, Math.min(95, confidence));

  return {
    recommendations: recommendations.length > 0 ? recommendations : [{
      title: 'No immediate action required',
      detail: 'All measured KPIs are within tolerance. Maintain monthly steering reviews and refresh assumptions at the next PI boundary.',
      severity: 'positive',
    }],
    vroValue,
    pmoSignals,
    predictiveIndicators,
    executiveSummary,
    overallHealth: health,
    confidence: Math.round(confidence),
  };
}

export const SEVERITY_STYLES: Record<InsightSeverity, { bg: string; border: string; text: string; icon: string; label: string }> = {
  critical: { bg: 'bg-red-50',     border: 'border-red-300',     text: 'text-red-900',     icon: 'text-red-600',     label: 'Critical' },
  high:     { bg: 'bg-orange-50',  border: 'border-orange-300',  text: 'text-orange-900',  icon: 'text-orange-600',  label: 'High' },
  medium:   { bg: 'bg-amber-50',   border: 'border-amber-300',   text: 'text-amber-900',   icon: 'text-amber-600',   label: 'Medium' },
  low:      { bg: 'bg-blue-50',    border: 'border-blue-200',    text: 'text-blue-900',    icon: 'text-blue-600',    label: 'Low' },
  positive: { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-900', icon: 'text-emerald-600', label: 'Healthy' },
};
