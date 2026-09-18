import { getActiveCurrencySymbol } from '../lib/utils';
import { SIMULATION_DISCLOSURE } from '@shared/dataProvenance';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Clock, AlertTriangle, CheckCircle2, TrendingUp, Users, Zap, Brain, ChevronRight, Sparkles, FileText, Link2, ExternalLink, History, Database, Activity, GitBranch, Bot, ArrowRight, ArrowLeft, MessageSquare } from 'lucide-react';
import { useLocation } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { useEntityDrilldown } from '@/hooks/useAgentData';
import { AgentType } from '@/lib/dataHub';
import { AICoPilot } from './AICoPilot';
import { getActionLog, subscribeToActions, AgentAction } from '@/lib/agentActionEngine';
import { getStageLabel, type EnrichedProject } from '@/lib/projects';
import { useEnrichedProjects } from '@/hooks/useProjects';
import { usePortfolioData, type BUPortfolio, type PMOProject } from '@/hooks/usePortfolioData';
import { getDrilldownContent, type DrilldownContent } from '@/lib/drilldownRegistry';
import { formatValueWithUnit, formatRoi } from '@/lib/formatters';
import { formatRoiPercent, parseRoiPercent } from '@shared/projectRoi';
import { useCompanyConfig } from '@/lib/company-config-context';
import { useRiskData, useAIAlerts } from '@/hooks/useCompanyData';

function cs() { return getActiveCurrencySymbol(); }


export interface InsightDrilldownData {
  title: string;
  subtitle?: string;
  description: string;
  actions: Array<{ id: string; label: string; description?: string; targetEntityType?: string; targetEntityId?: string }>;
  relatedItems: Array<{ id: string; name: string; type: string; entityType: string; entityId: string; status?: string }>;
  metrics?: Array<{ label: string; value: string; trend?: 'up' | 'down' | 'stable'; color?: string }>;
  aiInsight?: string;
}

interface DrillDownDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  entityType: string;
  entityId: string;
  dataMode?: 'VRO' | 'PMO';
  onNavigate?: (entityType: string, entityId: string) => void;
  insightData?: InsightDrilldownData;
}

const agentColors: Record<AgentType, string> = {
  'integrated-management': 'bg-gradient-to-r from-teal-500 to-blue-500',
  tmo: 'bg-blue-500',
  finops: 'bg-amber-500',
  okr: 'bg-orange-500',
  governance: 'bg-red-500',
  planning: 'bg-teal-500',
  ocm: 'bg-pink-500'
};

const agentNames: Record<AgentType, string> = {
  'integrated-management': 'Integrated Management Agent',
  tmo: 'TMO Agent',
  finops: 'FinOps Agent',
  okr: 'OKR Agent',
  governance: 'Governance Agent',
  planning: 'Planning Agent',
  ocm: 'OCM Agent'
};

// Generate unique AI insights based on entity name/type
function generateEntityInsight(entityType: string, entityId: string): { aiInsight: string; summary: string } {
  const entityName = entityId.toLowerCase();
  
  // KPI-specific insights
  if (entityName.includes('estimation') || entityName.includes('accuracy')) {
    return {
      aiInsight: "Strong forecasting performance detected. VRO agent analysis shows 89% estimation accuracy, a 3% improvement from last quarter. PMO agent correlates this with better requirements clarity and sprint planning maturity. Recommend maintaining current estimation practices.",
      summary: "Estimation accuracy is on track at 89%. The VRO agent identified positive trends in forecasting precision, while PMO agent confirms improved sprint predictability. 2 projects are contributing to this improvement."
    };
  }
  
  if (entityName.includes('cost') || entityName.includes('variance') || entityName.includes('budget')) {
    return {
      aiInsight: "Budget overrun alert. FinOps agent detected 40.8% cost variance against 5% target threshold. Root cause analysis points to scope changes in Q3 and unplanned infrastructure costs. Recommend immediate cost control measures and scope freeze.",
      summary: `Cost variance is over budget at 40.8%. FinOps agent flagged this as critical. VRO agent estimates ${cs()}2.3M value at risk if not addressed. 4 projects are contributing to the overrun.`
    };
  }
  
  if (entityName.includes('dependency') || entityName.includes('health')) {
    return {
      aiInsight: "Critical dependency risk identified. PMO agent flagged 4 blocking dependencies affecting 6 downstream projects. TMO agent analysis shows 58% dependency health score, below the 85% threshold. Immediate escalation recommended to unblock critical path.",
      summary: "Dependency health is at risk at 58%. PMO agent identified integration delays as primary cause. Planning agent recommends parallel workstreams to mitigate impact. 6 projects affected."
    };
  }
  
  if (entityName.includes('status') || entityName.includes('confidence')) {
    return {
      aiInsight: "High confidence in reported project status. VRO agent cross-validated data from 3 source systems (Jira, ServiceNow, PowerBI). Status confidence at 87% indicates reliable reporting. Governance agent confirms audit trail integrity.",
      summary: "Status confidence is high at 87%. Multiple agents validated this through cross-system analysis. Data freshness is within acceptable thresholds. 12 projects contribute to this metric."
    };
  }
  
  if (entityName.includes('roi') || entityName.includes('value')) {
    return {
      aiInsight: `Portfolio value realization on track. FinOps agent calculates 9M25 Group Net Profit at ${cs()}1,086m (+10.6% YoY). Non-Motor CoR at 92.9% beating 93% target. Capital-light Life mix at 38% trending toward 45% target. Recommend accelerating telematics rollout and bancassurance expansion.`,
      summary: `Group profitability strong at ${cs()}1,086m 9M25. FinOps validates premium growth of +6.3% YoY. 8 business segments contributing to ${cs()}3.8bn cumulative profit target.`
    };
  }
  
  if (entityName.includes('risk') || entityName.includes('mitigation')) {
    return {
      aiInsight: "Insurance risk mitigation actions required. Governance agent identified critical items: DORA compliance at 62% (January deadline), Motor CoR 2.2pp above target, Nat Cat exposure concentration in key regions. Solvency II ratio at 220% provides buffer but requires monitoring.",
      summary: "Regulatory risk elevated with DORA and regulatory deadlines approaching. Governance agent tracking remediation at 62%. Reinsurance XoL renewal due in 60 days — market hardening may impact terms."
    };
  }
  
  // Default insight for other entity types
  return {
    aiInsight: `This ${entityType} has been analyzed by multiple AI agents. The VRO agent identified key value implications while the PMO agent assessed delivery impact. Confidence level is high based on cross-validation of multiple data sources.`,
    summary: `Comprehensive analysis of this ${entityType} entity shows active monitoring by 3 agents. The system has identified 4 recommended actions based on current state and historical patterns.`
  };
}

// Helper function to look up SAFe entities by ID
function lookupSAFeEntity(entityType: string, entityId: string, safeArrays: {
  features: any[]; stories: any[]; tasks: any[]; portfolioEpics: any[];
  strategicThemes: any[]; valueStreams: any[]; teams: any[]; teamMembers: any[];
}) {
  switch (entityType) {
    case 'feature':
      return safeArrays.features.find(f => f.id === entityId);
    case 'story':
      return safeArrays.stories.find(s => s.id === entityId);
    case 'task':
      return safeArrays.tasks.find(t => t.id === entityId);
    case 'epic':
      return safeArrays.portfolioEpics.find(e => e.id === entityId);
    case 'theme':
      return safeArrays.strategicThemes.find(t => t.id === entityId);
    case 'value-stream':
      return safeArrays.valueStreams.find(vs => vs.id === entityId);
    case 'team':
      return safeArrays.teams.find(t => t.id === entityId);
    case 'resource':
      return safeArrays.teamMembers.find(m => m.id === entityId);
    default:
      return null;
  }
}

// Build drill-down data for SAFe entities
function buildSAFeDrilldown(entityType: string, entityId: string, entity: any, safeArrays: {
  features: any[]; stories: any[]; tasks: any[]; portfolioEpics: any[]; teamMembers: any[];
}) {
  const baseData = {
    entityType,
    entityId,
    entityName: entity.name || entity.title || entityId,
    bu: 'Enterprise',
    relatedAgents: ['integrated-management', 'planning'] as AgentType[],
    events: [],
    actions: [],
    history: [],
  };

  switch (entityType) {
    case 'feature':
      const feature = entity as any;
      const parentEpic = safeArrays.portfolioEpics.find(e => (e.linkedFeatures || []).includes(feature.id));
      const featureStories = safeArrays.stories.filter(s => s.featureId === feature.id);
      return {
        ...baseData,
        entityName: feature.title,
        metrics: {
          'Status': feature.status,
          'Story Points': (feature.storyPoints || 0).toString(),
          'Progress': `${feature.completedPoints || 0}/${feature.storyPoints || 0} pts`,
          'Stories': featureStories.length.toString(),
          'Parent Epic': parentEpic?.name || 'None'
        },
        aiInsight: `Feature "${feature.title}" is ${feature.status}. ${featureStories.length} stories attached with ${feature.completedPoints || 0}/${feature.storyPoints || 0} story points completed.`,
        summary: feature.description || 'Feature in the SAFe portfolio.',
        relatedEntities: featureStories.map(s => ({
          type: 'Story',
          id: s.id,
          name: s.title,
          status: s.status === 'done' ? 'green' : s.status === 'in-progress' ? 'amber' : 'yellow'
        })),
        traceability: {
          sourceSystem: 'SAFe Portfolio',
          sourceId: feature.id,
          triggeredBy: 'Feature Drilldown',
          dataInputs: [{ source: 'Agile Backlog', freshness: '< 1 min' }],
          linkedProjects: parentEpic ? [{ id: parentEpic.id, name: parentEpic.name, status: parentEpic.status === 'implementing' ? 'green' : 'amber' }] : []
        }
      };

    case 'story':
      const story = entity as any;
      const storyTasks = safeArrays.tasks.filter(t => t.storyId === story.id);
      const parentFeature = safeArrays.features.find(f => f.id === story.featureId);
      return {
        ...baseData,
        entityName: story.title,
        metrics: {
          'Status': story.status,
          'Story Points': (story.storyPoints || 0).toString(),
          'Tasks': storyTasks.length.toString(),
          'Priority': story.priority,
          'Parent Feature': parentFeature?.title || 'None'
        },
        aiInsight: `Story "${story.title}" is ${story.status}. ${storyTasks.length} tasks attached.`,
        summary: story.acceptanceCriteria?.join('; ') || 'User story in the backlog.',
        relatedEntities: storyTasks.map(t => ({
          type: 'Task',
          id: t.id,
          name: t.title,
          status: t.status === 'done' ? 'green' : t.status === 'in-progress' ? 'amber' : 'yellow'
        })),
        traceability: {
          sourceSystem: 'SAFe Portfolio',
          sourceId: story.id,
          triggeredBy: 'Story Drilldown',
          dataInputs: [{ source: 'Sprint Backlog', freshness: '< 1 min' }],
          linkedProjects: parentFeature ? [{ id: parentFeature.id, name: parentFeature.title, status: 'green' }] : []
        }
      };

    case 'task':
      const task = entity as any;
      const parentStory = safeArrays.stories.find(s => s.id === task.storyId);
      const assignee = safeArrays.teamMembers.find(m => m.id === task.assigneeId);
      return {
        ...baseData,
        entityName: task.title,
        metrics: {
          'Status': task.status,
          'Estimated Hours': (task.estimatedHours || 0).toString(),
          'Actual Hours': task.actualHours?.toString() || '0',
          'Assignee': assignee?.name || 'Unassigned',
          'Parent Story': parentStory?.title || 'None'
        },
        aiInsight: `Task "${task.title}" is ${task.status}. Estimated ${task.estimatedHours || 0}h, actual ${task.actualHours || 0}h.`,
        summary: task.description || 'Development task.',
        relatedEntities: assignee ? [{
          type: 'Resource',
          id: assignee.id,
          name: assignee.name,
          status: 'green'
        }] : [],
        traceability: {
          sourceSystem: 'SAFe Portfolio',
          sourceId: task.id,
          triggeredBy: 'Task Drilldown',
          dataInputs: [{ source: 'Task Board', freshness: '< 1 min' }],
          linkedProjects: parentStory ? [{ id: parentStory.id, name: parentStory.title, status: 'green' }] : []
        }
      };

    case 'agent':
      return {
        ...baseData,
        entityName: agentNames[entityId as AgentType] || entityId,
        metrics: {
          'Status': 'Active',
          'Source': 'Agent Engine'
        },
        aiInsight: `${agentNames[entityId as AgentType] || entityId} is actively monitoring portfolio health and generating insights. Live activity counts are available on the Agent Command Center.`,
        summary: `AI agent responsible for autonomous monitoring and recommendations.`,
        relatedEntities: [],
        traceability: {
          sourceSystem: 'Agent Engine',
          sourceId: entityId,
          triggeredBy: 'Agent Drilldown',
          dataInputs: [{ source: 'Agent Command Center · /api/agent-activity', freshness: 'live' }],
          linkedProjects: []
        }
      };

    default:
      return {
        ...baseData,
        metrics: { 'Type': entityType, 'ID': entityId },
        aiInsight: `Entity ${entityId} is being monitored.`,
        summary: `SAFe entity of type ${entityType}.`,
        relatedEntities: [],
        traceability: {
          sourceSystem: 'SAFe Portfolio',
          sourceId: entityId,
          triggeredBy: 'Entity Drilldown',
          dataInputs: [],
          linkedProjects: []
        }
      };
  }
}

// Registry-based content renderer for action playbooks, metric dossiers, etc.
interface RegistryContentProps {
  content: DrilldownContent;
  onNavigate?: (entityType: string, entityId: string) => void;
}

function RegistryContentRenderer({ content, onNavigate }: RegistryContentProps) {
  const [, navigate] = useLocation();
  
  const handleActionClick = (action: { targetEntityType?: string; targetEntityId?: string; type: string }) => {
    if (onNavigate && action.targetEntityType && action.targetEntityId) {
      onNavigate(action.targetEntityType, action.targetEntityId);
    }
  };

  const handleRelatedItemClick = (item: { entityType: string; entityId: string; name: string; status?: string }) => {
    const placeholderIds = ['at-risk', 'blocking', 'risk-owners', 'all', 'recent', 'anomalies', 'data-quality', 'integrations'];
    
    if (placeholderIds.includes(item.entityId)) {
      if (item.entityType === 'project') {
        navigate('/');
      }
      return;
    }
    
    if (onNavigate) {
      onNavigate(item.entityType, item.entityId);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header with AI insight */}
      <Card className="border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Sparkles size={16} className="text-teal-600" />
            {content.title}
          </CardTitle>
          {content.subtitle && (
            <p className="text-xs text-teal-700">{content.subtitle}</p>
          )}
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-700">{content.description}</p>
          {content.aiInsight && (
            <div className="mt-3 p-3 bg-white/80 rounded-lg border border-teal-100">
              <div className="flex items-start gap-2">
                <Brain size={14} className="text-teal-600 mt-0.5 shrink-0" />
                <p className="text-xs text-gray-600">{content.aiInsight}</p>
              </div>
              {content.agentSource && (
                <Badge className="mt-2 bg-teal-500 text-white text-xs">
                  {agentNames[content.agentSource] || content.agentSource}
                </Badge>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Metrics Grid */}
      {content.metrics && content.metrics.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp size={16} className="text-blue-500" />
              Key Metrics
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2">
              {content.metrics.map((metric, idx) => (
                <div key={idx} className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-xs text-gray-500">{metric.label}</p>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold" style={{ color: metric.color === 'teal' ? '#0d9488' : metric.color === 'blue' ? '#3b82f6' : undefined }}>
                      {metric.value}
                    </p>
                    {metric.trend && (
                      <span className={`text-xs ${metric.trend === 'up' ? 'text-green-600' : metric.trend === 'down' ? 'text-red-600' : 'text-gray-400'}`}>
                        {metric.trend === 'up' ? '↑' : metric.trend === 'down' ? '↓' : '→'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      {content.actions && content.actions.length > 0 && (
        <Card className="border-amber-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Zap size={16} className="text-amber-500" />
              Available Actions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {content.actions.map((action) => (
                <div
                  key={action.id}
                  className="flex items-center justify-between p-3 bg-amber-50 rounded-lg hover:bg-amber-100 cursor-pointer transition-colors"
                  onClick={() => handleActionClick(action)}
                  data-testid={`registry-action-${action.id}`}
                >
                  <div>
                    <p className="font-medium text-sm">{action.label}</p>
                    {action.description && (
                      <p className="text-xs text-gray-500">{action.description}</p>
                    )}
                  </div>
                  <ChevronRight size={16} className="text-amber-400" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Related Items */}
      {content.relatedItems && content.relatedItems.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <GitBranch size={16} className="text-indigo-500" />
              Related Items ({content.relatedItems.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {content.relatedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 cursor-pointer transition-colors"
                  onClick={() => handleRelatedItemClick(item)}
                  data-testid={`registry-related-${item.id}`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${
                      item.status === 'green' || item.status === 'on-track' ? 'bg-green-500' :
                      item.status === 'amber' || item.status === 'at-risk' ? 'bg-amber-500' :
                      item.status === 'red' || item.status === 'critical' ? 'bg-red-500' :
                      'bg-blue-500'
                    }`} />
                    <div>
                      <p className="font-medium text-sm">{item.name}</p>
                      <p className="text-xs text-gray-500">{item.type}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.status && (
                      <Badge variant="outline" className="text-xs">
                        {item.status}
                      </Badge>
                    )}
                    <ChevronRight size={16} className="text-indigo-400" />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Navigation breadcrumb for deeper levels */}
      {content.level > 1 && content.parentEntity && (
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2"
            onClick={() => onNavigate?.(content.parentEntity!.entityType, content.parentEntity!.entityId)}
          >
            ← Back to {content.parentEntity.entityType}
          </Button>
        </div>
      )}
    </div>
  );
}

export function DrillDownDrawer({ isOpen, onClose, entityType: propEntityType, entityId: propEntityId, dataMode = 'VRO', onNavigate, insightData: propInsightData }: DrillDownDrawerProps) {
  const [, setLocation] = useLocation();
  const { data: enrichedProjects = [] } = useEnrichedProjects();
  const { data: portfolioHookData } = usePortfolioData();
  const buPortfolios = portfolioHookData?.buPortfolios ?? [];
  const strategicThemes = portfolioHookData?.safeEntities?.strategicThemes ?? [];
  const valueStreams = portfolioHookData?.safeEntities?.valueStreams ?? [];
  const portfolioEpics = portfolioHookData?.safeEntities?.epics ?? [];
  const features = portfolioHookData?.safeEntities?.features ?? [];
  const stories = portfolioHookData?.safeEntities?.stories ?? [];
  const tasks = portfolioHookData?.safeEntities?.tasks ?? [];
  const teams = portfolioHookData?.safeEntities?.teams ?? [];
  const teamMembers: any[] = [];
  const safeArrays = { features, stories, tasks, portfolioEpics, strategicThemes, valueStreams, teams, teamMembers };
  const [activeTab, setActiveTab] = useState('overview');
  const [agentActivities, setAgentActivities] = useState<AgentAction[]>([]);
  const [relatedInterventionId, setRelatedInterventionId] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<Array<{ type: string; id: string; insightData?: InsightDrilldownData }>>([]);
  const [internalEntityType, setInternalEntityType] = useState(propEntityType);
  const [internalEntityId, setInternalEntityId] = useState(propEntityId);
  const [internalInsightData, setInternalInsightData] = useState(propInsightData);

  useEffect(() => {
    setInternalEntityType(propEntityType);
    setInternalEntityId(propEntityId);
    setInternalInsightData(propInsightData);
    setNavHistory([]);
  }, [propEntityType, propEntityId, propInsightData]);

  const handleInternalNavigate = (type: string, id: string) => {
    setNavHistory(prev => [...prev, { type: internalEntityType, id: internalEntityId, insightData: internalInsightData }]);
    setInternalEntityType(type);
    setInternalEntityId(id);
    setInternalInsightData(undefined);
    setActiveTab('overview');
  };

  const handleBack = () => {
    const prev = navHistory[navHistory.length - 1];
    if (prev) {
      setNavHistory(h => h.slice(0, -1));
      setInternalEntityType(prev.type);
      setInternalEntityId(prev.id);
      setInternalInsightData(prev.insightData);
      setActiveTab('overview');
    }
  };

  const handleClose = () => {
    setNavHistory([]);
    onClose();
  };
  
  const entityType = internalEntityType;
  const entityId = internalEntityId;
  const insightData = internalInsightData;

  // Fetch interventions to find one related to this entity for deep-linking
  useEffect(() => {
    if (!isOpen || !internalEntityId) return;
    
    const fetchRelatedIntervention = async () => {
      try {
        const response = await fetch('/api/interventions');
        if (response.ok) {
          const interventions = await response.json();
          const entityLower = internalEntityId.toLowerCase();
          
          // Find an intervention related to this entity with broad matching
          const match = interventions.find((i: any) => {
            // Match by project ID
            if (i.projectId === internalEntityId) return true;
            // Match by project name
            if (i.projectName?.toLowerCase().includes(entityLower)) return true;
            if (entityLower.includes(i.projectName?.toLowerCase() || '')) return true;
            // Match by description
            if (i.description?.toLowerCase().includes(entityLower)) return true;
            // Match by agent ID or name containing entity
            if (i.agentId?.toLowerCase().includes(entityLower)) return true;
            return false;
          });
          
          if (match) {
            setRelatedInterventionId(match.id);
          } else {
            // Fallback: use the most recent pending intervention for visibility
            const pending = interventions.find((i: any) => i.status === 'pending');
            setRelatedInterventionId(pending?.id || null);
          }
        }
      } catch (e) {
        setRelatedInterventionId(null);
      }
    };
    fetchRelatedIntervention();
  }, [isOpen, internalEntityId]);
  
  // Fetch and subscribe to agent activities for the History tab
  useEffect(() => {
    setAgentActivities(getActionLog().slice(0, 20));
    
    const unsubscribe = subscribeToActions((action) => {
      setAgentActivities(prev => [action, ...prev].slice(0, 20));
    });
    
    return () => unsubscribe();
  }, [internalEntityId]);
  
  // Only call hook with valid entity type and id to prevent null returns
  const drilldownData = useEntityDrilldown(
    entityType || 'project', 
    entityId || ''
  );
  
  // Look up enriched project data by ID or exact name match only (no fuzzy matching)
  const enrichedProject: EnrichedProject | undefined = 
    entityType === 'project' 
      ? enrichedProjects.find(p => 
          p.id === entityId ||
          p.name.toLowerCase() === entityId.toLowerCase()
        )
      : undefined;
  
  // Look up portfolio data for Group Function entities
  const portfolioData: BUPortfolio | undefined = 
    entityType === 'portfolio'
      ? buPortfolios.find(p => p.id === entityId || p.name.toLowerCase() === entityId.toLowerCase())
      : undefined;
  
  const { isDefault } = useCompanyConfig();

  // Look up SAFe entities for other entity types
  const safeEntity = lookupSAFeEntity(entityType, entityId, safeArrays);
  const safeDrilldown = safeEntity ? buildSAFeDrilldown(entityType, entityId, safeEntity, safeArrays) : null;

  // Look up registry content for actions, metrics, teams, agents, dependencies
  // Registry includes a universal fallback so this works for ALL clients (default and white-label)
  const staticRegistryContent = getDrilldownContent(entityType, entityId);

  // Build registry content from insightData if provided (AI Executive Insights drill-downs)
  const insightRegistryContent: DrilldownContent | null = insightData ? {
    title: insightData.title,
    subtitle: insightData.subtitle || 'AI Executive Intelligence',
    description: insightData.description,
    level: 2,
    entityType,
    entityId,
    metrics: insightData.metrics,
    actions: insightData.actions.map(a => ({
      id: a.id,
      label: a.label,
      type: 'navigate' as const,
      description: a.description,
      targetEntityType: a.targetEntityType,
      targetEntityId: a.targetEntityId,
    })),
    relatedItems: insightData.relatedItems,
    aiInsight: insightData.aiInsight,
    agentSource: 'integrated-management' as AgentType,
    isFullDossier: true,
  } : null;

  const registryContent = insightRegistryContent || staticRegistryContent;

  // Don't render if drawer is not open or entity is not selected
  if (!isOpen || !entityType || !entityId) return null;
  
  const hasHistory = navHistory.length > 0;
  
  // Determine if we should use registry-based rendering
  // Only use registry renderer for full dossiers (action playbooks, metrics, teams, etc.)
  // SAFe entities, projects, portfolios, and configured metrics use legacy renderer for richer detailed views
  const useRegistryRenderer = registryContent?.isFullDossier === true && 
    entityType !== 'project' && entityType !== 'portfolio' && entityType !== 'metric';
  
  // Create a fallback for project types using enriched project data
  const projectDrilldown = enrichedProject ? {
    entityType: 'project' as const,
    entityId: enrichedProject.id,
    entityName: enrichedProject.name,
    bu: enrichedProject.bu,
    relatedAgents: ['integrated-management' as AgentType, 'finops' as AgentType],
    events: [],
    metrics: {
      'Expected ROI': enrichedProject.expectedROI,
      'Priority': enrichedProject.priority.charAt(0).toUpperCase() + enrichedProject.priority.slice(1),
      'Status': enrichedProject.status === 'green' ? 'On Track' : enrichedProject.status === 'amber' ? 'At Risk' : 'Critical',
      'Stage': getStageLabel(enrichedProject.safeStage),
      'Budget': `${formatValueWithUnit(enrichedProject.budget.spent, enrichedProject.budget.unit)} / ${formatValueWithUnit(enrichedProject.budget.total, enrichedProject.budget.unit)}`,
      'Timeline': `${enrichedProject.timeline.elapsed}/${enrichedProject.timeline.total} ${enrichedProject.timeline.unit}`,
      'Deliverables': `${enrichedProject.deliverables.completed}/${enrichedProject.deliverables.total}`,
      'Velocity': enrichedProject.safe.velocity.toString(),
      'Predictability': `${enrichedProject.safe.predictability}%`
    },
    actions: enrichedProject.proactiveActions.map(a => ({
      id: a.id,
      label: a.action,
      type: a.type
    })),
    history: enrichedProject.aiSignals.map((s, i) => ({
      timestamp: new Date(Date.now() - i * 60000),
      action: s.message,
      agent: 'integrated-management' as AgentType
    })),
    aiInsight: enrichedProject.aiRecommendation,
    summary: enrichedProject.description,
    relatedEntities: enrichedProject.dependencies.map(d => ({
      type: d.type === 'blocks' ? 'Blocks' : d.type === 'blocked-by' ? 'Blocked By' : 'Related',
      id: d.projectId,
      name: d.projectName,
      status: d.health,
      description: d.description,
      impactIfDelayed: d.impactIfDelayed
    })),
    traceability: {
      sourceSystem: 'Enterprise PMO',
      sourceId: enrichedProject.id,
      triggeredBy: 'Project Dashboard',
      dataInputs: [
        { source: 'SAFe Metrics', freshness: '< 1 min' },
        { source: 'Budget Tracking', freshness: 'Daily' },
        { source: 'AI Analysis', freshness: '< 5 min' }
      ],
      linkedProjects: enrichedProject.dependencies.map(d => ({
        id: d.projectId,
        name: d.projectName,
        status: d.health
      }))
    }
  } : null;

  // Create specialized drilldown for metric entities
  const metricConfigs: Record<string, {
    label: string;
    category: 'VRO' | 'PMO';
    metrics: Record<string, string>;
    projectBreakdown: { name: string; value: string; budget: string; id?: string }[];
    insight: string;
    summary: string;
    pendingAlerts?: { id: string; title: string; severity: string; description: string; dueDate: string; actionLabel: string; agent: string }[];
  }> = {
    'current-roi': {
      label: 'Current ROI',
      category: 'VRO',
      metrics: {
        'Current Value': '64%',
        'Target': '85%',
        'Baseline (2024)': '0%',
        'Gap to Target': '-21%',
        'Variance': '+64% vs baseline',
        'Last Updated': new Date().toLocaleTimeString()
      },
      projectBreakdown: [
        { name: 'Digital Claims Intake', value: `+${cs()}8.2M`, budget: `${cs()}12.4M` },
        { name: 'Claims Automation', value: `+${cs()}5.7M`, budget: `${cs()}7.2M` },
        { name: 'Customer Portal', value: `+${cs()}4.1M`, budget: `${cs()}6.8M` }
      ],
      insight: `ROI is trending positive at 64% against an 85% target. VRO agent analysis shows 3 initiatives exceeding expectations, with Claims Automation delivering the highest marginal return. FinOps agent recommends reallocating ${cs()}2.1M from underperforming initiatives to accelerate top performers.`,
      summary: 'Portfolio ROI performance is on track. The VRO agent identified strong value realization from digital transformation initiatives, while FinOps validates cost efficiency improvements across 8 projects.'
    },
    'net-present-value': {
      label: 'Net Present Value',
      category: 'VRO',
      metrics: {
        'Current NPV': `${cs()}36.25M`,
        'Target (5-year)': `${cs()}50M`,
        'Discount Rate': '8.5%',
        'Confidence Level': '73%',
        'Variance': `+${cs()}36.25M`,
        'Projection Period': '5 years'
      },
      projectBreakdown: [
        { name: 'Longevity Model Upgrade', value: `+${cs()}12.4M`, budget: `${cs()}8.2M` },
        { name: 'Digital Workplace', value: `+${cs()}9.8M`, budget: `${cs()}5.1M` },
        { name: 'API Gateway', value: `+${cs()}7.2M`, budget: `${cs()}3.9M` }
      ],
      insight: `NPV projection shows strong positive trajectory at ${cs()}36.25M. VRO agent forecasts reaching ${cs()}50M target within 18 months if current velocity is maintained. Risk-adjusted scenarios show 85% probability of achieving target.`,
      summary: 'Net Present Value analysis indicates healthy portfolio value creation. FinOps agent confirms discount rate assumptions are conservative, suggesting actual returns may exceed projections.'
    },
    'timeline-progress': {
      label: 'Timeline Progress',
      category: 'VRO',
      metrics: {
        'Current Phase': 'Phase 2 of 4',
        'Progress': '69%',
        'Days Elapsed': '487 days',
        'Days Remaining': '243 days',
        'Variance': '-6% behind schedule',
        'Confidence': '82%'
      },
      projectBreakdown: [
        { name: 'Foundation Phase', value: 'Complete', budget: '100%' },
        { name: 'Build Phase', value: 'In Progress', budget: '68%' },
        { name: 'Integration Phase', value: 'Pending', budget: '0%' },
        { name: 'Rollout Phase', value: 'Pending', budget: '0%' }
      ],
      insight: 'Timeline is 6% behind target due to integration delays in Q3. TMO agent recommends parallel workstreams to recover schedule. Critical path analysis shows 3 blockers that need immediate attention.',
      summary: 'Phase 2 is 68% complete with key deliverables on track. Planning agent has identified opportunities to compress Phase 3 timeline through resource optimization.'
    },
    'budget-utilization': {
      label: 'Budget Utilization',
      category: 'VRO',
      metrics: {
        'Total Utilized': `${cs()}41.2M`,
        'Total Budget': `${cs()}43.8M`,
        'Utilization Rate': '94%',
        'Baseline (2024)': `${cs()}0`,
        'Target (2026)': `${cs()}41.2M`,
        'Remaining': `${cs()}2.6M`,
        'Variance': '+6% efficiency gain'
      },
      projectBreakdown: [
        { name: 'Claims', value: `${cs()}12.2M`, budget: `${cs()}14.2M` },
        { name: 'Digital', value: `${cs()}9.8M`, budget: `${cs()}10.5M` },
        { name: 'Infrastructure', value: `${cs()}8.4M`, budget: `${cs()}8.9M` },
        { name: 'Analytics', value: `${cs()}5.2M`, budget: `${cs()}5.6M` },
        { name: 'Other', value: `${cs()}5.6M`, budget: `${cs()}4.6M` }
      ],
      insight: `Budget utilization is healthy at 94% with ${cs()}2.6M remaining. FinOps agent detected 6% efficiency gains through vendor consolidation. Recommend reallocating ${cs()}1.2M surplus to high-priority initiatives in Q4.`,
      summary: 'Budget tracking shows strong fiscal discipline. FinOps agent confirms no overruns, with cost savings identified in infrastructure and licensing categories.'
    },
    'cycle-time': {
      label: 'Cycle Time',
      category: 'PMO',
      metrics: {
        'Current': '19 days',
        'Target': '10 days',
        'Baseline (2024)': '35 days',
        'Improvement': '46% reduction',
        'Gap to Target': '+9 days',
        'Trend': 'Improving'
      },
      projectBreakdown: [
        { name: 'Feature Development', value: '8.2 days', budget: '43%' },
        { name: 'Testing & QA', value: '4.8 days', budget: '25%' },
        { name: 'Code Review', value: '3.1 days', budget: '16%' },
        { name: 'Deployment', value: '2.9 days', budget: '15%' }
      ],
      insight: 'Cycle time has improved 46% from baseline but remains 9 days above target. TMO agent analysis shows testing bottleneck as primary cause. Recommend implementing parallel testing and automated regression suites.',
      summary: 'Cycle time trending positive with consistent week-over-week improvement. PMO agent forecasts reaching 15-day target by Q2 with current velocity.'
    },
    'flow-efficiency': {
      label: 'Flow Efficiency',
      category: 'PMO',
      metrics: {
        'Current': '69%',
        'Target': '50%',
        'Baseline (2024)': '45%',
        'Improvement': '+24%',
        'Active Time Ratio': '69:31',
        'Wait Time': '31%'
      },
      projectBreakdown: [
        { name: 'Development', value: '78%', budget: 'High' },
        { name: 'Testing', value: '62%', budget: 'Medium' },
        { name: 'Review', value: '54%', budget: 'Medium' },
        { name: 'Deployment', value: '82%', budget: 'High' }
      ],
      insight: 'Flow efficiency exceeds target at 69%, up from 45% baseline. Wait time reduced through improved handoff processes. TMO agent recommends maintaining current practices and focusing on testing phase optimization.',
      summary: 'Excellent flow efficiency performance. Lean/Agile metrics show reduced waste and improved value stream flow across all delivery teams.'
    },
    'throughput': {
      label: 'Throughput',
      category: 'PMO',
      metrics: {
        'Current': '11 items/week',
        'Target': '25 items/week',
        'Baseline (2024)': '8 items/week',
        'Improvement': '+38%',
        'Gap to Target': '-14 items',
        'Trend': 'Stable'
      },
      projectBreakdown: [
        { name: 'Features', value: '4 items', budget: '36%' },
        { name: 'Bug Fixes', value: '3 items', budget: '27%' },
        { name: 'Tech Debt', value: '2 items', budget: '18%' },
        { name: 'Enhancements', value: '2 items', budget: '18%' }
      ],
      insight: 'Throughput at 11 items/week shows 38% improvement from baseline. Gap to 25-item target requires capacity increase or scope reduction. TMO agent recommends team scaling and automation investments.',
      summary: 'Sprint analytics show consistent delivery with room for improvement. Planning agent identifies WIP limits as key lever for throughput gains.'
    },
    'wip-items': {
      label: 'WIP Items',
      category: 'PMO',
      metrics: {
        'Current WIP': '9 items',
        'WIP Limit': '12 items',
        'Utilization': '75%',
        'Available Slots': '3',
        'Baseline': '12 items',
        'Target': '8 items'
      },
      projectBreakdown: [
        { name: 'In Development', value: '4 items', budget: '44%' },
        { name: 'In Review', value: '2 items', budget: '22%' },
        { name: 'In Testing', value: '2 items', budget: '22%' },
        { name: 'Ready for Deploy', value: '1 item', budget: '11%' }
      ],
      insight: 'WIP is within healthy limits at 9/12 items. Kanban board shows balanced distribution across stages. TMO agent recommends maintaining current WIP limits to optimize flow.',
      summary: 'Work-in-progress management is effective. 3 slots available for new work intake without impacting flow efficiency.'
    },
    'vro-metric-001': {
      label: 'Strategic ROI',
      category: 'VRO',
      metrics: {
        'Current Value': '84%',
        'Target': '85%',
        'Baseline (2024)': '0%',
        'Gap to Target': '-1%',
        'Variance': '+84% vs baseline',
        'Last Updated': new Date().toLocaleTimeString()
      },
      projectBreakdown: [
        { name: 'Claims Digital Transformation', value: `+${cs()}12.4M`, budget: `${cs()}18.2M` },
        { name: 'Customer Experience Platform', value: `+${cs()}8.7M`, budget: `${cs()}12.1M` },
        { name: 'Operational Excellence', value: `+${cs()}5.2M`, budget: `${cs()}7.8M` }
      ],
      insight: 'Strategic ROI is near target at 84%. VRO agent analysis shows digital transformation initiatives are driving the majority of returns. FinOps recommends continued investment in Claims and CX portfolios.',
      summary: 'Portfolio ROI performance is strong. The VRO agent identified 12 initiatives exceeding expectations with Claims Automation delivering the highest marginal return.'
    },
    'vro-metric-002': {
      label: 'Delivery Predictability',
      category: 'VRO',
      metrics: {
        'Current Value': '80%',
        'Target': '90%',
        'Baseline (2024)': '65%',
        'Gap to Target': '-10%',
        'Improvement': '+15% vs baseline',
        'Confidence': '89%'
      },
      projectBreakdown: [
        { name: 'Green Projects', value: '80%', budget: '65% of portfolio' },
        { name: 'Amber Projects', value: '72%', budget: '25% of portfolio' },
        { name: 'Red Projects', value: '58%', budget: '10% of portfolio' }
      ],
      insight: 'Delivery predictability at 80% shows 15% improvement from baseline. SAFe PI planning adoption has improved sprint commitment accuracy. TMO recommends focus on reducing scope volatility in amber projects.',
      summary: 'Predictability metrics trending positive with consistent quarter-over-quarter gains. Planning agent identifies capacity planning as key lever for improvement.'
    },
    'vro-metric-003': {
      label: 'OKR Achievement',
      category: 'VRO',
      metrics: {
        'Current Value': '88%',
        'Target': '80%',
        'Baseline (2024)': '60%',
        'Variance': '+28% vs baseline',
        'Objectives On Track': '3/4',
        'Key Results Met': '9/12'
      },
      projectBreakdown: [
        { name: 'Strategic Objective 1', value: '92%', budget: 'Critical' },
        { name: 'Strategic Objective 2', value: '87%', budget: 'High' },
        { name: 'Strategic Objective 3', value: '85%', budget: 'High' },
        { name: 'Strategic Objective 4', value: '78%', budget: 'Medium' }
      ],
      insight: 'OKR Achievement exceeds target at 88%. 3 of 4 strategic objectives are on track. OKR agent recommends focus on Objective 4 which is slightly behind target.',
      summary: 'Strong OKR performance with 9 of 12 Key Results at or above target. Cross-functional alignment has improved significantly.'
    },
    'vro-metric-004': {
      label: 'Delivery Success Rate',
      category: 'VRO',
      metrics: {
        'Current Value': '61%',
        'Target': '85%',
        'Baseline (2024)': '45%',
        'Gap to Target': '-24%',
        'Improvement': '+16% vs baseline',
        'Projects On Track': '14/23'
      },
      projectBreakdown: [
        { name: 'On Track (Green)', value: '14 projects', budget: '61%' },
        { name: 'At Risk (Amber)', value: '6 projects', budget: '26%' },
        { name: 'Critical (Red)', value: '3 projects', budget: '13%' }
      ],
      insight: 'Delivery success rate at 61% is improving but below target. 3 critical projects need immediate attention. TMO agent recommends focused intervention on red status initiatives.',
      summary: 'Project delivery showing improvement with 14 of 23 projects on track. Amber projects present recovery opportunities.'
    },
    'vro-metric-005': {
      label: 'Portfolio Velocity',
      category: 'VRO',
      metrics: {
        'Current Value': '53 pts',
        'Target': '55 pts',
        'Baseline (2024)': '42 pts',
        'Gap to Target': '-2 pts',
        'Improvement': '+11 pts vs baseline',
        'Sprint Commitment': '96%'
      },
      projectBreakdown: [
        { name: 'Enterprise Technology', value: '62 pts', budget: 'High' },
        { name: 'Motor Insurance', value: '51 pts', budget: 'Medium' },
        { name: 'Corporate', value: '48 pts', budget: 'Medium' },
        { name: 'Non-Motor Insurance', value: '45 pts', budget: 'Medium' }
      ],
      insight: 'Portfolio velocity at 53 points is near target. Group Technology leads with highest velocity. Planning agent recommends cross-team knowledge sharing to improve velocity across business units.',
      summary: 'Velocity trending positive with 26% improvement from baseline. Sprint commitment at 96% indicates healthy capacity planning.'
    },
    'governance-decisions': {
      label: 'Decisions Complete',
      category: 'VRO',
      metrics: {
        'Completed': '3/4',
        'Pending Review': '1',
        'Avg Decision Time': '2.3 days',
        'On-Time Rate': '87%'
      },
      projectBreakdown: [
        { name: 'Regulatory Solvency II Attestation', value: 'Complete', budget: 'On schedule' },
        { name: 'DDL 1182 Nat Cat Product Filing', value: 'Complete', budget: '1 day ahead' },
        { name: 'DORA ICT Risk Framework Review', value: 'Complete', budget: 'On schedule' },
        { name: 'IDD Distribution Compliance Audit', value: 'In Review', budget: 'Due in 4 days' }
      ],
      pendingAlerts: [],
      insight: '3 of 4 governance decisions completed this cycle. IDD Distribution Compliance Audit is currently in review and expected to complete within SLA.',
      summary: 'Governance queue performing well with 87% on-time completion rate. One regulatory decision pending final review.'
    },
    'governance-pending': {
      label: 'Pending Actions',
      category: 'PMO',
      metrics: {
        'Pending Items': '4',
        'High Priority': '1',
        'Medium Priority': '2',
        'Low Priority': '1',
        'Oldest Item': '5 days'
      },
      projectBreakdown: [
        { name: 'Environmental Compliance Audit', value: 'High', budget: 'Due: 4 days' },
        { name: 'Q1 Rate Case Filing Review', value: 'Medium', budget: 'Due: 8 days' },
        { name: 'Regulatory Attestation', value: 'Medium', budget: 'Due: 12 days' },
        { name: 'Board ESG Report Approval', value: 'Low', budget: 'Due: 20 days' }
      ],
      pendingAlerts: [
        { id: 'pending-1', title: 'Environmental Compliance Audit', severity: 'critical', description: 'Regulatory submission deadline approaching', dueDate: '4 days', actionLabel: 'Start Audit', agent: 'Governance Agent' },
        { id: 'pending-2', title: 'Q1 Regulatory Filing Review', severity: 'warning', description: 'Regulatory regulatory filing documentation', dueDate: '8 days', actionLabel: 'Begin Review', agent: 'Governance Agent' },
        { id: 'pending-3', title: 'Regulatory Attestation', severity: 'warning', description: 'Annual cybersecurity compliance attestation', dueDate: '12 days', actionLabel: 'Schedule', agent: 'TMO Agent' },
        { id: 'pending-4', title: 'Board ESG Report Approval', severity: 'info', description: 'Q4 sustainability metrics for board', dueDate: '20 days', actionLabel: 'Prepare Report', agent: 'Integrated Management Agent' }
      ],
      insight: 'Environmental Compliance Audit requires immediate attention - currently 1 day from due date. Regulatory Attestation on track but needs scheduling.',
      summary: '4 governance actions pending. Governance Agent recommends prioritizing Environmental Compliance Audit to maintain SLA compliance.'
    },
    'governance-compliance': {
      label: 'Compliance Score',
      category: 'VRO',
      metrics: {
        'Current Score': '93%',
        'Target': '95%',
        'Regulatory Compliance': '98%',
        'Solvency II': '91%',
        'Regulatory Cybersecurity': '94%',
        'ANIA Standards': '89%'
      },
      projectBreakdown: [
        { name: 'Regulatory Regulatory Compliance', value: '98%', budget: 'Excellent' },
        { name: 'Regulatory Cybersecurity', value: '94%', budget: 'On Track' },
        { name: 'Solvency II Risk Reporting', value: '91%', budget: 'Needs Attention' },
        { name: 'ANIA Standards Compliance', value: '89%', budget: 'Under Review' }
      ],
      pendingAlerts: [
        { id: 'comp-1', title: 'Solvency II Reporting Gap', severity: 'warning', description: 'Risk reporting 4% below target', dueDate: 'Ongoing', actionLabel: 'View Gap Analysis', agent: 'Governance Agent' },
        { id: 'comp-2', title: 'ANIA Standards Review', severity: 'info', description: 'Standards filing under regulatory review', dueDate: 'Q2 2026', actionLabel: 'Track Status', agent: 'Risk Agent' }
      ],
      insight: 'Overall compliance at 93% with Regulatory leading at 98%. Solvency II and ANIA areas need focus to reach 95% target.',
      summary: 'Strong regulatory compliance posture. Governance Agent monitoring 4 active regulatory areas with automated tracking.'
    },
    'governance-high-risks': {
      label: 'High Risks',
      category: 'PMO',
      metrics: {
        'High Risks': '4',
        'Critical': '1',
        'Severe': '3',
        'Under Mitigation': '3',
        'New This Week': '1'
      },
      projectBreakdown: [
        { name: 'Catastrophe Event Exposure', value: 'Critical', budget: `${cs()}1.2B potential impact` },
        { name: 'Digital Transformation Delays', value: 'Severe', budget: '3 projects affected' },
        { name: 'Regulatory Audit Finding', value: 'Severe', budget: 'Remediation in progress' },
        { name: 'Supply Chain Constraints', value: 'Severe', budget: 'Vendor delays' }
      ],
      pendingAlerts: [
        { id: 'risk-1', title: 'Catastrophe Event Exposure', severity: 'critical', description: 'Risk mitigation 85% complete - accelerate remaining 15%', dueDate: 'June 1', actionLabel: 'View Mitigation Plan', agent: 'Risk Agent' },
        { id: 'risk-2', title: 'Digital Transformation Delays', severity: 'warning', description: '3 projects delayed due to vendor issues', dueDate: 'Ongoing', actionLabel: 'Review Timeline', agent: 'TMO Agent' },
        { id: 'risk-3', title: 'Regulatory Audit Finding', severity: 'warning', description: 'Data access control remediation needed', dueDate: '30 days', actionLabel: 'Assign Resources', agent: 'Governance Agent' },
        { id: 'risk-4', title: 'Supply Chain Constraints', severity: 'warning', description: 'Platform delivery delays from suppliers', dueDate: 'Q2 2026', actionLabel: 'Contact Vendors', agent: 'Planning Agent' }
      ],
      insight: `Catastrophe Event Exposure is the highest risk with potential ${cs()}1.2B impact. Risk mitigation program 85% complete. 3 risks have active mitigation plans.`,
      summary: '4 high-severity risks actively monitored. Risk Agent recommends accelerating risk mitigation completion before peak season.'
    },
    'governance-cro': {
      label: 'CRO Overview',
      category: 'VRO',
      metrics: {
        'CRO': 'Giovanni Ferrara',
        'Risk Categories': '6',
        'Open Issues': '12',
        'Escalations': '2',
        'Last Review': 'Jan 15, 2026'
      },
      projectBreakdown: [
        { name: 'Underwriting Risk', value: '4 sub-risks', budget: 'Nat Cat, Motor, Health, Life' },
        { name: 'Regulatory Risk', value: '4 sub-risks', budget: 'Regulatory, Solvency II, EIOPA, DDL 1182' },
        { name: 'Market Risk', value: '4 sub-risks', budget: 'Interest rate, Sovereign spread, Equity, Real estate' },
        { name: 'Technology & Cyber Risk', value: '4 sub-risks', budget: 'DORA, AI/ML, Data privacy' }
      ],
      pendingAlerts: [
        { id: 'cro-1', title: 'Executive Escalation: Claims Reliability', severity: 'critical', description: 'Requires CRO decision by end of week', dueDate: '3 days', actionLabel: 'Review & Decide', agent: 'Risk Agent' },
        { id: 'cro-2', title: 'Executive Escalation: Vendor Contract', severity: 'warning', description: 'Platform vendor renegotiation pending', dueDate: '7 days', actionLabel: 'Schedule Meeting', agent: 'FinOps Agent' }
      ],
      insight: 'Giovanni Ferrara oversees 6 risk categories with 12 open items. 2 items escalated to executive committee this week.',
      summary: 'Enterprise risk governance under CRO oversight. Next quarterly risk review scheduled for Feb 2026.'
    },
    'planning-phase': {
      label: 'Current Phase',
      category: 'PMO',
      metrics: {
        'Current Phase': '3/6',
        'Phase Name': 'Development',
        'Days Remaining': '45',
        'Milestones Complete': '8/12',
        'Critical Path Status': 'On Track'
      },
      projectBreakdown: [
        { name: 'Phase 1: Discovery', value: 'Complete', budget: 'On schedule' },
        { name: 'Phase 2: Design', value: 'Complete', budget: '2 days ahead' },
        { name: 'Phase 3: Development', value: 'In Progress', budget: '45 days remaining' },
        { name: 'Phase 4: Testing', value: 'Upcoming', budget: 'Starts Q2' }
      ],
      pendingAlerts: [
        { id: 'plan-1', title: 'Resource Constraint: Senior Developers', severity: 'warning', description: '3 senior devs needed for Phase 4 prep', dueDate: '14 days', actionLabel: 'Request Resources', agent: 'Planning Agent' },
        { id: 'plan-2', title: 'Dependency: API Integration', severity: 'info', description: 'Waiting on external API access from vendor', dueDate: '7 days', actionLabel: 'Follow Up', agent: 'TMO Agent' }
      ],
      insight: 'Development phase on track with 45 days remaining. Resource planning needed for upcoming testing phase.',
      summary: 'Phase 3 of 6 in progress. Planning Agent monitoring critical path and resource allocation.'
    },
    'planning-progress': {
      label: 'Overall Progress',
      category: 'VRO',
      metrics: {
        'Overall Progress': '67%',
        'Value Delivered': `${cs()}42M`,
        'Remaining Work': '33%',
        'Sprint Velocity': '48 pts/sprint',
        'Projected Completion': 'Q3 2026'
      },
      projectBreakdown: [
        { name: 'Motor Insurance Projects', value: '72%', budget: 'Ahead' },
        { name: 'Non-Motor Insurance Projects', value: '65%', budget: 'On Track' },
        { name: 'Corporate Projects', value: '61%', budget: 'Slight Delay' }
      ],
      pendingAlerts: [
        { id: 'prog-1', title: 'Corporate Projects Delay', severity: 'warning', description: '3 projects showing 5% schedule variance', dueDate: 'Q2 review', actionLabel: 'Review Recovery Plan', agent: 'Planning Agent' }
      ],
      insight: 'Portfolio progress at 67% with Motor Insurance leading. Corporate projects showing slight delay requiring attention.',
      summary: `Overall program on track for Q3 2026 completion. VRO Agent validates ${cs()}42M value delivered.`
    },
    'planning-budget': {
      label: 'Budget Status',
      category: 'VRO',
      metrics: {
        'Total Budget': `${cs()}156M`,
        'YTD Spend': `${cs()}89.4M`,
        'Utilization': '57%',
        'Forecast EOY': `${cs()}148M`,
        'Variance': `-${cs()}8M under budget`
      },
      projectBreakdown: [
        { name: 'Technology Investments', value: `${cs()}52M`, budget: '55% spent' },
        { name: 'Platform Modernization', value: `${cs()}64M`, budget: '62% spent' },
        { name: 'Digital Expansion', value: `${cs()}40M`, budget: '48% spent' }
      ],
      pendingAlerts: [
        { id: 'budget-1', title: 'Underspend: Digital Expansion', severity: 'info', description: 'Vendor delays causing budget lag', dueDate: 'Q2 review', actionLabel: 'Reallocate Funds', agent: 'FinOps Agent' }
      ],
      insight: `Budget tracking ${cs()}8M under plan. Digital Expansion underspend due to vendor delays.`,
      summary: 'Financial health strong with 57% utilization. FinOps Agent recommends reallocation review.'
    },
    'planning-deadlines': {
      label: 'Deadlines On Track',
      category: 'PMO',
      metrics: {
        'On Track': '8/12',
        'At Risk': '3',
        'Missed': '1',
        'Upcoming (30 days)': '4',
        'Critical Deadlines': '2'
      },
      projectBreakdown: [
        { name: 'Regulatory Filing', value: 'On Track', budget: 'Due: 21 days' },
        { name: 'System Cutover', value: 'At Risk', budget: 'Due: 35 days' },
        { name: 'Vendor Contract', value: 'At Risk', budget: 'Due: 14 days' },
        { name: 'Board Presentation', value: 'On Track', budget: 'Due: 28 days' }
      ],
      pendingAlerts: [
        { id: 'deadline-1', title: 'System Cutover at Risk', severity: 'critical', description: 'Integration testing behind schedule', dueDate: '35 days', actionLabel: 'Escalate to TMO', agent: 'Planning Agent' },
        { id: 'deadline-2', title: 'Vendor Contract Negotiation', severity: 'warning', description: 'Terms still under review', dueDate: '14 days', actionLabel: 'Schedule Call', agent: 'FinOps Agent' },
        { id: 'deadline-3', title: 'Q1 Milestone Missed', severity: 'warning', description: 'Data migration delayed 5 days', dueDate: 'Completed late', actionLabel: 'Document Lessons', agent: 'TMO Agent' }
      ],
      insight: '3 deadlines at risk requiring immediate attention. System Cutover is the most critical.',
      summary: '8 of 12 deadlines on track. Planning Agent recommending escalation for at-risk items.'
    },
    'planning-projects': {
      label: 'Active Projects',
      category: 'PMO',
      metrics: {
        'Active Projects': '18',
        'Green Status': '12',
        'Amber Status': '4',
        'Red Status': '2',
        'Resources Allocated': '142 FTEs'
      },
      projectBreakdown: [
        { name: 'Platform Modernization', value: 'Green', budget: '12 projects' },
        { name: 'Digital Transformation', value: 'Amber', budget: '4 projects' },
        { name: 'Regulatory Compliance', value: 'Green', budget: '2 projects' }
      ],
      pendingAlerts: [
        { id: 'proj-1', title: 'Red Project: Legacy Migration', severity: 'critical', description: 'Critical blocker on data validation', dueDate: 'Immediate', actionLabel: 'View Details', agent: 'TMO Agent' },
        { id: 'proj-2', title: 'Red Project: Customer Portal', severity: 'critical', description: 'Vendor resource gap impacting timeline', dueDate: '7 days', actionLabel: 'Request Support', agent: 'Planning Agent' }
      ],
      insight: '18 active projects with 2 in red status requiring executive attention.',
      summary: 'Portfolio health at 67% green. TMO Agent tracking 2 critical projects for recovery.'
    },
    'finops-budget': {
      label: 'Total Budget',
      category: 'VRO',
      metrics: {
        'Total Budget': `${cs()}2.4B`,
        'Allocated': `${cs()}2.1B`,
        'Unallocated': `${cs()}300M`,
        'Contingency Reserve': `${cs()}180M`,
        'Capital vs OpEx': '65% / 35%'
      },
      projectBreakdown: [
        { name: 'Motor Insurance Operations', value: `${cs()}1.2B`, budget: '50% of total' },
        { name: 'Non-Motor Insurance Investments', value: `${cs()}780M`, budget: '33% of total' },
        { name: 'Corporate & Other', value: `${cs()}420M`, budget: '17% of total' }
      ],
      pendingAlerts: [
        { id: 'fin-1', title: 'Budget Reallocation Request', severity: 'warning', description: `Non-Motor requesting ${cs()}45M from contingency`, dueDate: '10 days', actionLabel: 'Review Request', agent: 'FinOps Agent' },
        { id: 'fin-2', title: 'Quarterly Budget Review', severity: 'info', description: 'Q1 close-out variance analysis pending', dueDate: '5 days', actionLabel: 'Schedule Review', agent: 'FinOps Agent' }
      ],
      insight: `${cs()}2.4B total portfolio budget with strong allocation discipline. Contingency reserves healthy at ${cs()}180M.`,
      summary: 'Budget allocation on track. FinOps Agent monitoring reallocation request from Non-Motor Insurance segment.'
    },
    'finops-spend': {
      label: 'YTD Spend',
      category: 'VRO',
      metrics: {
        'YTD Spend': `${cs()}892M`,
        'Budget Utilization': '37%',
        'Monthly Run Rate': `${cs()}148M`,
        'Projected EOY': `${cs()}2.2B`,
        'Variance': `-${cs()}200M under`
      },
      projectBreakdown: [
        { name: 'Capital Projects', value: `${cs()}580M`, budget: '65% of spend' },
        { name: 'Operating Expenses', value: `${cs()}312M`, budget: '35% of spend' }
      ],
      pendingAlerts: [
        { id: 'spend-1', title: 'Capital Spend Acceleration', severity: 'info', description: 'Platform modernization projects need Q2 spend ramp-up', dueDate: 'Q2 2026', actionLabel: 'Review Schedule', agent: 'FinOps Agent' }
      ],
      insight: `YTD spend at ${cs()}892M with healthy utilization rate. Projected to finish ${cs()}200M under budget.`,
      summary: 'Spending discipline strong across all segments. FinOps Agent tracking monthly run rates.'
    },
    'finops-forecast': {
      label: 'Forecast',
      category: 'VRO',
      metrics: {
        'Current Forecast': `${cs()}2.2B`,
        'Original Budget': `${cs()}2.4B`,
        'Favorable Variance': `${cs()}200M`,
        'Confidence Level': '87%',
        'Risk Adjustment': `-${cs()}50M`
      },
      projectBreakdown: [
        { name: 'Committed Spend', value: `${cs()}1.8B`, budget: '82% of forecast' },
        { name: 'Planned Spend', value: `${cs()}320M`, budget: '14% of forecast' },
        { name: 'Contingency', value: `${cs()}80M`, budget: '4% of forecast' }
      ],
      pendingAlerts: [
        { id: 'fore-1', title: 'Forecast Model Update', severity: 'info', description: 'Incorporate Q1 actuals into projection', dueDate: '3 days', actionLabel: 'Run Update', agent: 'FinOps Agent' }
      ],
      insight: `Forecast showing ${cs()}200M favorable variance. High confidence at 87% based on committed spend.`,
      summary: 'Financial outlook positive. FinOps Agent recommends updating model with Q1 actuals.'
    },
    'finops-savings': {
      label: 'Savings Identified',
      category: 'VRO',
      metrics: {
        'Total Savings': `${cs()}67M`,
        'Realized': `${cs()}42M`,
        'In Progress': `${cs()}18M`,
        'Identified': `${cs()}7M`,
        'ROI': '340%'
      },
      projectBreakdown: [
        { name: 'Procurement Optimization', value: `${cs()}28M`, budget: 'Realized' },
        { name: 'Process Automation', value: `${cs()}22M`, budget: 'In Progress' },
        { name: 'Vendor Consolidation', value: `${cs()}17M`, budget: 'Identified' }
      ],
      pendingAlerts: [
        { id: 'save-1', title: 'Vendor Consolidation Opportunity', severity: 'info', description: '3 overlapping contracts identified', dueDate: '30 days', actionLabel: 'Review Contracts', agent: 'FinOps Agent' }
      ],
      insight: `${cs()}67M in savings identified with 63% already realized. Vendor consolidation next opportunity.`,
      summary: 'Strong savings performance with 340% ROI. FinOps Agent tracking pipeline of opportunities.'
    },
    'finops-profit': {
      label: 'Group Profit',
      category: 'VRO',
      metrics: {
        'Total Profit': `${cs()}8.2B`,
        'Motor Insurance': `${cs()}4.8B`,
        'Non-Motor Insurance': `${cs()}2.9B`,
        'YoY Growth': '+12%',
        'Margin': '18.5%'
      },
      projectBreakdown: [
        { name: 'Motor Insurance', value: `${cs()}4.8B`, budget: '59% of profit' },
        { name: 'Non-Motor Insurance', value: `${cs()}2.9B`, budget: '35% of profit' },
        { name: 'Corporate & Other', value: `${cs()}500M`, budget: '6% of profit' }
      ],
      pendingAlerts: [
        { id: 'profit-1', title: 'Q1 Earnings Prep', severity: 'info', description: 'Board presentation materials due for review', dueDate: '12 days', actionLabel: 'Review Materials', agent: 'FinOps Agent' }
      ],
      insight: `${cs()}8.2B group profit with strong 12% YoY growth. Motor Insurance segment leading contribution.`,
      summary: 'Profitability on track. VRO Agent monitoring value creation across all segments.'
    },
    'ocm-readiness': {
      label: 'Change Readiness',
      category: 'PMO',
      metrics: {
        'Overall Readiness': '72%',
        'Target': '85%',
        'Gap': '13%',
        'Trend': '+5% this month',
        'Survey Responses': '4,200'
      },
      projectBreakdown: [
        { name: 'Leadership Alignment', value: '89%', budget: 'Strong' },
        { name: 'Employee Awareness', value: '76%', budget: 'Good' },
        { name: 'Skill Readiness', value: '68%', budget: 'Developing' },
        { name: 'Cultural Adoption', value: '62%', budget: 'Needs Focus' }
      ],
      pendingAlerts: [
        { id: 'ocm-1', title: 'Cultural Adoption Gap', severity: 'warning', description: 'Field operations showing resistance', dueDate: 'Ongoing', actionLabel: 'Plan Intervention', agent: 'OCM Agent' },
        { id: 'ocm-2', title: 'Skill Training Needed', severity: 'info', description: '800 employees need digital skills training', dueDate: '45 days', actionLabel: 'Schedule Training', agent: 'OCM Agent' }
      ],
      insight: 'Change readiness at 72% with cultural adoption needing focused intervention.',
      summary: 'Positive trend at +5% monthly improvement. OCM Agent monitoring adoption barriers.'
    },
    'ocm-training': {
      label: 'Training Completion',
      category: 'PMO',
      metrics: {
        'Completion Rate': '78%',
        'Enrolled': '5,400',
        'Completed': '4,212',
        'In Progress': '890',
        'Not Started': '298'
      },
      projectBreakdown: [
        { name: 'Digital Tools Training', value: '92%', budget: 'Excellent' },
        { name: 'Process Change Training', value: '74%', budget: 'Good' },
        { name: 'Leadership Training', value: '85%', budget: 'Strong' },
        { name: 'Safety Compliance', value: '98%', budget: 'Complete' }
      ],
      pendingAlerts: [
        { id: 'train-1', title: 'Process Training Lag', severity: 'warning', description: '298 employees not started on mandatory training', dueDate: '21 days', actionLabel: 'Send Reminders', agent: 'OCM Agent' }
      ],
      insight: '78% training completion with Safety Compliance leading at 98%.',
      summary: 'Training program on track. OCM Agent tracking 298 employees needing completion reminders.'
    },
    'ocm-sentiment': {
      label: 'Stakeholder Sentiment',
      category: 'PMO',
      metrics: {
        'Positive Groups': '4/6',
        'NPS Score': '+42',
        'Engagement Rate': '78%',
        'Concerns Addressed': '156/180',
        'Open Feedback': '24 items'
      },
      projectBreakdown: [
        { name: 'Executive Sponsors', value: 'Positive', budget: 'NPS +65' },
        { name: 'Middle Management', value: 'Neutral', budget: 'NPS +12' },
        { name: 'Field Operations', value: 'Mixed', budget: 'NPS -8' },
        { name: 'Corporate Staff', value: 'Positive', budget: 'NPS +48' }
      ],
      pendingAlerts: [
        { id: 'sent-1', title: 'Field Operations Concerns', severity: 'critical', description: 'Negative sentiment in 3 service territories', dueDate: 'Immediate', actionLabel: 'Schedule Town Halls', agent: 'OCM Agent' },
        { id: 'sent-2', title: 'Middle Management Neutral', severity: 'warning', description: 'Need more change champion engagement', dueDate: '14 days', actionLabel: 'Activate Champions', agent: 'OCM Agent' }
      ],
      insight: 'Field Operations showing negative NPS requiring immediate intervention.',
      summary: '4 of 6 stakeholder groups positive. OCM Agent recommending town halls for field operations.'
    },
    'ocm-satisfaction': {
      label: 'Avg Satisfaction',
      category: 'PMO',
      metrics: {
        'Overall Score': '4.2/5',
        'Content Quality': '4.5/5',
        'Instructor Rating': '4.6/5',
        'Relevance': '4.0/5',
        'Accessibility': '4.1/5'
      },
      projectBreakdown: [
        { name: 'Leadership Programs', value: '4.6/5', budget: 'Excellent' },
        { name: 'Technical Training', value: '4.3/5', budget: 'Good' },
        { name: 'Compliance Training', value: '3.8/5', budget: 'Needs Refresh' }
      ],
      pendingAlerts: [
        { id: 'sat-1', title: 'Compliance Training Feedback', severity: 'info', description: 'Participants requesting updated content', dueDate: '30 days', actionLabel: 'Review Curriculum', agent: 'OCM Agent' }
      ],
      insight: 'Training satisfaction at 4.2/5 with instructor ratings leading at 4.6.',
      summary: 'High satisfaction overall. OCM Agent reviewing compliance training curriculum updates.'
    },
    'ocm-staff': {
      label: 'Impacted Staff',
      category: 'PMO',
      metrics: {
        'Total Impacted': '16,500',
        'High Impact': '3,200',
        'Medium Impact': '8,400',
        'Low Impact': '4,900',
        'Support Ratio': '1:85'
      },
      projectBreakdown: [
        { name: 'Motor Insurance Operations', value: '9,200', budget: '56% of total' },
        { name: 'Non-Motor Insurance Staff', value: '4,100', budget: '25% of total' },
        { name: 'Corporate', value: '3,200', budget: '19% of total' }
      ],
      pendingAlerts: [
        { id: 'staff-1', title: 'High-Impact Group Support', severity: 'warning', description: '3,200 employees need intensive change support', dueDate: 'Ongoing', actionLabel: 'Review Support Plan', agent: 'OCM Agent' }
      ],
      insight: '16,500 employees impacted with 3,200 in high-impact roles requiring intensive support.',
      summary: 'Change support team maintaining 1:85 ratio. OCM Agent monitoring high-impact group closely.'
    },
    'tmo-adoption': {
      label: 'Overall Adoption',
      category: 'PMO',
      metrics: {
        'Adoption Rate': '74%',
        'Target': '85%',
        'Gap': '11%',
        'Weekly Active Users': '12,400',
        'Trend': '+3% this week'
      },
      projectBreakdown: [
        { name: 'Digital Workflows', value: '82%', budget: 'Strong' },
        { name: 'Analytics Platform', value: '71%', budget: 'Growing' },
        { name: 'Collaboration Tools', value: '78%', budget: 'Good' },
        { name: 'Mobile Apps', value: '65%', budget: 'Emerging' }
      ],
      pendingAlerts: [
        { id: 'tmo-1', title: 'Mobile App Adoption Low', severity: 'warning', description: 'Field crews underutilizing mobile tools', dueDate: 'Ongoing', actionLabel: 'Plan Campaign', agent: 'TMO Agent' },
        { id: 'tmo-2', title: 'Analytics Training Gap', severity: 'info', description: '400 users need advanced analytics training', dueDate: '21 days', actionLabel: 'Schedule Sessions', agent: 'TMO Agent' }
      ],
      insight: 'Overall adoption at 74% with mobile apps showing lowest uptake at 65%.',
      summary: 'Positive adoption trend at +3% weekly. TMO Agent focusing on mobile app adoption campaign.'
    },
    'tmo-users': {
      label: 'Active Users',
      category: 'PMO',
      metrics: {
        'Total Users': '14,200',
        'Daily Active': '8,900',
        'Weekly Active': '12,400',
        'Power Users': '1,850',
        'New This Month': '420'
      },
      projectBreakdown: [
        { name: 'Motor Insurance Users', value: '8,100', budget: '57% of total' },
        { name: 'Non-Motor Insurance Users', value: '3,800', budget: '27% of total' },
        { name: 'Corporate Users', value: '2,300', budget: '16% of total' }
      ],
      pendingAlerts: [
        { id: 'users-1', title: 'Power User Growth Target', severity: 'info', description: 'Identify 150 more power user candidates', dueDate: '30 days', actionLabel: 'View Candidates', agent: 'TMO Agent' }
      ],
      insight: '14,200 total users with 63% daily active rate indicating healthy engagement.',
      summary: 'User base growing with 420 new users this month. TMO Agent tracking power user growth.'
    },
    'tmo-initiatives': {
      label: 'Complete Initiatives',
      category: 'PMO',
      metrics: {
        'Complete': '8/12',
        'In Progress': '3',
        'At Risk': '1',
        'Value Delivered': `${cs()}86M`,
        'Remaining Value': `${cs()}42M`
      },
      projectBreakdown: [
        { name: 'Workflow Automation', value: 'Complete', budget: `${cs()}32M value` },
        { name: 'Data Platform', value: 'Complete', budget: `${cs()}28M value` },
        { name: 'Customer Portal', value: 'In Progress', budget: `${cs()}18M value` },
        { name: 'Field Mobility', value: 'At Risk', budget: `${cs()}8M value` }
      ],
      pendingAlerts: [
        { id: 'init-1', title: 'Field Mobility at Risk', severity: 'critical', description: 'Device procurement delays impacting rollout', dueDate: '30 days', actionLabel: 'Expedite Procurement', agent: 'TMO Agent' }
      ],
      insight: `8 of 12 initiatives complete delivering ${cs()}86M in value. Field Mobility at risk.`,
      summary: '67% initiative completion rate. TMO Agent escalating Field Mobility procurement issue.'
    },
    'tmo-value': {
      label: 'Value Impact',
      category: 'VRO',
      metrics: {
        'Total Value': `${cs()}128M`,
        'Realized': `${cs()}86M`,
        'Projected': `${cs()}42M`,
        'Cost Savings': `${cs()}62M`,
        'Revenue Impact': `${cs()}66M`
      },
      projectBreakdown: [
        { name: 'Operational Efficiency', value: `${cs()}48M`, budget: 'Realized' },
        { name: 'Customer Experience', value: `${cs()}38M`, budget: 'Realized' },
        { name: 'New Capabilities', value: `${cs()}42M`, budget: 'Projected' }
      ],
      pendingAlerts: [
        { id: 'value-1', title: 'Projected Value Validation', severity: 'info', description: 'Q2 value realization tracking due', dueDate: '21 days', actionLabel: 'Schedule Review', agent: 'VRO Agent' }
      ],
      insight: `${cs()}128M total value impact with 67% already realized. On track to exceed targets.`,
      summary: 'Value realization exceeding expectations. VRO Agent validating projected value pipeline.'
    },
    'tmo-at-risk': {
      label: 'At Risk Items',
      category: 'PMO',
      metrics: {
        'At Risk Count': '3',
        'Critical': '1',
        'High': '1',
        'Medium': '1',
        'Value at Risk': `${cs()}12M`
      },
      projectBreakdown: [
        { name: 'Field Mobility', value: 'Critical', budget: `${cs()}8M at risk` },
        { name: 'Analytics Rollout', value: 'High', budget: `${cs()}3M at risk` },
        { name: 'Training Platform', value: 'Medium', budget: `${cs()}1M at risk` }
      ],
      pendingAlerts: [
        { id: 'atrisk-1', title: 'Field Mobility Critical', severity: 'critical', description: 'Device shortage blocking Phase 2 rollout', dueDate: 'Immediate', actionLabel: 'Emergency Meeting', agent: 'TMO Agent' },
        { id: 'atrisk-2', title: 'Analytics Rollout Delayed', severity: 'warning', description: 'Data quality issues in 2 regions', dueDate: '14 days', actionLabel: 'Assign Data Team', agent: 'TMO Agent' },
        { id: 'atrisk-3', title: 'Training Platform Upgrade', severity: 'info', description: 'Vendor timeline slipped by 2 weeks', dueDate: '30 days', actionLabel: 'Negotiate Timeline', agent: 'Planning Agent' }
      ],
      insight: `3 items at risk with ${cs()}12M value exposure. Field Mobility is most critical.`,
      summary: 'Risk exposure manageable. TMO Agent coordinating recovery actions across all at-risk items.'
    }
  };
  
  type GovernanceAlert = {
    id: string;
    title: string;
    severity: 'critical' | 'warning' | 'info';
    description: string;
    dueDate: string;
    actionLabel: string;
    agent: string;
  };

  const metricLabelToKey: Record<string, string> = {};
  for (const [key, cfg] of Object.entries(metricConfigs)) {
    metricLabelToKey[cfg.label.toLowerCase()] = key;
  }

  const parsedMetricName = entityId.includes('::') ? entityId.split('::')[1] : null;
  const parsedEntityId = entityId.includes('::') ? entityId.split('::')[0] : entityId;

  const resolveMetricConfig = () => {
    if (entityType !== 'metric') return null;
    // Option C: Hardcoded metricConfigs only describe UnipolSai-specific metrics. For
    // white-label tenants (RIMAC, Pacífico, etc.), do not fabricate metric dossiers.
    if (!isDefault) return null;
    if (metricConfigs[parsedEntityId]) return metricConfigs[parsedEntityId];
    if (parsedMetricName) {
      const matchedKey = metricLabelToKey[parsedMetricName.toLowerCase()];
      if (matchedKey) return metricConfigs[matchedKey];
    }
    const registryTitle = registryContent?.title;
    if (registryTitle) {
      const normalizedTitle = registryTitle.replace(/^Dash\s+/i, '').trim().toLowerCase();
      const matchedKey = metricLabelToKey[normalizedTitle];
      if (matchedKey) return metricConfigs[matchedKey];
    }
    return null;
  };
  const metricConfig = resolveMetricConfig();
  const resolvedEntityId = parsedMetricName ? (metricLabelToKey[parsedMetricName.toLowerCase()] || parsedEntityId) : parsedEntityId;

  const actionNarratives: Record<string, string> = {
    'current-roi': `Accelerate Claims Automation and Customer Portal rollouts — these two initiatives account for 77% of portfolio returns. Redirect ${cs()}2.1M from underperforming Digital Workplace workstreams into Claims Digitalization, where every ${cs()}1 invested is returning ${cs()}1.64.`,
    'net-present-value': `Lock in the Longevity Model Upgrade gains by completing UAT this quarter — it alone contributes ${cs()}12.4M of the ${cs()}36.25M NPV. Delay risks a 15% NPV erosion due to discount rate sensitivity. Bring the API Gateway integration forward to capture an additional ${cs()}3M in projected savings.`,
    'timeline-progress': 'Resolve the 3 integration blockers holding up Phase 2 completion: data migration validation, vendor API access, and environment provisioning. Run parallel workstreams for integration testing to recover the 6% schedule variance before Phase 3 kickoff.',
    'budget-utilization': `Reallocate ${cs()}1.2M surplus from Infrastructure (running 5.6% under budget) into the Analytics and Digital portfolios, which have the highest marginal ROI. Close out 2 completed vendor contracts to release committed but unspent funds.`,
    'cycle-time': 'Reduce the Testing & QA bottleneck (4.8 days of the 19-day cycle) by implementing automated regression suites and parallel test execution. Target: bring total cycle time from 19 to 14 days by end of Q2, with Code Review streamlined through async review tooling.',
    'flow-efficiency': 'Maintain the 69% flow efficiency — already 19 points above target. Focus optimization on the Testing phase (62% efficiency) by reducing handoff wait times between Development and QA. Deploy automated deployment pipelines to keep Deployment at its current 82% efficiency.',
    'throughput': 'Close the 14-item gap to target by scaling the team with 2 additional feature squads and investing in CI/CD automation. Shift 30% of bug-fix capacity to proactive tech-debt reduction, which has shown a 1.4x multiplier effect on feature throughput in prior sprints.',
    'wip-items': 'Hold WIP at 9 items — within the 12-item limit and approaching the 8-item target. Use the 3 available slots strategically for high-priority PI objectives only. Avoid starting new low-priority items until at least 2 current items move to deployment.',
    'vro-metric-001': `Push Strategic ROI from 84% to the 85% target by accelerating the Customer Experience Platform (currently +${cs()}8.7M vs ${cs()}12.1M budget). The remaining 1% gap can be closed by completing 2 delayed CX features that together unlock ${cs()}1.8M in projected value.`,
    'vro-metric-002': 'Improve delivery predictability from 80% to 90% by reducing scope volatility in the 6 amber-status projects. Implement stricter PI commitment protocols — the 3 red projects (58% predictability) need dedicated Scrum Masters and weekly executive check-ins.',
    'vro-metric-003': 'Focus on Objective 4 (78%) which is pulling down the 88% overall OKR achievement. Assign a dedicated cross-functional team to the 3 lagging Key Results. The other 3 objectives are exceeding targets and can be maintained with current resource levels.',
    'vro-metric-004': 'Intervene immediately on the 3 red-status projects (13% of portfolio) dragging success rate to 61%. Assign TMO recovery leads, reset milestones, and escalate vendor-related blockers. Converting just 2 amber projects to green would lift the rate to 70%.',
    'vro-metric-005': 'Close the 2-point velocity gap by sharing best practices from Enterprise Technology (62 pts) with Motor Insurance (51 pts) and Corporate (48 pts). Sprint commitment at 96% shows capacity planning is solid — the gap is in execution speed, not planning.',
    'governance-decisions': 'Complete the Environmental Compliance Audit review within 4 days to maintain the 87% on-time governance rate. Queue the next cycle decisions early to avoid end-of-quarter bottlenecks.',
    'governance-pending': 'Prioritize the Environmental Compliance Audit (due in 4 days) — regulatory submission deadline is non-negotiable. Begin Regulatory Attestation scheduling now to avoid last-minute resource conflicts.',
    'governance-compliance': 'Close the Solvency II reporting gap (91% vs 95% target) by completing the risk data integration project. ANIA Standards (89%) need a dedicated compliance workstream in Q2 to reach target.',
    'governance-high-risks': `Accelerate the remaining 15% of the Catastrophe Event Exposure mitigation plan — this is the ${cs()}1.2B exposure item. Assign dedicated resources to the Regulatory Audit Finding remediation (data access controls) before the 30-day regulatory deadline.`,
    'governance-cro': 'Resolve the 2 executive escalations this week: Claims Reliability decision (3-day deadline) and Vendor Contract renegotiation (7-day deadline). Schedule the CRO quarterly risk review for February to maintain governance cadence.',
    'planning-phase': 'Secure 3 senior developers for Phase 4 (Testing) preparation — resource request due in 14 days. Follow up on the external API access dependency with the vendor to unblock integration work in the current Development phase.',
    'planning-progress': 'Address the 5% schedule variance in Corporate Projects (61% complete vs 72% for Motor). Conduct a recovery planning session with the 3 delayed project leads. Motor Insurance is ahead and can serve as a template for process improvements.',
    'planning-budget': `Reallocate a portion of the ${cs()}8M underspend from Digital Expansion (48% spent) to Technology Investments (55% spent) where ROI is proven. Resolve vendor delays causing the Digital Expansion budget lag.`,
    'planning-deadlines': 'Escalate the System Cutover (due in 35 days, at risk due to integration testing delays) to the TMO for recovery planning. Close the Vendor Contract negotiation (14 days) to unblock downstream work. Document lessons from the Q1 missed milestone.',
    'planning-projects': 'Focus recovery efforts on the 2 red-status projects: Legacy Migration (data validation blocker) and Customer Portal (vendor resource gap). The 4 amber projects need weekly status reviews to prevent further deterioration.',
    'finops-budget': `Review the ${cs()}300M unallocated budget against the pipeline of approved but unfunded initiatives. Prioritize allocation to initiatives with the highest strategic alignment scores from the VRO.`,
    'finops-spend': `Ramp up Digital Expansion spend in Q2 — currently at 48% utilization versus the 65% plan. The ${cs()}200M projected underspend signals vendor delivery delays that need executive escalation to avoid carrying unspent capital into Q4.`,
    'finops-forecast': `Update the forecast model with Q1 actuals within 3 days to maintain 87% confidence level. The ${cs()}200M favorable variance is mostly from timing — committed spend at ${cs()}1.8B will accelerate in H2, so the true savings are closer to ${cs()}80M.`,
    'finops-savings': `Execute the 3 overlapping vendor contracts consolidation (${cs()}17M identified savings) within 30 days. Procurement Optimization (${cs()}28M realized) proves the playbook works — apply the same approach to Process Automation to convert the ${cs()}18M in-progress savings to realized.`,
    'finops-profit': 'Prepare Q1 earnings board materials (due in 12 days) highlighting the 12% YoY growth and Motor Insurance contribution at 59% of total profit. Flag the Corporate segment (6% of profit) as an area for strategic review to improve margin contribution.',
    'ocm-readiness': 'Address the Cultural Adoption gap (62%) through targeted field interventions — this is the weakest dimension dragging overall readiness to 72%. Schedule town halls in the 3 lowest-scoring regions and deploy change champions from the Leadership group (89% aligned) to mentor field teams.',
    'ocm-training': 'Send completion reminders to the 298 employees who haven\'t started mandatory Process Change Training. Prioritize the 890 in-progress enrollees to finish within 21 days. Compliance Training (98%) shows the model works when deadlines are enforced.',
    'ocm-sentiment': 'Schedule immediate town halls in the 3 field operations territories showing negative NPS (-8). Activate change champions in Middle Management (NPS +12) to bridge the gap — Corporate Staff (+48) and Executive Sponsors (+65) can provide testimonials and visible support.',
    'ocm-satisfaction': 'Refresh the Compliance Training curriculum (3.8/5 rating) based on participant feedback requesting updated content. The Leadership Programs (4.6/5) and Technical Training (4.3/5) formats can serve as templates for the refresh.',
    'ocm-staff': 'Increase change support capacity for the 3,200 high-impact employees — the current 1:85 support ratio is stretched thin for this group. Motor Insurance Operations (9,200 impacted staff, 56% of total) needs dedicated OCM resources during the peak transition period.',
    'tmo-adoption': 'Launch a targeted mobile app adoption campaign for field crews — at 65%, it\'s the lowest adoption category and 20 points below target. Digital Workflows (82%) show strong adoption when training is role-specific, so replicate that approach for mobile.',
    'tmo-users': 'Identify 150 additional power user candidates from the 8,900 daily active users to grow the power user base from 1,850 to 2,000. Focus on Motor Insurance users (8,100 total) where daily engagement is highest and power user conversion potential is strongest.',
    'tmo-initiatives': `Expedite device procurement for the Field Mobility initiative (Critical, ${cs()}8M at risk) — this is the only at-risk item blocking the initiative portfolio. The 8 completed initiatives (${cs()}86M delivered) demonstrate strong execution capability when supply chain is secure.`,
    'tmo-value': `Validate the ${cs()}42M projected value pipeline in the Q2 review (due in 21 days). The ${cs()}86M already realized (67% of total) provides a strong foundation. Focus validation on New Capabilities (${cs()}42M projected) which has the highest uncertainty.`,
    'tmo-at-risk': `Convene an emergency meeting on the Field Mobility device shortage (Critical, ${cs()}8M at risk) — this is the highest-value risk item. Assign a dedicated data quality team to the Analytics Rollout issues in 2 regions (${cs()}3M at risk). Negotiate the Training Platform vendor timeline slip (${cs()}1M at risk).`,
  };

  const metricToProjects: Record<string, string[]> = {
    'current-roi': ['proj-motor-claims', 'proj-agency-crm', 'proj-banca-uniport'],
    'net-present-value': ['proj-life-capitallight', 'proj-banca-uniport', 'proj-motor-pricing'],
    'timeline-progress': ['proj-motor-claims', 'proj-health-integration', 'proj-nonmotor-natcat'],
    'budget-utilization': ['proj-motor-claims', 'proj-agency-crm', 'proj-motor-pricing', 'proj-health-phygital'],
    'cycle-time': ['proj-motor-claims', 'proj-motor-pricing', 'proj-agency-crm'],
    'flow-efficiency': ['proj-motor-claims', 'proj-banca-uniport', 'proj-health-phygital'],
    'throughput': ['proj-motor-pricing', 'proj-agency-crm', 'proj-nonmotor-natcat'],
    'wip-items': ['proj-motor-claims', 'proj-banca-uniport', 'proj-life-capitallight'],
    'vro-metric-001': ['proj-motor-claims', 'proj-banca-uniport', 'proj-health-phygital'],
    'vro-metric-002': ['proj-motor-pricing', 'proj-agency-crm', 'proj-nonmotor-natcat'],
    'vro-metric-003': ['proj-motor-claims', 'proj-agency-specialist', 'proj-banca-uniport', 'proj-life-capitallight'],
    'vro-metric-004': ['proj-health-integration', 'proj-nonmotor-natcat', 'proj-banca-nonlife'],
    'vro-metric-005': ['proj-motor-pricing', 'proj-motor-claims', 'proj-agency-crm', 'proj-banca-uniport'],
    'governance-decisions': ['proj-nonmotor-natcat', 'proj-motor-pricing', 'proj-banca-uniport'],
    'governance-pending': ['proj-nonmotor-natcat', 'proj-banca-uniport', 'proj-agency-specialist'],
    'governance-compliance': ['proj-motor-pricing', 'proj-banca-uniport', 'proj-nonmotor-natcat'],
    'governance-high-risks': ['proj-nonmotor-natcat', 'proj-health-integration', 'proj-motor-claims'],
    'governance-cro': ['proj-motor-claims', 'proj-nonmotor-natcat', 'proj-banca-uniport', 'proj-motor-pricing'],
    'planning-phase': ['proj-motor-claims', 'proj-agency-crm', 'proj-motor-pricing'],
    'planning-progress': ['proj-motor-claims', 'proj-banca-uniport', 'proj-agency-crm'],
    'planning-budget': ['proj-motor-pricing', 'proj-banca-uniport', 'proj-health-phygital'],
    'planning-deadlines': ['proj-health-integration', 'proj-banca-uniport', 'proj-motor-claims'],
    'planning-projects': ['proj-motor-claims', 'proj-agency-crm', 'proj-banca-uniport', 'proj-motor-pricing'],
    'finops-budget': ['proj-motor-claims', 'proj-banca-uniport', 'proj-nonmotor-natcat'],
    'finops-spend': ['proj-motor-pricing', 'proj-health-phygital', 'proj-banca-uniport'],
    'finops-forecast': ['proj-motor-claims', 'proj-banca-uniport', 'proj-life-capitallight'],
    'finops-savings': ['proj-motor-claims', 'proj-agency-crm', 'proj-motor-pricing'],
    'finops-profit': ['proj-motor-claims', 'proj-banca-uniport', 'proj-life-capitallight'],
    'ocm-readiness': ['proj-agency-crm', 'proj-agency-specialist', 'proj-motor-claims'],
    'ocm-training': ['proj-agency-specialist', 'proj-agency-crm', 'proj-banca-nonlife'],
    'ocm-sentiment': ['proj-agency-crm', 'proj-motor-claims', 'proj-banca-uniport'],
    'ocm-satisfaction': ['proj-agency-specialist', 'proj-agency-crm', 'proj-banca-nonlife'],
    'ocm-staff': ['proj-motor-claims', 'proj-agency-crm', 'proj-banca-uniport'],
    'tmo-adoption': ['proj-motor-claims', 'proj-agency-crm', 'proj-health-phygital'],
    'tmo-users': ['proj-motor-claims', 'proj-agency-crm', 'proj-banca-uniport'],
    'tmo-initiatives': ['proj-motor-claims', 'proj-banca-uniport', 'proj-health-phygital'],
    'tmo-value': ['proj-motor-claims', 'proj-banca-uniport', 'proj-motor-pricing'],
    'tmo-at-risk': ['proj-health-integration', 'proj-nonmotor-natcat', 'proj-banca-nonlife'],
  };

  const linkedProjectIds = metricToProjects[resolvedEntityId] || [];
  const linkedEnrichedProjects = linkedProjectIds
    .map(pid => enrichedProjects.find(p => p.id === pid))
    .filter((p): p is EnrichedProject => !!p);

  const metricDrilldown = metricConfig ? {
    entityType: 'metric' as const,
    entityId: parsedEntityId,
    entityName: `${metricConfig.label} - Full Traceability`,
    bu: metricConfig.category === 'VRO' ? 'Value Realization Office' : 'Project Management Office',
    relatedAgents: metricConfig.category === 'VRO' 
      ? ['integrated-management' as AgentType, 'finops' as AgentType, 'okr' as AgentType]
      : ['integrated-management' as AgentType, 'tmo' as AgentType, 'planning' as AgentType],
    events: [],
    metrics: metricConfig.metrics,
    projectBreakdown: linkedEnrichedProjects.length > 0
      ? linkedEnrichedProjects.map(p => ({
          name: p.name,
          value: p.status === 'green' ? 'On Track' : p.status === 'amber' ? 'At Risk' : 'Critical',
          budget: `${formatValueWithUnit(p.budget.spent, p.budget.unit)} / ${formatValueWithUnit(p.budget.total, p.budget.unit)}`,
          id: p.id
        }))
      : metricConfig.projectBreakdown,
    actions: (metricConfig as any).pendingAlerts?.length > 0 ? [] : [
      { id: 'narrative', label: (actionNarratives as Record<string, string>)[resolvedEntityId] || metricConfig.insight, type: 'investigate' },
    ],
    pendingAlerts: (metricConfig as any).pendingAlerts || [],
    history: [
      { timestamp: new Date(Date.now() - 300000), action: 'Metric data refreshed from source systems', agent: 'integrated-management' as AgentType },
      { timestamp: new Date(Date.now() - 180000), action: 'Cross-validated with historical trends', agent: 'finops' as AgentType },
      { timestamp: new Date(Date.now() - 60000), action: 'AI analysis and recommendations generated', agent: 'integrated-management' as AgentType },
      { timestamp: new Date(), action: 'Dashboard updated with latest values', agent: 'integrated-management' as AgentType }
    ],
    aiInsight: metricConfig.insight,
    summary: metricConfig.summary,
    relatedEntities: linkedEnrichedProjects.length > 0
      ? linkedEnrichedProjects.map(p => ({
          type: 'Project',
          id: p.id,
          name: p.name,
          status: p.status,
          entityType: 'project',
          entityId: p.id
        }))
      : [],
    traceability: {
      sourceSystem: metricConfig.category === 'VRO' ? 'VRO Analytics' : 'PMO Flow Metrics',
      sourceId: `MET-${parsedEntityId.toUpperCase().slice(0, 8)}`,
      triggeredBy: 'Dashboard Metric Card',
      dataInputs: [
        { source: metricConfig.category === 'VRO' ? 'Financial Systems' : 'Jira/Azure DevOps', freshness: '< 1 min' },
        { source: 'Historical Analytics', freshness: 'Daily refresh' },
        { source: 'AI Prediction Engine', freshness: '< 5 min' }
      ],
      linkedProjects: linkedEnrichedProjects.map(p => ({
        id: p.id,
        name: p.name,
        status: p.status
      }))
    }
  } : null;
  
  // Create a fallback for unsupported entity types
  // Only create if registryContent exists (non-null) - otherwise show unavailable state
  const hasRegistryData = registryContent !== null;
  
  const registryMetrics = registryContent?.metrics?.reduce((acc, m) => ({
    ...acc,
    [m.label]: m.value
  }), {} as Record<string, string>) || {};
  
  const registryActions = registryContent?.actions?.map(a => ({
    id: a.id,
    label: a.label,
    type: a.type
  })) || [];
  
  // Only create fallback if we have registry data to populate it
  // This prevents fabricated content for unknown entities
  const fallbackDrilldown = (!drilldownData && !projectDrilldown && !metricDrilldown && hasRegistryData) ? {
    entityType: entityType as 'project' | 'program' | 'risk' | 'portfolio',
    entityId,
    entityName: registryContent?.title || `${entityType.charAt(0).toUpperCase() + entityType.slice(1)} Details`,
    bu: registryContent?.subtitle || 'VRO Strategy Dashboard',
    relatedAgents: [registryContent?.agentSource || 'integrated-management' as AgentType],
    events: [],
    metrics: registryMetrics,
    actions: registryActions,
    history: [
      { timestamp: new Date(Date.now() - 5000), action: 'Data collected from source systems', agent: registryContent?.agentSource || 'integrated-management' as AgentType },
      { timestamp: new Date(Date.now() - 1000), action: 'Analysis completed', agent: registryContent?.agentSource || 'integrated-management' as AgentType },
      { timestamp: new Date(), action: 'Content loaded from registry', agent: 'integrated-management' as AgentType }
    ],
    aiInsight: registryContent?.aiInsight || '',
    summary: registryContent?.description || '',
    relatedEntities: registryContent?.relatedItems?.slice(0, 5).map(item => ({
      type: item.type,
      id: item.id,
      name: item.name,
      status: item.status,
      entityType: item.entityType,
      entityId: item.entityId
    })) || [],
    traceability: {
      sourceSystem: 'VRO Registry',
      sourceId: `${entityType}-${String(entityId).slice(0, 8)}`,
      triggeredBy: 'Navigation',
      dataInputs: [
        { source: 'Registry Dossier', freshness: '< 1 min' }
      ],
      linkedProjects: []
    }
  } : null;
  
  // Unavailable state for entities without any data source
  const isContentUnavailable = !drilldownData && !projectDrilldown && !metricDrilldown && !safeDrilldown && !hasRegistryData;
  
  // Priority: metricDrilldown first (for configured metrics), then projectDrilldown, then drilldownData, then fallback
  const displayData = metricDrilldown || projectDrilldown || safeDrilldown || drilldownData || fallbackDrilldown;
  
  // Rich drill-down for Governance & Risk entities (cards on /dashboard/governance)
  const RISK_TYPES = new Set(['governance', 'risk-governance-framework', 'risk-category', 'sub-risk', 'emerging-risk', 'risk-alert', 'recommendation', 'action', 'alerts', 'climate-risk-category', 'defence-line', 'risk-profile', 'climate-risk', 'climate-example', 'climate-statement']);
  if (isContentUnavailable && RISK_TYPES.has(internalEntityType)) {
    return (
      <RiskGovernanceDrilldown
        isOpen={isOpen}
        entityType={internalEntityType}
        entityId={internalEntityId}
        onClose={handleClose}
        onBack={hasHistory ? handleBack : undefined}
        onNavigate={handleInternalNavigate}
      />
    );
  }

  // Show explicit unavailable state when no content source exists
  if (isContentUnavailable) {
    return (
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black z-[55]"
              onClick={handleClose}
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-white shadow-2xl z-[60] overflow-y-auto"
            >
              <div className="sticky top-0 bg-white border-b z-10 pt-2">
                <div className="flex items-center justify-between px-4 pb-3 pt-2">
                  <div className="flex items-center gap-2">
                    {hasHistory && (
                      <Button variant="ghost" size="icon" onClick={handleBack} className="h-8 w-8" data-testid="drilldown-back" aria-label="Go back">
                        <ArrowLeft size={18} />
                      </Button>
                    )}
                    <div>
                      <Badge variant="outline" className="mb-1 text-xs">
                        {internalEntityType.toUpperCase()}
                      </Badge>
                      <h2 className="text-lg font-bold">{internalEntityType.charAt(0).toUpperCase() + internalEntityType.slice(1).replace(/-/g, ' ')}</h2>
                      <p className="text-sm text-gray-500">ID: {String(internalEntityId).slice(0, 20)}</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={handleClose} aria-label="Close drawer">
                    <X size={20} />
                  </Button>
                </div>
              </div>
              <div className="p-6 flex flex-col items-center justify-center min-h-[300px] text-center">
                <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                  <AlertTriangle size={32} className="text-amber-500" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Content Not Available</h3>
                <p className="text-sm text-gray-600 mb-6 max-w-sm">
                  Detailed information for this {internalEntityType.replace(/-/g, ' ')} is not yet configured in the system.
                </p>
                <div className="space-y-2">
                  <Button variant="outline" onClick={handleClose} className="w-full">
                    Close Panel
                  </Button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    );
  }
  
  if (!displayData) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black z-[55]"
            onClick={handleClose}
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-white shadow-2xl z-[60] overflow-y-auto"
          >
            {!insightRegistryContent && <p className="border-b border-amber-200 bg-amber-50 p-3 text-sm" data-testid="drilldown-provenance">{SIMULATION_DISCLOSURE} Recorded entries, where available, are identified separately.</p>}
            <div className="sticky top-0 bg-white border-b z-10 pt-2">
              <div className="flex items-center justify-between px-4 pb-3 pt-2">
                <div className="flex items-center gap-2">
                  {hasHistory && (
                    <Button variant="ghost" size="icon" onClick={handleBack} className="h-8 w-8" data-testid="drilldown-back" aria-label="Go back">
                      <ArrowLeft size={18} />
                    </Button>
                  )}
                  <div>
                    <Badge variant="outline" className="mb-1 text-xs">
                      {internalEntityType.toUpperCase()}
                    </Badge>
                    <h2 className="text-lg font-bold">{displayData.entityName}</h2>
                    <p className="text-sm text-gray-500">{displayData.bu}</p>
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={handleClose} aria-label="Close drawer">
                  <X size={20} />
                </Button>
              </div>
            </div>

            <div className="flex flex-col flex-1">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col flex-1">
                <div className="sticky top-[72px] bg-white z-[9] px-4 pt-2 pb-2 border-b">
                  <TabsList className="w-full">
                    <TabsTrigger value="overview" className="flex-1">Overview</TabsTrigger>
                    <TabsTrigger value="ai-analysis" className="flex-1">AI Analysis</TabsTrigger>
                    <TabsTrigger value="traceability" className="flex-1">Traceability</TabsTrigger>
                    <TabsTrigger value="agents" className="flex-1">Agents</TabsTrigger>
                    <TabsTrigger value="history" className="flex-1">History</TabsTrigger>
                  </TabsList>
                </div>
                <div className="p-4">

                <TabsContent value="overview">
                  {/* Use registry-based rendering for action/metric/team/dependency entities */}
                  {useRegistryRenderer && registryContent ? (
                    <RegistryContentRenderer content={registryContent} onNavigate={handleInternalNavigate} />
                  ) : (
                  <div className="space-y-4 drilldown-overview">
                    {/* PROJECT-SPECIFIC: VRO VALUE + PMO DELIVERY dual-lane metrics */}
                    {entityType === 'project' && enrichedProject && (
                      <>
                        {/* Dual-lane metrics matching project card */}
                        <div className="grid grid-cols-2 gap-3">
                          {/* VRO VALUE section (teal) */}
                          <div className="p-3 bg-teal-50 rounded-lg border border-teal-200">
                            <div className="flex items-center gap-1 mb-2">
                              <div className="w-2 h-2 rounded-full bg-teal-500" />
                              <span className="text-[10px] font-bold text-teal-700">VRO VALUE</span>
                            </div>
                            <div className="space-y-2">
                              <div className="flex justify-between items-baseline gap-2">
                                <span className="text-xs text-teal-600">Expected ROI · estimate</span>
                                <span
                                  className={`text-sm font-bold truncate ${(parseRoiPercent(enrichedProject.expectedROI) ?? 0) < 0 ? "text-red-700" : "text-teal-700"}`}
                                  title={formatRoi(enrichedProject.expectedROI)}
                                  data-testid={`text-drawer-roi-${enrichedProject.id}`}
                                >
                                  {formatRoiPercent(parseRoiPercent(enrichedProject.expectedROI))}
                                </span>
                              </div>
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-teal-600">Realized return</span>
                                <span className="text-xs text-teal-700">Not recorded</span>
                              </div>
                            </div>
                          </div>
                          
                          {/* PMO DELIVERY section (blue) */}
                          <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                            <div className="flex items-center gap-1 mb-2">
                              <div className="w-2 h-2 rounded-full bg-blue-500" />
                              <span className="text-[10px] font-bold text-blue-700">PMO DELIVERY</span>
                            </div>
                            <div className="space-y-2">
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-blue-600">Budget</span>
                                <span className="text-sm font-bold text-blue-700">{enrichedProject.budget.spent != null && enrichedProject.budget.total != null && enrichedProject.budget.total > 0 ? `${Math.round((enrichedProject.budget.spent / enrichedProject.budget.total) * 100)}%` : 'Not recorded'}</span>
                              </div>
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-blue-600">Timeline</span>
                                <span className="text-sm font-bold text-blue-700">{Math.round((enrichedProject.timeline.elapsed / enrichedProject.timeline.total) * 100)}%</span>
                              </div>
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-blue-600">Done</span>
                                <span className="text-sm font-bold text-gray-700">{enrichedProject.deliverables.completed}/{enrichedProject.deliverables.total}</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* SAFe 6.0 metrics row */}
                        <div className="p-3 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-lg border border-purple-100">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <GitBranch size={14} className="text-purple-600" />
                              <span className="text-xs font-bold text-purple-700">SAFe 6.0 | {enrichedProject.safe.currentPI}</span>
                            </div>
                            <Badge variant="outline" className="text-[10px] bg-purple-100 border-purple-300 text-purple-700">
                              {enrichedProject.safe.epicName || 'Epic'}
                            </Badge>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="p-2 bg-white rounded shadow-sm">
                              <p className="text-lg font-bold text-purple-700">{enrichedProject.safe.velocity}</p>
                              <p className="text-[10px] text-gray-500">Velocity</p>
                            </div>
                            <div className="p-2 bg-white rounded shadow-sm">
                              <p className="text-lg font-bold text-purple-700">{enrichedProject.safe.predictability}%</p>
                              <p className="text-[10px] text-gray-500">Predict.</p>
                            </div>
                            <div className="p-2 bg-white rounded shadow-sm">
                              <p className="text-lg font-bold text-purple-700">{enrichedProject.safe.flowEfficiency}%</p>
                              <p className="text-[10px] text-gray-500">Flow</p>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {/* PORTFOLIO-SPECIFIC: VRO VALUE + PMO DELIVERY dual-lane metrics for Group Functions */}
                    {entityType === 'portfolio' && portfolioData && (
                      <>
                        <div className="grid grid-cols-2 gap-3" data-testid="portfolio-metrics">
                          {/* VRO VALUE section (teal) */}
                          <div className="p-3 bg-teal-50 rounded-lg border border-teal-200">
                            <div className="flex items-center gap-1 mb-2">
                              <div className="w-2 h-2 rounded-full bg-teal-500" />
                              <span className="text-[10px] font-bold text-teal-700">VRO VALUE</span>
                            </div>
                            <div className="space-y-2">
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-teal-600">Realized</span>
                                <span className="text-sm font-bold text-teal-700">Not recorded</span>
                              </div>
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-teal-600">Programs</span>
                                <span className="text-sm font-bold text-teal-700">{portfolioData.programCount}</span>
                              </div>
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-teal-600">Assessed delivery health</span>
                                <span className="text-sm font-bold text-teal-700">{portfolioData.healthScore == null ? 'Not assessed' : `${portfolioData.healthScore}%`}</span>
                              </div>
                            </div>
                          </div>
                          
                          {/* PMO DELIVERY section (blue) */}
                          <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                            <div className="flex items-center gap-1 mb-2">
                              <div className="w-2 h-2 rounded-full bg-blue-500" />
                              <span className="text-[10px] font-bold text-blue-700">PMO DELIVERY</span>
                            </div>
                            <div className="space-y-2">
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-blue-600">Projects</span>
                                <span className="text-sm font-bold text-blue-700">{portfolioData.projectCount}</span>
                              </div>
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-blue-600">On-Time</span>
                                <span className="text-sm font-bold text-blue-700">{portfolioData.predictability}%</span>
                              </div>
                              <div className="flex justify-between items-baseline">
                                <span className="text-xs text-blue-600">EPICs</span>
                                <span className="text-sm font-bold text-blue-700">{portfolioData.activeEpics}</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* SAFe 6.0 metrics row */}
                        <div className="grid grid-cols-3 gap-2 p-3 bg-gray-50 rounded-lg border border-gray-200" data-testid="portfolio-safe-metrics">
                          <div className="text-center p-2 bg-white rounded shadow-sm">
                            <p className="text-lg font-bold text-amber-600">{portfolioData.velocity}</p>
                            <p className="text-[10px] text-gray-500">Velocity</p>
                          </div>
                          <div className="text-center p-2 bg-white rounded shadow-sm">
                            <p className="text-lg font-bold text-amber-600">{portfolioData.predictability}%</p>
                            <p className="text-[10px] text-gray-500">Predict.</p>
                          </div>
                          <div className="text-center p-2 bg-white rounded shadow-sm">
                            <p className="text-lg font-bold text-purple-600">{portfolioData.currentPI}</p>
                            <p className="text-[10px] text-gray-500">Current PI</p>
                          </div>
                        </div>

                        {/* OKR Progress */}
                        {portfolioData.okrs.length > 0 && (
                          <div className="space-y-2" data-testid="portfolio-okrs">
                            {portfolioData.okrs.map((okr, idx) => (
                              <div key={idx} className="p-3 bg-white rounded-lg border border-gray-200">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-sm font-medium text-gray-800">{okr.objective}</span>
                                  <Badge 
                                    variant="outline" 
                                    className={
                                      okr.status === 'on-track' ? 'bg-green-100 text-green-700 border-green-300' :
                                      okr.status === 'at-risk' ? 'bg-amber-100 text-amber-700 border-amber-300' :
                                      'bg-red-100 text-red-700 border-red-300'
                                    }
                                  >
                                    {okr.status}
                                  </Badge>
                                </div>
                                <Progress value={okr.progress} className="h-1.5" />
                              </div>
                            ))}
                          </div>
                        )}

                        {/* AI Signal */}
                        {portfolioData.topAISignal && (
                          <div className="p-3 bg-purple-50 rounded-lg border border-purple-200" data-testid="portfolio-ai-signal">
                            <div className="flex items-start gap-2">
                              <Brain size={16} className="text-purple-600 mt-0.5" />
                              <p className="text-sm text-purple-800">{portfolioData.topAISignal.message}</p>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {displayData.aiInsight && (
                      <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-indigo-50">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2">
                            <Sparkles size={16} className="text-purple-500" />
                            AI Insight
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <p className="text-sm text-gray-700 leading-relaxed">{displayData.aiInsight}</p>
                        </CardContent>
                      </Card>
                    )}

                    {displayData.summary && (
                      <Card className="border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2">
                            <FileText size={16} className="text-blue-500" />
                            {enrichedProject ? 'Description' : 'Summary'}
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <p className="text-sm text-gray-700 leading-relaxed">{displayData.summary}</p>
                        </CardContent>
                      </Card>
                    )}

                    {/* Show generic Key Metrics only for non-project entities */}
                    {entityType !== 'project' && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <TrendingUp size={16} className="text-blue-500" />
                          Key Metrics
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-2 gap-3">
                          {Object.entries(displayData.metrics).map(([key, value]) => (
                            <div key={key} className="bg-gray-50 rounded-lg p-3">
                              <p className="text-xs text-gray-500">{key}</p>
                              <p className="text-lg font-bold">{value}</p>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                    )}

                    {/* Project Breakdown for non-governance Metric entities */}
                    {entityType === 'metric' && metricDrilldown?.projectBreakdown && !entityId.startsWith('governance-') && (
                      <Card className="border-gray-200">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2 uppercase tracking-wide text-gray-600">
                            <Activity size={16} className="text-gray-500" />
                            Project Breakdown
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            {metricDrilldown.projectBreakdown.map((project, index) => (
                              <div 
                                key={index} 
                                className={`flex items-center justify-between p-3 rounded-lg border ${
                                  project.value?.toLowerCase().includes('at risk') ? 'bg-red-50 border-red-200' :
                                  project.value?.toLowerCase().includes('critical') ? 'bg-red-100 border-red-300' :
                                  project.value?.toLowerCase().includes('delayed') ? 'bg-orange-50 border-orange-200' :
                                  project.value?.toLowerCase().includes('on track') ? 'bg-green-50 border-green-200' :
                                  project.value?.toLowerCase().includes('complete') ? 'bg-emerald-50 border-emerald-200' :
                                  'bg-gray-50 border-gray-100'
                                } ${project.id ? 'cursor-pointer hover:opacity-80 transition-colors' : ''}`}
                                data-testid={`breakdown-project-${project.id || index}`}
                                onClick={() => {
                                  if (project.id) {
                                    handleInternalNavigate('project', project.id);
                                  }
                                }}
                              >
                                <div className="flex items-center gap-3">
                                  <span className="w-6 h-6 bg-gray-700 text-white rounded-full flex items-center justify-center text-xs font-bold">
                                    {index + 1}
                                  </span>
                                  <span className="font-medium text-sm">{project.name}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="text-right">
                                    <p className={`font-bold text-sm ${
                                      project.value?.toLowerCase().includes('at risk') ? 'text-red-600' :
                                      project.value?.toLowerCase().includes('critical') ? 'text-red-700' :
                                      project.value?.toLowerCase().includes('delayed') ? 'text-orange-600' :
                                      project.value?.toLowerCase().includes('on track') ? 'text-green-600' :
                                      project.value?.toLowerCase().includes('complete') ? 'text-emerald-600' :
                                      ''
                                    }`}>{project.value}</p>
                                    <p className="text-xs text-gray-500">{project.budget}</p>
                                  </div>
                                  {project.id && <ChevronRight size={14} className="text-gray-400" />}
                                </div>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {/* Completed Items for governance-decisions */}
                    {entityType === 'metric' && entityId === 'governance-decisions' && metricDrilldown?.projectBreakdown && (
                      <Card className="border-green-200 bg-gradient-to-br from-green-50 to-emerald-50">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2 text-green-800">
                            <CheckCircle2 size={16} className="text-green-600" />
                            Governance Decisions
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            {metricDrilldown.projectBreakdown.map((item, index) => (
                              <div 
                                key={index} 
                                className={`p-3 rounded-lg border ${
                                  item.value === 'Complete' ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    {item.value === 'Complete' ? (
                                      <CheckCircle2 size={16} className="text-green-600" />
                                    ) : (
                                      <Clock size={16} className="text-amber-600" />
                                    )}
                                    <span className="font-medium text-sm">{item.name}</span>
                                  </div>
                                  <div className="text-right">
                                    <Badge 
                                      variant="outline" 
                                      className={`text-xs ${
                                        item.value === 'Complete' ? 'bg-green-100 text-green-700 border-green-300' : 'bg-amber-100 text-amber-700 border-amber-300'
                                      }`}
                                    >
                                      {item.value}
                                    </Badge>
                                  </div>
                                </div>
                                <p className="text-xs text-gray-500 mt-1 ml-6">{item.budget}</p>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {/* Pending Alerts for All Metrics with actionable items */}
                    {entityType === 'metric' && entityId !== 'governance-decisions' && metricDrilldown?.pendingAlerts && metricDrilldown.pendingAlerts.length > 0 && (
                      <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2 text-amber-800">
                            <AlertTriangle size={16} className="text-amber-600" />
                            Pending Actions ({metricDrilldown.pendingAlerts.length})
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            {metricDrilldown.pendingAlerts.map((alert: GovernanceAlert) => (
                              <div 
                                key={alert.id} 
                                className={`p-3 rounded-lg border ${
                                  alert.severity === 'critical' ? 'bg-red-50 border-red-200' :
                                  alert.severity === 'warning' ? 'bg-amber-50 border-amber-200' :
                                  'bg-blue-50 border-blue-200'
                                }`}
                              >
                                <div className="flex items-start justify-between mb-2">
                                  <div className="flex items-center gap-2">
                                    <span className={`w-2 h-2 rounded-full ${
                                      alert.severity === 'critical' ? 'bg-red-500' :
                                      alert.severity === 'warning' ? 'bg-amber-500' :
                                      'bg-blue-500'
                                    }`} />
                                    <span className="font-medium text-sm">{alert.title}</span>
                                  </div>
                                  <Badge 
                                    variant="outline" 
                                    className={`text-xs ${
                                      alert.severity === 'critical' ? 'bg-red-100 text-red-700 border-red-300' :
                                      alert.severity === 'warning' ? 'bg-amber-100 text-amber-700 border-amber-300' :
                                      'bg-blue-100 text-blue-700 border-blue-300'
                                    }`}
                                  >
                                    Due: {alert.dueDate}
                                  </Badge>
                                </div>
                                <p className="text-xs text-gray-600 mb-2">{alert.description}</p>
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-gray-500">From: {alert.agent}</span>
                                  <Button 
                                    size="sm" 
                                    className={`${
                                      alert.severity === 'critical' ? 'bg-red-600 hover:bg-red-700' :
                                      alert.severity === 'warning' ? 'bg-amber-600 hover:bg-amber-700' :
                                      'bg-blue-600 hover:bg-blue-700'
                                    } text-white`}
                                    data-testid={`complete-${alert.id}`}
                                  >
                                    {alert.actionLabel}
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {displayData.actions.length > 0 && (
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2">
                            <Zap size={16} className="text-amber-500" />
                            Recommended Actions
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <p className="text-sm text-gray-700 leading-relaxed" data-testid="actions-narrative">
                            {displayData.actions.map(a => a.label).join('. ')}.
                          </p>
                        </CardContent>
                      </Card>
                    )}

                    {displayData.relatedEntities && displayData.relatedEntities.length > 0 && (
                      <Card className={entityType === 'project' 
                        ? "border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50" 
                        : "border-indigo-200 bg-gradient-to-br from-indigo-50 to-purple-50"}>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2">
                            {entityType === 'project' ? (
                              <>
                                <GitBranch size={16} className="text-amber-600" />
                                <span className="text-amber-900">Project Dependencies ({displayData.relatedEntities.length})</span>
                              </>
                            ) : (
                              <>
                                <Brain size={16} className="text-indigo-600" />
                                <span className="text-indigo-900">Related Entities ({displayData.relatedEntities.length})</span>
                              </>
                            )}
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-2 max-h-64 overflow-y-auto">
                            {displayData.relatedEntities.map((entity, index) => {
                              const healthColor = entity.status === 'green' ? 'bg-green-500' : 
                                                  entity.status === 'yellow' ? 'bg-yellow-500' : 
                                                  entity.status === 'red' ? 'bg-red-500' : 
                                                  entity.status === 'amber' ? 'bg-amber-500' : 'bg-gray-400';
                              const borderColor = entity.status === 'green' ? 'border-green-200' : 
                                                  entity.status === 'yellow' ? 'border-yellow-200' : 
                                                  entity.status === 'red' ? 'border-red-200' : 
                                                  entity.status === 'amber' ? 'border-amber-200' : 'border-gray-200';
                              return (
                                <div
                                  key={entity.id}
                                  className={`flex items-center justify-between p-3 bg-white rounded-lg cursor-pointer hover:bg-gray-50 transition-colors border ${borderColor} shadow-sm`}
                                  data-testid={`related-entity-${entity.id}`}
                                  onClick={() => {
                                    if (entity.id) {
                                      const navType = entity.type?.toLowerCase() || 'project';
                                      handleInternalNavigate(navType, entity.id);
                                    }
                                  }}
                                >
                                  <div className="flex items-center gap-3">
                                    {entityType === 'project' ? (
                                      <span className={`w-3 h-3 rounded-full ${healthColor}`} title={`Health: ${entity.status}`} />
                                    ) : (
                                      <span className="w-6 h-6 bg-indigo-600 text-white rounded-full flex items-center justify-center text-xs font-bold">
                                        {index + 1}
                                      </span>
                                    )}
                                    <div className="flex-1">
                                      <span className="font-medium text-sm text-gray-900 block">{entity.name}</span>
                                      <div className="flex items-center gap-2 mt-0.5">
                                        <Badge variant="outline" className={entityType === 'project' 
                                          ? "text-xs bg-amber-50 text-amber-700 border-amber-200" 
                                          : "text-xs bg-indigo-50 text-indigo-700 border-indigo-200"}>
                                          {entity.type}
                                        </Badge>
                                        {entityType === 'project' && entity.status && (
                                          <Badge variant="outline" className={
                                            entity.status === 'green' ? "text-xs bg-green-50 text-green-700 border-green-200" :
                                            entity.status === 'yellow' ? "text-xs bg-yellow-50 text-yellow-700 border-yellow-200" :
                                            entity.status === 'red' ? "text-xs bg-red-50 text-red-700 border-red-200" :
                                            entity.status === 'amber' ? "text-xs bg-amber-50 text-amber-700 border-amber-200" :
                                            "text-xs bg-gray-50 text-gray-700 border-gray-200"
                                          }>
                                            {entity.status === 'green' ? 'Healthy' : 
                                             entity.status === 'yellow' ? 'Warning' : 
                                             entity.status === 'red' ? 'Critical' :
                                             entity.status === 'amber' ? 'At Risk' : entity.status}
                                          </Badge>
                                        )}
                                      </div>
                                      {entityType === 'project' && (entity as any).description && (
                                        <p className="text-xs text-gray-500 mt-1">{(entity as any).description}</p>
                                      )}
                                      {entityType === 'project' && (entity as any).impactIfDelayed && (
                                        <p className="text-xs text-amber-600 mt-0.5 font-medium">Impact: {(entity as any).impactIfDelayed}</p>
                                      )}
                                    </div>
                                  </div>
                                  <ChevronRight size={16} className={entityType === 'project' ? "text-amber-400" : "text-indigo-400"} />
                                </div>
                              );
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {displayData.events.length > 0 && (
                      <Card>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm flex items-center gap-2">
                            <AlertTriangle size={16} className="text-orange-500" />
                            Recent Alerts ({displayData.events.length})
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-2">
                            {displayData.events.slice(0, 3).map((event) => (
                              <div key={event.id} className="p-2 bg-gray-50 rounded-lg">
                                <div className="flex items-center gap-2 mb-1">
                                  <Badge 
                                    className={
                                      event.priority === 'critical' ? 'bg-red-500' :
                                      event.priority === 'high' ? 'bg-amber-500' :
                                      'bg-blue-500'
                                    }
                                  >
                                    {event.priority}
                                  </Badge>
                                  <span className="text-xs text-gray-500">
                                    {new Date(event.timestamp).toLocaleTimeString()}
                                  </span>
                                </div>
                                <p className="text-sm font-medium">{event.title}</p>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </div>
                  )}
                </TabsContent>

                <TabsContent value="ai-analysis">
                  <AICoPilot 
                    drilldown={displayData as any} 
                    agentId={(displayData as any).relatedAgents?.[0] || 'integrated-management'}
                    dataMode={dataMode}
                  />
                </TabsContent>

                <TabsContent value="traceability">
                  <div className="space-y-4">
                    {/* Source System */}
                    <Card className="border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <Database size={16} className="text-blue-600" />
                          Source System
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-white rounded-lg p-3 border border-blue-100">
                            <p className="text-xs text-gray-500">System</p>
                            <p className="font-semibold text-blue-700">
                              {(displayData as any).traceability?.sourceSystem || 'ServiceNow'}
                            </p>
                          </div>
                          <div className="bg-white rounded-lg p-3 border border-blue-100">
                            <p className="text-xs text-gray-500">Source ID</p>
                            <p className="font-mono text-sm">
                              {(displayData as any).traceability?.sourceId || 'SRC-' + displayData.entityId.slice(-8).toUpperCase()}
                            </p>
                          </div>
                          <div className="bg-white rounded-lg p-3 border border-blue-100 col-span-2">
                            <p className="text-xs text-gray-500">Triggered By</p>
                            <p className="font-medium">
                              {(displayData as any).traceability?.triggeredBy || 'Scheduled Monitoring'}
                            </p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Data Inputs */}
                    <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-indigo-50">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <Activity size={16} className="text-purple-600" />
                          Data Inputs
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          {((displayData as any).traceability?.dataInputs || [
                            { source: 'Real-time metrics', freshness: '< 1 min' },
                            { source: 'Historical trends', freshness: 'Daily' },
                            { source: 'Agent insights', freshness: '< 5 min' }
                          ]).map((input: { source: string; freshness: string }, index: number) => (
                            <div key={index} className="flex items-center justify-between p-2 bg-white rounded-lg border border-purple-100">
                              <span className="text-sm font-medium">{input.source}</span>
                              <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">
                                {input.freshness}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Linked Entities */}
                    <Card className="border-green-200 bg-gradient-to-br from-green-50 to-emerald-50">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <Link2 size={16} className="text-green-600" />
                          Linked Projects
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          {((displayData as any).traceability?.linkedProjects || [
                            { id: 'PRJ-001', name: 'Digital Transformation', status: 'green' },
                            { id: 'PRJ-002', name: 'Platform Migration', status: 'amber' }
                          ]).map((project: { id: string; name: string; status: string }) => (
                            <div 
                              key={project.id} 
                              className="flex items-center justify-between p-3 bg-white rounded-lg border border-green-100 cursor-pointer hover:bg-green-50 transition-colors"
                              onClick={() => {
                                if (project.id) {
                                  handleInternalNavigate('project', project.id);
                                }
                              }}
                            >
                              <div className="flex items-center gap-3">
                                <div className={`w-2 h-2 rounded-full ${
                                  project.status === 'green' ? 'bg-green-500' : 
                                  project.status === 'amber' ? 'bg-amber-500' : 'bg-red-500'
                                }`} />
                                <div>
                                  <p className="font-medium text-sm">{project.name}</p>
                                  <p className="text-xs text-gray-500">{project.id}</p>
                                </div>
                              </div>
                              <ChevronRight size={16} className="text-green-400" />
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Audit Trail */}
                    <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <History size={16} className="text-amber-600" />
                          Audit Trail
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          {[
                            { time: new Date(Date.now() - 5000).toLocaleTimeString(), action: 'Data ingested from source', user: 'System' },
                            { time: new Date(Date.now() - 3000).toLocaleTimeString(), action: 'AI analysis triggered', user: 'Integrated Management Agent' },
                            { time: new Date(Date.now() - 1000).toLocaleTimeString(), action: 'Cross-validation completed', user: 'Integrated Management Agent' },
                            { time: new Date().toLocaleTimeString(), action: 'Activity logged', user: 'System' }
                          ].map((entry, index) => (
                            <div key={index} className="flex gap-3 p-2 bg-white rounded-lg border border-amber-100">
                              <span className="text-xs text-gray-500 whitespace-nowrap">{entry.time}</span>
                              <div className="flex-1">
                                <p className="text-sm">{entry.action}</p>
                                <p className="text-xs text-amber-700">{entry.user}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Impacted Agents */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <Users size={16} className="text-indigo-500" />
                          Impacted Agents
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex flex-wrap gap-2">
                          {displayData.relatedAgents.map((agentId) => (
                            <Badge 
                              key={agentId}
                              className={`${agentColors[agentId]} text-white`}
                            >
                              {agentNames[agentId]}
                            </Badge>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>

                <TabsContent value="agents">
                  <div className="space-y-4">
                    {/* Agent-to-Agent Communication Trail */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <MessageSquare size={16} className="text-indigo-500" />
                          Agent Communication Trail
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {/* Simulated agent communication based on related agents */}
                          {displayData.relatedAgents.slice(0, 2).map((agentId, index) => {
                            const nextAgent = displayData.relatedAgents[(index + 1) % displayData.relatedAgents.length];
                            return (
                              <div key={`comm-${agentId}-${index}`} className="relative pl-4 border-l-2 border-indigo-200">
                                <div className="text-xs text-gray-500 mb-1">{new Date(Date.now() - (index * 3600000)).toLocaleTimeString()}</div>
                                <div className="flex items-start gap-2">
                                  <div className={`w-2 h-2 rounded-full mt-1.5 ${agentColors[agentId]}`} />
                                  <div>
                                    <span className="font-medium text-sm">{agentNames[agentId]}</span>
                                    <span className="text-sm text-gray-600"> → </span>
                                    <span className="font-medium text-sm">{agentNames[nextAgent]}</span>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                      {index === 0 
                                        ? `Requested review of ${entityType} status and dependencies`
                                        : `Confirmed analysis complete, escalating to governance`
                                      }
                                    </p>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          {displayData.relatedAgents.length > 0 && (
                            <div className="relative pl-4 border-l-2 border-green-200">
                              <div className="text-xs text-gray-500 mb-1">{new Date(Date.now() - 7200000).toLocaleTimeString()}</div>
                              <div className="flex items-start gap-2">
                                <div className="w-2 h-2 rounded-full mt-1.5 bg-green-500" />
                                <div>
                                  <span className="font-medium text-sm text-green-700">System</span>
                                  <p className="text-xs text-gray-500 mt-0.5">
                                    Action approved and executed autonomously
                                  </p>
                                  <Badge className="mt-1 bg-emerald-100 text-emerald-700 text-[10px]">
                                    <CheckCircle2 size={10} className="mr-1" />
                                    Completed
                                  </Badge>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Connected Agents */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <Users size={16} className="text-purple-500" />
                          Connected Agents
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          {displayData.relatedAgents.map((agentId) => (
                            <div
                              key={agentId}
                              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors"
                              data-testid={`agent-link-${agentId}`}
                              onClick={() => {
                                if (agentId) {
                                  handleInternalNavigate('agent', agentId);
                                }
                              }}
                            >
                              <div className="flex items-center gap-3">
                                <div className={`w-3 h-3 rounded-full ${agentColors[agentId]}`} />
                                <span className="font-medium">{agentNames[agentId]}</span>
                              </div>
                              <Badge variant="outline">Active</Badge>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>

                <TabsContent value="history">
                  <div className="space-y-4">
                    {/* Entity-specific history */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <Clock size={16} className="text-gray-500" />
                          Entity Activity History
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {displayData.history.length > 0 ? (
                          <div className="space-y-3">
                            {displayData.history.map((item, index) => (
                              <div key={index} className="flex gap-3">
                                <div className="flex flex-col items-center">
                                  <div className={`w-2 h-2 rounded-full ${agentColors[item.agent]}`} />
                                  {index < displayData.history.length - 1 && (
                                    <div className="w-0.5 h-full bg-gray-200 mt-1" />
                                  )}
                                </div>
                                <div className="flex-1 pb-3">
                                  <p className="text-sm font-medium">{item.action}</p>
                                  <div className="flex items-center gap-2 mt-1">
                                    <Badge variant="outline" className="text-xs">
                                      {agentNames[item.agent]}
                                    </Badge>
                                    <span className="text-xs text-gray-500">
                                      {new Date(item.timestamp).toLocaleString()}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-gray-500 text-center py-4">
                            No entity-specific history yet
                          </p>
                        )}
                      </CardContent>
                    </Card>

                    {/* Agent Activity Feed */}
                    <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-indigo-50">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <Activity size={16} className="text-purple-600" />
                          Agent Activity Feed
                          <Badge variant="outline" className="ml-auto bg-purple-100 text-purple-700 border-purple-200">
                            {agentActivities.length} actions
                          </Badge>
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {agentActivities.length > 0 ? (
                          <div className="space-y-2 max-h-64 overflow-y-auto">
                            {agentActivities.map((activity, index) => (
                              <div 
                                key={activity.id} 
                                className="flex gap-3 p-2 bg-white rounded-lg border border-purple-100 hover:bg-purple-50 transition-colors cursor-pointer"
                                onClick={() => {
                                  if (activity.targetEntityId) {
                                    handleInternalNavigate(activity.targetEntityType || 'project', activity.targetEntityId);
                                  }
                                }}
                              >
                                <div className="flex flex-col items-center">
                                  <div className={`w-2 h-2 rounded-full ${agentColors[activity.agentId]}`} />
                                  {index < agentActivities.length - 1 && (
                                    <div className="w-0.5 flex-1 bg-purple-200 mt-1" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1">
                                    <Badge 
                                      variant="outline" 
                                      className={`text-xs ${
                                        activity.priority === 'critical' ? 'bg-red-50 text-red-700 border-red-200' :
                                        activity.priority === 'high' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                        'bg-blue-50 text-blue-700 border-blue-200'
                                      }`}
                                    >
                                      {activity.actionType}
                                    </Badge>
                                    <span className="text-xs text-gray-500">
                                      {new Date(activity.timestamp).toLocaleTimeString()}
                                    </span>
                                  </div>
                                  <p className="text-sm font-medium truncate">{activity.targetEntityName}</p>
                                  <p className="text-xs text-gray-600 line-clamp-2">{activity.reasoning}</p>
                                  <div className="flex items-center gap-2 mt-1">
                                    <Badge variant="outline" className="text-xs">
                                      {agentNames[activity.agentId]}
                                    </Badge>
                                    <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
                                      {Math.round(activity.aiConfidence)}% confidence
                                    </Badge>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-gray-500 text-center py-4">
                            No agent activities recorded yet
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>
                </div>
              </Tabs>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ============================================================================
// Risk & Governance Drilldown Panel
// Provides rich, DB-backed detail panels for cards on /dashboard/governance
// ============================================================================
function RiskGovernanceDrilldown({
  isOpen,
  entityType,
  entityId,
  onClose,
  onBack,
  onNavigate,
}: {
  isOpen: boolean;
  entityType: string;
  entityId: string;
  onClose: () => void;
  onBack?: () => void;
  onNavigate: (type: string, id: string) => void;
}) {
  const { data: riskData = { categories: [], threeLines: [], overview: { largestExposures: [], cro: '' }, emergingRisks: { keyEmergingRisks: [], description: '' }, climateRiskCategories: [] } } = useRiskData() as any;
  const { data: aiAlerts = [] } = useAIAlerts() as any;
  const { companyName } = useCompanyConfig();

  let title = 'Detail';
  let subtitle = '';
  let body: React.ReactNode = null;

  const sevColor = (s: string) => s === 'high' || s === 'critical'
    ? 'bg-red-100 text-red-700 border-red-200'
    : s === 'medium' || s === 'warning'
    ? 'bg-amber-100 text-amber-700 border-amber-200'
    : 'bg-green-100 text-green-700 border-green-200';

  if (entityType === 'governance' || entityType === 'risk-governance-framework') {
    title = 'Enterprise Risk Governance Framework';
    subtitle = `${companyName} — Three Lines of Defense`;
    const lines = riskData.threeLines && riskData.threeLines.length
      ? riskData.threeLines
      : [
          { line: 1, name: 'Business Segments', desc: 'Operational risk ownership within insurance business lines', detail: 'Managing day-to-day underwriting, claims, and distribution risks across core business segments' },
          { line: 2, name: 'Risk Management, Compliance & Actuarial', desc: 'Independent oversight of enterprise risks and regulatory compliance', detail: 'Regulatory compliance, solvency reporting, actuarial validation, and anti-money laundering oversight' },
          { line: 3, name: 'Internal Audit', desc: 'Independent assurance and validation', detail: 'Effectiveness of risk management framework, internal controls, and regulatory compliance' },
        ];
    body = (
      <div className="space-y-3">
        {lines.map((l: any, i: number) => (
          <Card key={i} className="border-l-4" style={{ borderLeftColor: ['#3b82f6','#f59e0b','#10b981'][i] }}>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-slate-800 text-white text-xs flex items-center justify-center font-semibold">{l.line || i + 1}</span>
                <CardTitle className="text-base">{l.name}</CardTitle>
              </div>
              <p className="text-sm text-muted-foreground mt-1">{l.desc}</p>
            </CardHeader>
            <CardContent className="text-sm text-gray-700">{l.detail}</CardContent>
          </Card>
        ))}
        <Card className="bg-slate-50">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Active Risk Categories</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {riskData.categories.map((c: any) => (
                <button key={c.id} onClick={() => onNavigate('risk-category', c.id)} className="text-xs px-2 py-1 rounded border bg-white hover:bg-slate-100" data-testid={`drill-cat-${c.id}`}>
                  {c.name} <span className="text-muted-foreground">({c.subRisks?.length || 0})</span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  } else if (entityType === 'risk-category') {
    const cat = riskData.categories.find((c: any) => c.id === entityId);
    if (cat) {
      title = cat.name;
      subtitle = cat.subtitle || `${cat.subRisks?.length || 0} sub-risks tracked`;
      const counts = (cat.subRisks || []).reduce((a: any, r: any) => { a[r.severity] = (a[r.severity] || 0) + 1; return a; }, {});
      body = (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {['high','medium','low'].map(sev => (
              <Card key={sev}><CardContent className="py-3 text-center">
                <div className={`text-2xl font-bold ${sev === 'high' ? 'text-red-600' : sev === 'medium' ? 'text-amber-600' : 'text-green-600'}`}>{counts[sev] || 0}</div>
                <div className="text-xs text-muted-foreground capitalize">{sev} severity</div>
              </CardContent></Card>
            ))}
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-muted-foreground">Sub-Risks</h4>
            {(cat.subRisks || []).map((r: any, i: number) => (
              <button key={i} onClick={() => onNavigate('sub-risk', `${cat.id}-${i}`)} className="w-full text-left p-3 border rounded hover:shadow-sm transition" data-testid={`drill-sub-${cat.id}-${i}`}>
                <div className="flex justify-between items-start gap-2">
                  <span className="font-medium text-sm">{r.name}</span>
                  <div className="flex gap-1 shrink-0">
                    <Badge className={`text-[10px] ${sevColor(r.severity)}`} variant="outline">{r.severity}</Badge>
                    <Badge variant="outline" className={`text-[10px] ${r.trend === 'worsening' ? 'text-red-600' : r.trend === 'improving' ? 'text-green-600' : 'text-amber-600'}`}>{r.trend}</Badge>
                  </div>
                </div>
                {r.description && <p className="text-xs text-muted-foreground mt-1">{r.description}</p>}
              </button>
            ))}
          </div>
        </div>
      );
    }
  } else if (entityType === 'sub-risk') {
    const [catId, idxStr] = entityId.split(/-(?=\d+$)/);
    const cat = riskData.categories.find((c: any) => c.id === catId);
    const sub = cat?.subRisks?.[parseInt(idxStr || '0', 10)];
    if (sub) {
      title = sub.name;
      subtitle = `${cat.name} → Sub-Risk Detail`;
      body = (
        <div className="space-y-3">
          <div className="flex gap-2">
            <Badge className={sevColor(sub.severity)} variant="outline">Severity: {sub.severity}</Badge>
            <Badge variant="outline" className={sub.trend === 'worsening' ? 'text-red-600' : sub.trend === 'improving' ? 'text-green-600' : 'text-amber-600'}>Trend: {sub.trend}</Badge>
          </div>
          {sub.description && <Card><CardContent className="pt-4 text-sm">{sub.description}</CardContent></Card>}
          {sub.mitigation && <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Mitigation</CardTitle></CardHeader><CardContent className="text-sm text-gray-700">{sub.mitigation}</CardContent></Card>}
          {sub.owner && <div className="text-xs text-muted-foreground">Owner: <span className="font-medium text-gray-800">{sub.owner}</span></div>}
          {sub.kri && <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Key Risk Indicator</CardTitle></CardHeader><CardContent className="text-sm">{sub.kri}</CardContent></Card>}
          <Button variant="outline" size="sm" onClick={() => onNavigate('risk-category', cat.id)}><ArrowLeft className="h-3 w-3 mr-1" />Back to {cat.name}</Button>
        </div>
      );
    }
  } else if (entityType === 'risk-alert') {
    const alert = aiAlerts.find((a: any) => a.id === entityId);
    if (alert) {
      title = alert.title;
      subtitle = `${alert.type} • Target: ${alert.targetPersona}`;
      body = (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge className={sevColor(alert.severity)} variant="outline">{alert.severity}</Badge>
            <Badge variant="outline">Confidence: {alert.confidence}%</Badge>
            <Badge variant="outline">{alert.type}</Badge>
          </div>
          <Card><CardContent className="pt-4 text-sm text-gray-700">{alert.description}</CardContent></Card>
          {alert.recommendation && (
            <Card className="bg-blue-50 border-blue-200">
              <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Brain className="h-4 w-4 text-blue-600" />AI Recommendation</CardTitle></CardHeader>
              <CardContent className="text-sm text-gray-800">{alert.recommendation}</CardContent>
            </Card>
          )}
          {alert.actions?.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-muted-foreground mb-2">Suggested Actions</h4>
              <div className="space-y-2">
                {alert.actions.map((act: any, i: number) => (
                  <button key={i} onClick={() => onNavigate('action', `${alert.id}-action-${i}`)} className="w-full text-left p-3 border rounded hover:bg-slate-50 flex items-center justify-between" data-testid={`drill-action-${alert.id}-${i}`}>
                    <span className="text-sm font-medium">{act.label}</span>
                    <ChevronRight size={14} className="text-muted-foreground" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }
  } else if (entityType === 'recommendation') {
    const alertId = entityId.replace(/^rec-/, '');
    const alert = aiAlerts.find((a: any) => a.id === alertId);
    if (alert) {
      title = 'AI Recommendation';
      subtitle = alert.title;
      body = (
        <div className="space-y-3">
          <Card className="bg-blue-50 border-blue-200">
            <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Brain className="h-4 w-4 text-blue-600" />Recommended Action</CardTitle></CardHeader>
            <CardContent className="text-sm text-gray-800">{alert.recommendation}</CardContent>
          </Card>
          <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Source Alert</CardTitle></CardHeader>
            <CardContent className="text-sm">
              <p className="text-gray-700 mb-2">{alert.description}</p>
              <Button variant="outline" size="sm" onClick={() => onNavigate('risk-alert', alert.id)}>View full alert<ChevronRight className="h-3 w-3 ml-1" /></Button>
            </CardContent>
          </Card>
          <div className="text-xs text-muted-foreground">Confidence: {alert.confidence}% • Target: {alert.targetPersona}</div>
        </div>
      );
    }
  } else if (entityType === 'action') {
    const m = entityId.match(/^(.*)-action-(\d+)$/);
    if (m) {
      const alert = aiAlerts.find((a: any) => a.id === m[1]);
      const act = alert?.actions?.[parseInt(m[2], 10)];
      if (alert && act) {
        title = act.label;
        subtitle = `Action from: ${alert.title}`;
        body = (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Badge variant={act.type === 'primary' ? 'default' : 'outline'}>{act.type || 'standard'}</Badge>
              <Badge className={sevColor(alert.severity)} variant="outline">Triggered by: {alert.severity}</Badge>
            </div>
            {act.description && <Card><CardContent className="pt-4 text-sm">{act.description}</CardContent></Card>}
            <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Context</CardTitle></CardHeader>
              <CardContent className="text-sm text-gray-700">
                <p className="mb-2">{alert.description}</p>
                <p><span className="font-medium">Recommendation:</span> {alert.recommendation}</p>
              </CardContent>
            </Card>
            <Button variant="outline" size="sm" onClick={() => onNavigate('risk-alert', alert.id)}><ArrowLeft className="h-3 w-3 mr-1" />Back to alert</Button>
          </div>
        );
      }
    }
  } else if (entityType === 'emerging-risk') {
    const all = riskData.emergingRisks?.keyEmergingRisks || [];
    // Resolve a single emerging-risk by id ("emerging-3"), index, name, or canonical id.
    let er: any = null;
    const idxMatch = entityId.match(/^emerging-(\d+)$/);
    if (idxMatch) er = all[parseInt(idxMatch[1], 10)] || null;
    if (!er) {
      const n = parseInt(entityId, 10);
      if (!isNaN(n)) er = all[n] || null;
    }
    if (!er) er = all.find((r: any) => r.name === entityId || r.id === entityId) || null;

    if (er) {
      title = er.name;
      subtitle = 'Emerging Risk';
      body = (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Card><CardContent className="py-3 text-center"><div className="text-xs text-muted-foreground">Impact</div><div className={`font-semibold capitalize ${sevColor(er.impact).split(' ')[1]}`}>{er.impact}</div></CardContent></Card>
            <Card><CardContent className="py-3 text-center"><div className="text-xs text-muted-foreground">Probability</div><div className={`font-semibold capitalize ${sevColor(er.probability).split(' ')[1]}`}>{er.probability}</div></CardContent></Card>
            <Card><CardContent className="py-3 text-center"><div className="text-xs text-muted-foreground">Horizon</div><div className="font-semibold capitalize">{er.horizon}</div></CardContent></Card>
          </div>
          {er.description && <Card><CardContent className="pt-4 text-sm">{er.description}</CardContent></Card>}
          {er.indicators && <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Indicators</CardTitle></CardHeader><CardContent className="text-sm">{er.indicators}</CardContent></Card>}
        </div>
      );
    } else {
      // Overview: when user clicks the radar chart or the "Key Emerging Risks" header card,
      // we receive ids like "radar-analysis" or "key-risks-list". Render the full list.
      const isRadar = entityId === 'radar-analysis';
      title = isRadar ? 'Emerging Risk Radar' : 'Key Emerging Risks';
      subtitle = isRadar ? 'Impact vs Probability Analysis' : `${all.length} risks tracked across the horizon`;
      body = (
        <div className="space-y-3">
          {riskData.emergingRisks?.description && (
            <Card><CardContent className="pt-4 text-sm text-gray-700">{riskData.emergingRisks.description}</CardContent></Card>
          )}
          {all.length === 0 ? (
            <Card><CardContent className="py-8 text-center text-muted-foreground">No emerging risks recorded.</CardContent></Card>
          ) : (
            <div className="space-y-2">
              {all.map((r: any, i: number) => (
                <button
                  key={i}
                  onClick={() => onNavigate('emerging-risk', `emerging-${i}`)}
                  className="w-full text-left p-3 border rounded hover:shadow-sm transition"
                  data-testid={`drill-emerging-${i}`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-medium text-sm">{r.name}</span>
                    <div className="flex gap-1 shrink-0 flex-wrap justify-end">
                      <Badge className={`text-[10px] ${sevColor(r.impact)}`} variant="outline">Impact: {r.impact}</Badge>
                      <Badge className={`text-[10px] ${sevColor(r.probability)}`} variant="outline">Prob: {r.probability}</Badge>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">Horizon: {r.horizon}</p>
                </button>
              ))}
            </div>
          )}
          {riskData.emergingRisks?.source && (
            <div className="text-xs text-muted-foreground">Source: <span className="text-gray-700">{riskData.emergingRisks.source}</span></div>
          )}
        </div>
      );
    }
  } else if (entityType === 'defence-line') {
    const lineNum = parseInt(entityId.replace(/^line-/, ''), 10);
    const lines = riskData.threeLines || [];
    const line = lines.find((l: any) => l.line === lineNum) || lines[lineNum - 1];
    if (line) {
      title = `Line ${lineNum}: ${line.name}`;
      subtitle = 'Three Lines of Defense';
      body = (
        <div className="space-y-3">
          <Card><CardContent className="pt-4 text-sm">{line.desc}</CardContent></Card>
          {line.detail && <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Scope & Responsibilities</CardTitle></CardHeader><CardContent className="text-sm text-gray-700">{line.detail}</CardContent></Card>}
          {line.owners && <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Owners</CardTitle></CardHeader><CardContent className="text-sm">{line.owners}</CardContent></Card>}
          <Button variant="outline" size="sm" onClick={() => onNavigate('governance', 'risk-governance-framework')}><ArrowLeft className="h-3 w-3 mr-1" />Full governance framework</Button>
        </div>
      );
    }
  } else if (entityType === 'risk-profile') {
    title = 'Risk Profile';
    subtitle = `${companyName} — exposure radar across categories`;
    const cats = riskData.categories || [];
    body = (
      <div className="space-y-3">
        <Card><CardContent className="pt-4 text-sm text-gray-700">
          The Risk Profile Radar visualises severity across {cats.length} active enterprise risk categories. Each axis measures the aggregated severity score of the sub-risks within that category.
        </CardContent></Card>
        <div className="space-y-2">
          {cats.map((c: any) => {
            const high = (c.subRisks || []).filter((r: any) => r.severity === 'high' || r.severity === 'critical').length;
            const med = (c.subRisks || []).filter((r: any) => r.severity === 'medium').length;
            const total = c.subRisks?.length || 0;
            const score = total ? Math.round(((high * 3 + med * 2) / (total * 3)) * 100) : 0;
            return (
              <button key={c.id} onClick={() => onNavigate('risk-category', c.id)} className="w-full text-left p-3 border rounded hover:shadow-sm flex items-center justify-between" data-testid={`drill-profile-${c.id}`}>
                <span className="text-sm font-medium">{c.name}</span>
                <div className="flex items-center gap-2">
                  <div className="w-32 h-2 bg-slate-200 rounded overflow-hidden"><div style={{ width: `${score}%`, background: score > 66 ? '#dc2626' : score > 33 ? '#f59e0b' : '#10b981' }} className="h-full" /></div>
                  <span className="text-xs text-muted-foreground w-10 text-right">{score}%</span>
                </div>
              </button>
            );
          })}
        </div>
        {riskData.overview?.cro && <div className="text-xs text-muted-foreground">Chief Risk Officer: <span className="font-medium text-gray-800">{riskData.overview.cro}</span></div>}
      </div>
    );
  } else if (entityType === 'climate-risk') {
    const idx = parseInt(entityId.replace(/^climate-/, ''), 10);
    const cat = riskData.climateRiskCategories?.[idx];
    if (cat) {
      title = cat.category || cat.name || 'Climate Risk';
      subtitle = cat.subtitle || 'Climate-related financial risk';
      body = (
        <div className="space-y-3">
          {cat.description && <Card><CardContent className="pt-4 text-sm">{cat.description}</CardContent></Card>}
          {cat.timeHorizon && <div className="flex gap-2"><Badge variant="outline">Horizon: {cat.timeHorizon}</Badge>{cat.materiality && <Badge variant="outline" className={sevColor(cat.materiality)}>Materiality: {cat.materiality}</Badge>}</div>}
          {Array.isArray(cat.examples) && cat.examples.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-muted-foreground mb-2">Examples</h4>
              <div className="space-y-2">
                {cat.examples.map((ex: any, j: number) => (
                  <button key={j} onClick={() => onNavigate('climate-example', `climate-${idx}-example-${j}`)} className="w-full text-left p-3 border rounded hover:bg-slate-50" data-testid={`drill-climate-ex-${idx}-${j}`}>
                    <div className="font-medium text-sm">{ex.title || ex.name || `Example ${j + 1}`}</div>
                    {ex.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{ex.description}</p>}
                  </button>
                ))}
              </div>
            </div>
          )}
          {cat.mitigation && <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Mitigation</CardTitle></CardHeader><CardContent className="text-sm">{cat.mitigation}</CardContent></Card>}
        </div>
      );
    }
  } else if (entityType === 'climate-example') {
    const m = entityId.match(/^climate-(\d+)-example-(\d+)$/);
    if (m) {
      const cat = riskData.climateRiskCategories?.[parseInt(m[1], 10)];
      const ex = cat?.examples?.[parseInt(m[2], 10)];
      if (ex) {
        title = ex.title || ex.name || 'Climate Example';
        subtitle = cat.category || cat.name || 'Climate Risk';
        body = (
          <div className="space-y-3">
            {ex.description && <Card><CardContent className="pt-4 text-sm">{ex.description}</CardContent></Card>}
            {ex.impact && <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Impact</CardTitle></CardHeader><CardContent className="text-sm">{ex.impact}</CardContent></Card>}
            {ex.geography && <div className="text-xs text-muted-foreground">Geography: <span className="font-medium text-gray-800">{ex.geography}</span></div>}
            <Button variant="outline" size="sm" onClick={() => onNavigate('climate-risk', `climate-${m[1]}`)}><ArrowLeft className="h-3 w-3 mr-1" />Back to {cat.category || cat.name}</Button>
          </div>
        );
      }
    }
  } else if (entityType === 'climate-statement') {
    title = 'Climate Risk Statement';
    subtitle = `${companyName} — climate risk position`;
    const cats = riskData.climateRiskCategories || [];
    body = (
      <div className="space-y-3">
        <Card><CardContent className="pt-4 text-sm text-gray-700">
          {companyName} considers climate change a material driver of long-term financial risk across underwriting, investments, and operations. The framework integrates physical risks, transition risks, and liability risks into the Three Lines of Defense and the ORSA process.
        </CardContent></Card>
        {cats.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold text-muted-foreground mb-2">{cats.length} climate risk categories tracked</h4>
            <div className="space-y-2">
              {cats.map((c: any, i: number) => (
                <button key={i} onClick={() => onNavigate('climate-risk', `climate-${i}`)} className="w-full text-left p-3 border rounded hover:shadow-sm flex items-center justify-between" data-testid={`drill-climate-${i}`}>
                  <span className="text-sm font-medium">{c.category || c.name}</span>
                  <ChevronRight size={14} className="text-muted-foreground" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  } else if (entityType === 'alerts') {
    title = 'AI Risk Alerts';
    subtitle = `${aiAlerts.length} active`;
    body = aiAlerts.length === 0 ? (
      <Card><CardContent className="py-8 text-center text-muted-foreground">No active alerts</CardContent></Card>
    ) : (
      <div className="space-y-2">
        {aiAlerts.map((a: any) => (
          <button key={a.id} onClick={() => onNavigate('risk-alert', a.id)} className="w-full text-left p-3 border rounded hover:shadow-sm" data-testid={`drill-alert-${a.id}`}>
            <div className="flex justify-between items-start">
              <span className="font-medium text-sm">{a.title}</span>
              <Badge className={sevColor(a.severity)} variant="outline">{a.severity}</Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{a.description}</p>
          </button>
        ))}
      </div>
    );
  }

  if (!body) {
    body = (
      <div className="py-12 text-center text-muted-foreground text-sm">
        No additional detail available for this item.
      </div>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 0.5 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black z-[55]" onClick={onClose} />
          <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 300 }} className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-white shadow-2xl z-[60] overflow-y-auto" data-testid={`drilldown-${entityType}`}>
            <p className="border-b border-amber-200 bg-amber-50 p-3 text-sm" data-testid="registry-provenance">Legacy drill-down / illustrative scenario. Static metrics and examples are simulation content, not live reported results for the selected company; verify separately against cited records.</p>
            <div className="sticky top-0 bg-white border-b z-10 px-4 py-3 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 flex-1 min-w-0">
                {onBack && (
                  <Button variant="ghost" size="icon" onClick={onBack} className="h-8 w-8 shrink-0" aria-label="Go back" data-testid="drilldown-back">
                    <ArrowLeft size={18} />
                  </Button>
                )}
                <div className="flex-1 min-w-0">
                  <Badge variant="outline" className="mb-1 text-[10px] uppercase">{entityType.replace(/-/g, ' ')}</Badge>
                  <h2 className="text-lg font-bold truncate" data-testid="drilldown-title">{title}</h2>
                  {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close drawer">
                <X size={20} />
              </Button>
            </div>
            <div className="p-4">{body}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
