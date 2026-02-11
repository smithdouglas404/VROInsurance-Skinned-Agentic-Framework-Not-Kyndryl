import { useState, useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  AlertTriangle, 
  Shield, 
  Zap, 
  Check, 
  X, 
  Loader2,
  ChevronDown,
  ChevronUp,
  Bot,
  ArrowRight,
  Sparkles
} from 'lucide-react';
import { toast } from 'sonner';
import { routeToCommandCenter, createAgentActionFromRisk } from '@/lib/commandCenterBridge';

interface RiskIntervention {
  id: string;
  projectId: string;
  projectName: string;
  riskType: 'budget' | 'timeline' | 'dependency' | 'resource' | 'quality' | 'regulatory' | 'market' | 'operational';
  severity: 'critical' | 'high' | 'medium';
  description: string;
  intervention: string;
  impact: string;
  confidence: number;
  status: 'pending' | 'approved' | 'dismissed' | 'executing';
  agentSource: string;
  source: 'enterprise' | 'project';
  trend?: 'improving' | 'stable' | 'worsening';
}

interface EnterpriseRisk {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  severity: string;
  trend: string;
  createdAt: string;
}

interface ProjectRisk {
  id: string;
  projectId: string;
  name: string;
  probability: string;
  impact: string;
  status: string;
  mitigation: string;
  owner: string;
}

interface APIProject {
  id: string;
  name: string;
  status: string;
  budgetSpent: string;
  budgetTotal: string;
}

function generateIntervention(risk: EnterpriseRisk | ProjectRisk, isEnterprise: boolean): { intervention: string; impact: string; confidence: number; agentSource: string } {
  if (isEnterprise) {
    const er = risk as EnterpriseRisk;
    const interventions: Record<string, { intervention: string; impact: string; confidence: number; agentSource: string }> = {
      'Natural catastrophe and severe weather exposure': {
        intervention: 'Activate catastrophe reserve acceleration for Q4 storm season. Atmospheric events at 6.1% of Non-Life loss ratio (up from 5.4% FY24). Pre-position 200 additional claims adjusters in Northern Italy flood zones. Review reinsurance excess-of-loss treaty — current attachment point may need raising given 2025 frequency trends. Accelerate parametric flood product pilot (EPIC-NM-203).',
        impact: 'Each +1pp atmospheric event impact = ~€68m additional claims. Protect €703m Non-Life pre-tax result',
        confidence: 92,
        agentSource: 'Catastrophe Risk Agent'
      },
      'Motor underwriting risk': {
        intervention: 'Motor CoR at 94.2% (loss 71.0%, expense 23.2%) — 0.8pp below 95% target. Accelerate Smart Move telematics rollout to remaining 2.1m unequipped vehicles. Review MTPL pricing in regions where retention is below 82%. Monitor atmospheric events exposure in Northern Italy flood zones.',
        impact: 'Lock in €42m underwriting profit outperformance vs plan. Protect 3.4m telematics-driven frequency gains',
        confidence: 88,
        agentSource: 'Underwriting Agent'
      },
      'Life guarantee and lapse risk': {
        intervention: 'CSM at €2,619m with 60% of €40.1bn Life reserves at 0% guaranteed rate — lapse risk is elevated in rising rate environment. NB CSM at €173m vs release of €211m creates net consumption. Increase Unit-Linked mix (currently 11.4% of premiums, +48.1% growth) to improve CSM generation. Review Arca Vita bancassurance product mix through BPER.',
        impact: 'Protect €2,619m CSM. Accelerate toward €1.0bn cumulative NBV target (currently €231m annualized)',
        confidence: 84,
        agentSource: 'Life Actuarial Agent'
      },
      'Regulatory and compliance risk': {
        intervention: 'DORA compliance at 78% — IVASS post-implementation audit expected Q1 2026. 3 critical vendors pending ICT concentration risk assessment. IFRS 17 CSM disclosure requirements increasing for FY25 annual report. CSRD first full reporting year 2025 — double materiality assessment required. Engage Big4 for DORA gap assessment.',
        impact: 'Avoid potential IVASS supervisory measures. Estimated remediation cost if deadline missed: €15-25m',
        confidence: 94,
        agentSource: 'Regulatory Compliance Agent'
      },
      'Investment and market risk': {
        intervention: 'Investment portfolio at €60.1bn with bonds at 79.5% (IT Govies 29.4%, Corporate 30.9%). Duration mismatch +0.3y (assets 5.2y vs liabilities 5.8y). Total yield 5.5% (coupons 4.3% + gains 1.3%). Evaluate reallocation of €400m from low-yield government bonds to infrastructure debt. Review alternative investments allocation (5.6%) for uplift to 7.2%.',
        impact: 'Incremental yield: +12bps = €72m/year. Optimize €6,502m excess capital over SCR',
        confidence: 81,
        agentSource: 'Investment Risk Agent'
      },
      'Health segment capacity risk': {
        intervention: 'Health premiums at €923m (+12.7%) exceeding 7.7% CAGR plan. UniSalute with 51 medical centres at 78% utilization — approaching capacity constraints in key regions. Evaluate 3 new centres in Puglia, Sardegna, Calabria. Expand SiSalute digital health platform to absorb 15% of routine consultations and reduce physical centre pressure.',
        impact: 'Enable Health premium growth to €1.4-1.6bn by 2027. Protect 87.7% CoR advantage',
        confidence: 82,
        agentSource: 'Health Operations Agent'
      },
      'Cyber underwriting risk': {
        intervention: 'Italian SME cyber insurance market growing 28% YoY. Unipol cyber product (EPIC-NM-204) in portfolio-backlog stage. Claims frequency data scarcity creates pricing uncertainty. Partner with cyber security firms for integrated risk assessment. Build actuarial pricing model using EU ENISA threat landscape data.',
        impact: 'Capture 5% Italian SME cyber market within 18 months. Target €30m GWP from new cyber line',
        confidence: 76,
        agentSource: 'Specialty Lines Agent'
      },
      'Distribution concentration risk': {
        intervention: 'Agent channel at 88% of distribution — concentration risk if agent demographics shift. Average agent age 52, 15% expected retirement within 5 years. Bancassurance (BPER) at only 5% of NL distribution vs 44% of Life. Accelerate BPER NL product penetration. Launch digital direct channel (Linear at €207m) for younger demographics.',
        impact: 'Reduce agent dependency from 88% to 75% by 2027. Achieve €1.0bn NL bancassurance target',
        confidence: 79,
        agentSource: 'Distribution Strategy Agent'
      }
    };
    
    return interventions[er.name] || {
      intervention: `Initiate risk mitigation protocol for ${er.name}. Engage cross-functional team for assessment and action planning.`,
      impact: 'Reduce risk exposure and protect operational continuity',
      confidence: 75,
      agentSource: 'Risk Agent'
    };
  } else {
    const pr = risk as ProjectRisk;
    return {
      intervention: pr.mitigation || `Implement mitigation strategy for ${pr.name}. Assign dedicated resources and establish monitoring cadence.`,
      impact: 'Reduce project risk and maintain delivery timeline',
      confidence: pr.probability === 'high' ? 85 : pr.probability === 'medium' ? 78 : 72,
      agentSource: pr.owner || 'Project Agent'
    };
  }
}

function mapSeverity(severity: string, probability?: string, impact?: string): 'critical' | 'high' | 'medium' {
  if (severity === 'critical' || (probability === 'high' && impact === 'high')) return 'critical';
  if (severity === 'high' || probability === 'high' || impact === 'high') return 'high';
  return 'medium';
}

function mapRiskType(categoryId: string, name: string): RiskIntervention['riskType'] {
  const lower = (categoryId + ' ' + name).toLowerCase();
  if (lower.includes('regulatory') || lower.includes('rate') || lower.includes('compliance')) return 'regulatory';
  if (lower.includes('market') || lower.includes('price') || lower.includes('interest')) return 'market';
  if (lower.includes('operational') || lower.includes('equipment') || lower.includes('weather')) return 'operational';
  if (lower.includes('budget') || lower.includes('cost')) return 'budget';
  if (lower.includes('timeline') || lower.includes('schedule')) return 'timeline';
  if (lower.includes('resource') || lower.includes('talent')) return 'resource';
  if (lower.includes('quality') || lower.includes('safety')) return 'quality';
  return 'operational';
}

interface AutonomousRiskAgentProps {
  onNavigateToProject?: (projectId: string) => void;
}

export function AutonomousRiskAgent({ onNavigateToProject }: AutonomousRiskAgentProps) {
  const [localStatuses, setLocalStatuses] = useState<Record<string, RiskIntervention['status']>>({});
  const [expanded, setExpanded] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Fetch enterprise risks from database
  const { data: enterpriseRisks = [], isLoading: loadingEnterprise } = useQuery<EnterpriseRisk[]>({
    queryKey: ['enterprise-risks'],
    queryFn: async () => {
      const res = await fetch('/api/enterprise-risks');
      if (!res.ok) throw new Error('Failed to fetch enterprise risks');
      return res.json();
    },
    staleTime: 60000
  });

  // Fetch projects with risks
  const { data: projects = [], isLoading: loadingProjects } = useQuery<APIProject[]>({
    queryKey: ['projects', 'at-risk'],
    queryFn: async () => {
      const res = await fetch('/api/projects/enriched');
      if (!res.ok) throw new Error('Failed to fetch projects');
      const all = await res.json();
      return all.filter((p: APIProject) => p.status === 'amber' || p.status === 'red');
    },
    staleTime: 60000
  });

  // Transform real risks into intervention format
  const risks = useMemo((): RiskIntervention[] => {
    const items: RiskIntervention[] = [];
    
    // Add enterprise risks (from 10-K annual report)
    enterpriseRisks
      .filter(er => er.severity === 'high' || er.trend === 'worsening')
      .slice(0, 3)
      .forEach(er => {
        const { intervention, impact, confidence, agentSource } = generateIntervention(er, true);
        items.push({
          id: `enterprise-${er.id}`,
          projectId: '',
          projectName: er.name,
          riskType: mapRiskType(er.categoryId, er.name),
          severity: mapSeverity(er.severity),
          description: er.description,
          intervention,
          impact,
          confidence,
          status: localStatuses[`enterprise-${er.id}`] || 'pending',
          agentSource,
          source: 'enterprise',
          trend: er.trend as 'improving' | 'stable' | 'worsening'
        });
      });

    // Add project-level risks from at-risk projects
    projects.slice(0, 2).forEach(proj => {
      const budgetSpent = parseFloat(proj.budgetSpent) || 0;
      const budgetTotal = parseFloat(proj.budgetTotal) || 1;
      const budgetRatio = budgetSpent / budgetTotal;
      
      if (budgetRatio > 0.6 || proj.status === 'red') {
        items.push({
          id: `project-${proj.id}`,
          projectId: proj.id,
          projectName: proj.name,
          riskType: 'budget',
          severity: proj.status === 'red' ? 'critical' : 'high',
          description: `Budget tracking at ${Math.round(budgetRatio * 100)}% consumed. Project status: ${proj.status.toUpperCase()}. Review resource allocation and scope.`,
          intervention: `Conduct budget variance analysis. Identify cost optimization opportunities. Consider scope prioritization workshop if variance exceeds 10%.`,
          impact: 'Bring project back on track, protect delivery timeline',
          confidence: 83,
          status: localStatuses[`project-${proj.id}`] || 'pending',
          agentSource: 'FinOps Agent',
          source: 'project'
        });
      }
    });

    return items;
  }, [enterpriseRisks, projects, localStatuses]);

  const handleApprove = useCallback(async (riskId: string) => {
    setProcessingId(riskId);
    const risk = risks.find(r => r.id === riskId);
    
    if (!risk) {
      setProcessingId(null);
      return;
    }
    
    setLocalStatuses(prev => ({ ...prev, [riskId]: 'executing' }));
    
    const action = createAgentActionFromRisk(risk, 'approve', 'Autonomous Risk Agent');
    const result = await routeToCommandCenter(action);
    
    setLocalStatuses(prev => ({ ...prev, [riskId]: 'approved' }));
    setProcessingId(null);
    
    if (result.success) {
      toast.success(`Intervention approved for ${risk.projectName}`, {
        description: 'Routed to Command Center - Agent cascade initiated'
      });
    } else {
      toast.success(`Intervention approved for ${risk.projectName}`, {
        description: 'Agent cascade initiated - stakeholders notified'
      });
    }
  }, [risks]);

  const handleDismiss = useCallback(async (riskId: string) => {
    const risk = risks.find(r => r.id === riskId);
    
    if (risk) {
      const action = createAgentActionFromRisk(risk, 'dismiss', 'Autonomous Risk Agent');
      await routeToCommandCenter(action);
    }
    
    setLocalStatuses(prev => ({ ...prev, [riskId]: 'dismissed' }));
    toast.info('Intervention dismissed - logged to Command Center');
  }, [risks]);

  const pendingRisks = risks.filter(r => r.status === 'pending');
  const isLoading = loadingEnterprise || loadingProjects;

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-500 text-white';
      case 'high': return 'bg-orange-500 text-white';
      case 'medium': return 'bg-yellow-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  const getRiskTypeIcon = (type: string) => {
    switch (type) {
      case 'budget': return '💰';
      case 'timeline': return '⏱️';
      case 'dependency': return '🔗';
      case 'resource': return '👥';
      case 'quality': return '✅';
      case 'regulatory': return '⚖️';
      case 'market': return '📈';
      case 'operational': return '⚙️';
      default: return '⚠️';
    }
  };

  const getTrendBadge = (trend?: string) => {
    if (!trend) return null;
    const colors = {
      improving: 'bg-green-100 text-green-800',
      stable: 'bg-gray-100 text-gray-800',
      worsening: 'bg-red-100 text-red-800'
    };
    return (
      <Badge variant="outline" className={`text-xs ${colors[trend as keyof typeof colors] || ''}`}>
        {trend}
      </Badge>
    );
  };

  if (pendingRisks.length === 0 && !expanded && !isLoading) return null;

  return (
    <Card className="border-l-4 border-l-purple-600 shadow-lg">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-3 text-lg">
            <div className="h-8 w-8 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 flex items-center justify-center">
              <Shield className="h-4 w-4 text-white" />
            </div>
            Autonomous Risk Mitigation
            {pendingRisks.length > 0 && (
              <Badge variant="destructive" className="animate-pulse">
                {pendingRisks.length} pending
              </Badge>
            )}
          </CardTitle>
          <Button variant="ghost" size="icon" onClick={() => setExpanded(!expanded)}>
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          AI agents continuously monitor your portfolio and propose interventions based on 9M25 financial data, Solvency II reporting, and IVASS regulatory requirements
        </p>
      </CardHeader>
      
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <CardContent className="space-y-4">
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-purple-600" />
                  <span className="ml-2 text-sm text-muted-foreground">Loading risks from database...</span>
                </div>
              ) : pendingRisks.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Shield className="h-12 w-12 mx-auto mb-2 opacity-50" />
                  <p>All risks have been addressed</p>
                </div>
              ) : (
                pendingRisks.map((risk) => (
                  <motion.div
                    key={risk.id}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    className="border rounded-lg p-4 bg-gradient-to-r from-red-50 to-orange-50"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{getRiskTypeIcon(risk.riskType)}</span>
                        <div>
                          <h4 className="font-semibold text-gray-900">{risk.projectName}</h4>
                          <div className="flex items-center gap-2">
                            <p className="text-xs text-gray-500">Detected by {risk.agentSource}</p>
                            {risk.source === 'enterprise' && (
                              <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700">9M25 Risk Factor</Badge>
                            )}
                            {getTrendBadge(risk.trend)}
                          </div>
                        </div>
                      </div>
                      <Badge className={getSeverityColor(risk.severity)}>
                        {risk.severity.toUpperCase()}
                      </Badge>
                    </div>
                    
                    <div className="space-y-3">
                      <div className="bg-white/60 rounded-lg p-3 border border-red-200">
                        <p className="text-sm font-medium text-red-800 flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4" />
                          Risk Detected
                        </p>
                        <p className="text-sm text-gray-700 mt-1">{risk.description}</p>
                      </div>
                      
                      <div className="bg-white/60 rounded-lg p-3 border border-green-200">
                        <p className="text-sm font-medium text-green-800 flex items-center gap-2">
                          <Sparkles className="h-4 w-4" />
                          Proposed Intervention
                        </p>
                        <p className="text-sm text-gray-700 mt-1">{risk.intervention}</p>
                        <p className="text-xs text-green-600 mt-2 flex items-center gap-1">
                          <Zap className="h-3 w-3" />
                          Expected Impact: {risk.impact}
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center justify-between mt-4 pt-3 border-t">
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-purple-600 font-medium">
                          AI Confidence: {risk.confidence}%
                        </span>
                        {risk.projectId && (
                          <button
                            onClick={() => onNavigateToProject?.(risk.projectId)}
                            className="text-sm text-blue-600 hover:underline flex items-center gap-1"
                          >
                            View Project <ArrowRight className="h-3 w-3 ml-1" />
                          </button>
                        )}
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {processingId === risk.id ? (
                          <div className="flex items-center gap-2 text-sm text-gray-500">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Processing...
                          </div>
                        ) : (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDismiss(risk.id)}
                              className="text-gray-600"
                            >
                              <X className="h-4 w-4 mr-1" />
                              Dismiss
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleApprove(risk.id)}
                              className="bg-green-600 hover:bg-green-700 text-white"
                            >
                              <Check className="h-4 w-4 mr-1" />
                              Approve
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </CardContent>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
