import { useState, useEffect, useRef, useMemo } from "react";
import { tenantFetch } from "@/lib/queryClient";
import { useEnrichedProjects } from "@/hooks/useProjects";
import { motion } from "framer-motion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation, useSearch } from "wouter";
import { RouteBreadcrumb } from '@/components/RouteBreadcrumb';
import { toast } from "sonner";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AIChat } from "@/components/AIChat";
import type { AgentCascadeIds } from "@/hooks/useAIChat";
import { AutonomyBadge } from "@/components/AutonomyBadge";
import { useCompanyConfig } from "@/lib/company-config-context";
import { useCapabilities } from "@/hooks/use-capabilities";
import {
  Brain,
  MessageSquare,
  AlertTriangle,
  Users,
  Send,
  Bot,
  User,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  Zap,
  Shield,
  TrendingUp,
  Activity,
  ChevronRight,
  Sparkles,
  Play,
  Pause,
  RotateCcw,
  ArrowLeft,
  Target,
  FileCheck,
  Leaf
} from "lucide-react";

const NEE = {
  blue: "var(--color-brand-primary)",
  teal: "var(--color-brand-secondary)",
  red: "var(--color-brand-accent)",
  yellow: "var(--color-util-gold)",
  grey: "var(--color-neutral-grey500)",
};

interface RiskIntervention {
  id: string;
  type: 'dependency' | 'budget' | 'timeline' | 'resource' | 'quality';
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  description: string;
  projectId: string;
  projectName: string;
  confidence: number | null;
  suggestedAction: string;
  impact: string;
  timestamp: Date;
  status: 'pending' | 'approved' | 'dismissed' | 'executing' | 'modeled';
  agentSource: string;
  isAutonomous: boolean;
  selfApproved: boolean;
  triggerSource: 'metric_breach' | 'agent_detection' | 'agent_escalation' | 'manual' | 'modeled_planning';
  escalatedFromAgentId?: string;
  approvedBy?: string;
}

function isModeledPrompt(i: Pick<RiskIntervention, 'status' | 'triggerSource'>): boolean {
  return i.status === 'modeled' || i.triggerSource === 'modeled_planning';
}

interface AgentMessage {
  id: string;
  agent: string;
  agentColor: string;
  message: string;
  type: 'analysis' | 'recommendation' | 'question' | 'agreement' | 'action';
}

async function fetchInterventions(): Promise<RiskIntervention[]> {
  const response = await tenantFetch('/api/interventions');
  if (!response.ok) throw new Error('Failed to fetch interventions');
  const data = await response.json();
  if (!data.interventions) return [];
  return data.interventions.map((i: any) => {
    let confidence: number | null = i.triggerSource === 'modeled_planning' ? null : 75;
    if (confidence !== null && i.confidence) {
      const parsed = parseFloat(i.confidence);
      confidence = parsed <= 1 ? Math.round(parsed * 100) : parsed;
    }
    return {
      id: i.id,
      type: i.type || 'dependency',
      severity: i.severity || 'medium',
      title: i.title,
      description: i.description,
      projectId: i.projectId,
      projectName: i.projectName || 'Unknown Project',
      confidence,
      suggestedAction: i.suggestedAction,
      impact: i.impact || '',
      timestamp: new Date(i.createdAt),
      status: i.status || 'pending',
      agentSource: i.agentSource || 'System',
      isAutonomous: i.isAutonomous === 'true' || i.isAutonomous === true || i.title?.includes('[AUTONOMOUS]') || i.title?.includes('[AGENT'),
      selfApproved: i.selfApproved === 'true' || i.selfApproved === true || i.title?.includes('[Agent Self Approved]'),
      triggerSource: i.triggerSource || 'manual',
      escalatedFromAgentId: i.escalatedFromAgentId,
      approvedBy: i.approvedBy
    };
  });
}

const AGENT_COLORS: Record<string, string> = {
  'finops': 'bg-blue-500',
  'governance': 'bg-purple-500',
  'integrated-management': 'bg-green-500',
  'tmo': 'bg-orange-500',
  'ocm': 'bg-pink-500',
  'okr': 'bg-indigo-500',
  'planning': 'bg-cyan-500',
  'observability': 'bg-cyan-500',
  'pm-chat': 'bg-indigo-500',
  'autonomous-risk': 'bg-red-500',
  'multi-agent': 'bg-amber-500'
};

function getAgentColor(agentId: string): string {
  return AGENT_COLORS[agentId] || 'bg-blue-500';
}

interface AgentActivity {
  id: string;
  eventType: 'detection' | 'escalation' | 'autonomous_action' | 'agent_to_agent' | 'approval_executed';
  primaryAgentId: string;
  primaryAgentName: string;
  secondaryAgentId?: string;
  secondaryAgentName?: string;
  interventionId?: string;
  summary: string;
  details?: string;
  createdAt: Date;
}

async function fetchAgentActivity(): Promise<AgentActivity[]> {
  const response = await tenantFetch('/api/agent-activity?limit=50');
  if (!response.ok) return [];
  const data = await response.json();
  return (data.activities || []).map((a: any) => ({
    ...a,
    createdAt: new Date(a.createdAt)
  }));
}

async function fetchDiscussions(): Promise<AgentMessage[]> {
  const response = await tenantFetch('/api/agent-discussions');
  if (!response.ok) throw new Error('Failed to fetch discussions');
  const data = await response.json();
  if (!data.discussions || data.discussions.length === 0) return [];
  const latestDiscussion = data.discussions[0];
  const messagesResponse = await tenantFetch(`/api/agent-discussions/${latestDiscussion.id}/messages`);
  if (!messagesResponse.ok) return [];
  const messagesData = await messagesResponse.json();
  return (messagesData.messages || []).map((m: any) => ({
    id: m.id,
    agent: m.agentName,
    agentColor: getAgentColor(m.agentId || 'finops'),
    message: m.content,
    type: m.messageType || 'analysis'
  }));
}

// Project list will be populated from database via useEnrichedProjects hook

/**
 * 30-day rollup of intervention routing — surfaces the existing HITL/HOOTL
 * decisions baked into reactiveMetricMonitor / agent cascade so leadership
 * can see at a glance how often agents acted on their own vs. needed humans.
 * Read-only: clicking a tile filters the list below; no decision logic is
 * affected.
 */
interface AgentRosterEntry {
  id: string;
  name: string;
  focus: string;
  initials: string;
}

const AGENT_ROSTER_ENTRIES: AgentRosterEntry[] = [
  { id: 'tmo',           name: 'TMO Agent',            focus: 'Portfolio velocity and milestone tracking',     initials: 'TM' },
  { id: 'pmo',           name: 'PMO Agent',            focus: 'Program governance, gating, status reporting',  initials: 'PM' },
  { id: 'vro',           name: 'VRO Agent',            focus: 'Value realization, benefit tracking, ROI',      initials: 'VR' },
  { id: 'finops',        name: 'FinOps Agent',         focus: 'Run-cost, unit economics, savings realization', initials: 'FO' },
  { id: 'quality',       name: 'Quality Agent',        focus: 'Test coverage, defect leakage, release quality',initials: 'QA' },
  { id: 'risk',          name: 'Risk Agent',           focus: 'Risk register, mitigation, exposure scoring',   initials: 'RK' },
  { id: 'governance',    name: 'Governance Agent',     focus: 'Policy, SOPs, regulatory exposure',             initials: 'GV' },
  { id: 'planning',      name: 'Planning Agent',       focus: 'PI planning, dependencies, capacity',           initials: 'PL' },
  { id: 'ocm',           name: 'OCM Agent',            focus: 'Adoption, sentiment, change readiness',         initials: 'OC' },
  { id: 'okr',           name: 'OKR Agent',            focus: 'Objectives, key results, alignment',            initials: 'OK' },
  { id: 'observability', name: 'Observability Agent',  focus: 'AIOps, incident triage, blast radius, DORA',    initials: 'OB' },
];

function AgentRoster() {
  return (
    <div className="mb-6" data-testid="agent-roster">
      <div className="flex items-center gap-2 mb-2">
        <Users className="h-4 w-4 text-slate-500" />
        <h3 className="text-sm font-semibold text-slate-700">Active Agent Roster</h3>
        <Badge variant="outline" className="text-[10px]">{AGENT_ROSTER_ENTRIES.length} agents</Badge>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11 gap-2">
        {AGENT_ROSTER_ENTRIES.map((a) => (
          <div
            key={a.id}
            className="flex items-start gap-2 p-2 rounded-md border bg-white"
            data-testid={`roster-agent-${a.id}`}
          >
            <div className={`h-8 w-8 rounded-full ${getAgentColor(a.id)} text-white flex items-center justify-center text-[11px] font-semibold flex-shrink-0`}>
              {a.initials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-800 truncate" data-testid={`roster-agent-name-${a.id}`}>{a.name}</div>
              <div className="text-[10px] text-slate-500 leading-tight">{a.focus}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AutonomyRollupStrip({
  interventions,
  autonomyMode,
  onSelectAutoApproved,
  onSelectHumanApproved,
  onSelectDismissed,
  onSelectPending,
}: {
  interventions: RiskIntervention[];
  autonomyMode: 'off' | 'hitl' | 'hootl' | 'auto';
  onSelectAutoApproved: () => void;
  onSelectHumanApproved: () => void;
  onSelectDismissed: () => void;
  onSelectPending: () => void;
}) {
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const last30 = interventions.filter((i) => {
    const ts: Date | string | number = i.timestamp;
    const t = ts instanceof Date ? ts.getTime() : new Date(ts).getTime();
    return !isNaN(t) && t >= cutoff;
  });
  const autoApproved = last30.filter((i) => i.selfApproved).length;
  const humanApproved = last30.filter((i) => i.status === 'approved' && !i.selfApproved).length;
  const dismissed = last30.filter((i) => i.status === 'dismissed').length;
  const pending = last30.filter((i) => i.status === 'pending' && !isModeledPrompt(i)).length;
  const total = last30.length;
  const autoPct = total > 0 ? Math.round((autoApproved / total) * 100) : 0;

  const tiles: Array<{ key: string; label: string; sub: string; value: number; cls: string; testId: string; onClick: () => void }> = [
    {
      key: 'auto',
      label: 'Agent self-approved',
      sub: total > 0 ? `${autoPct}% of last 30 days` : 'no activity',
      value: autoApproved,
      cls: 'bg-emerald-50 border-emerald-300 hover:bg-emerald-100 text-emerald-900',
      testId: 'rollup-auto-approved',
      onClick: onSelectAutoApproved,
    },
    {
      key: 'human-approved',
      label: 'Human approved',
      sub: 'after agent recommendation',
      value: humanApproved,
      cls: 'bg-green-50 border-green-300 hover:bg-green-100 text-green-900',
      testId: 'rollup-human-approved',
      onClick: onSelectHumanApproved,
    },
    {
      key: 'dismissed',
      label: 'Human dismissed',
      sub: 'agent overruled',
      value: dismissed,
      cls: 'bg-gray-50 border-gray-300 hover:bg-gray-100 text-gray-900',
      testId: 'rollup-dismissed',
      onClick: onSelectDismissed,
    },
    {
      key: 'pending',
      label: 'Awaiting decision',
      sub: 'open right now',
      value: pending,
      cls: 'bg-amber-50 border-amber-300 hover:bg-amber-100 text-amber-900',
      testId: 'rollup-pending',
      onClick: onSelectPending,
    },
  ];

  return (
    <div className="mb-4" data-testid="autonomy-rollup-strip">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-gray-700">
          Autonomy rollup · last 30 days
          <span className="ml-2 text-xs font-normal text-gray-500" data-testid="rollup-mode-label">
            tenant mode: <span className="font-medium uppercase">{autonomyMode}</span>
          </span>
        </h3>
        <span className="text-xs text-gray-500">{total} interventions</span>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {tiles.map((t) => (
          <button
            type="button"
            key={t.key}
            onClick={t.onClick}
            data-testid={t.testId}
            className={`text-left p-3 rounded-lg border transition-colors ${t.cls}`}
          >
            <div className="text-2xl font-bold leading-none">{t.value}</div>
            <div className="text-xs font-medium mt-1">{t.label}</div>
            <div className="text-[11px] opacity-75 mt-0.5">{t.sub}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function AgentCommandCenterPage() {
  const { canEdit } = useCapabilities();
  const [, setLocation] = useLocation();
  const searchString = useSearch();
  const queryClient = useQueryClient();
  const { autonomyMode } = useCompanyConfig();
  const [activeTab, setActiveTab] = useState("interventions");
  const [selectedProject, setSelectedProject] = useState("all");
  const handleAgentCascade = (cascade: AgentCascadeIds, _convId: number | null) => {
    queryClient.invalidateQueries({ queryKey: ['interventions'] });
    queryClient.invalidateQueries({ queryKey: ['discussions'] });
    toast.success(`Created intervention #${cascade.interventionId.slice(0, 8)} and discussion`);
  };
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const highlightRef = useRef<HTMLDivElement>(null);
  
  // Fetch projects from database
  const { data: dbProjects = [] } = useEnrichedProjects();
  
  // Build project dropdown list from database
  const projects = useMemo(() => {
    const projectList = [{ id: 'all', name: 'All Projects' }];
    dbProjects.slice(0, 10).forEach(p => {
      projectList.push({ id: p.id, name: p.name });
    });
    return projectList;
  }, [dbProjects]);

  // Handle deep-linking from URL query params
  useEffect(() => {
    const params = new URLSearchParams(searchString);
    const highlightParam = params.get('highlight');
    if (highlightParam) {
      setHighlightedId(highlightParam);
      setActiveTab('interventions');
      // Clear highlight after 5 seconds
      const timer = setTimeout(() => setHighlightedId(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [searchString]);

  const { data: interventions = [], isLoading: isLoadingInterventions, error: interventionsError } = useQuery({
    queryKey: ['interventions'],
    queryFn: fetchInterventions,
    refetchInterval: 5000
  });

  const { data: discussionMessages = [], isLoading: isLoadingDiscussions } = useQuery({
    queryKey: ['discussions'],
    queryFn: fetchDiscussions,
    refetchInterval: 5000
  });

  const { data: agentActivities = [], isLoading: isLoadingActivities } = useQuery({
    queryKey: ['agent-activity'],
    queryFn: fetchAgentActivity,
    refetchInterval: 3000
  });

  // Scroll to highlighted intervention (runs after data loads)
  useEffect(() => {
    if (highlightedId && interventions.length > 0) {
      // Small delay to ensure DOM is rendered
      const timer = setTimeout(() => {
        if (highlightRef.current) {
          highlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [highlightedId, interventions]);

  const handleApproveIntervention = async (id: string) => {
    if (!canEdit) return;
    setProcessingId(id);
    const intervention = interventions.find(i => i.id === id);
    
    try {
      const response = await tenantFetch('/api/interventions/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interventionId: id, userId: 'current-user' })
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Failed with status ${response.status}`);
      }
      
      queryClient.invalidateQueries({ queryKey: ['interventions'] });
      toast.success(`Intervention approved`, {
        description: `${intervention?.agentSource} executing: ${intervention?.suggestedAction.substring(0, 50)}...`
      });
    } catch (error: any) {
      toast.error('Failed to approve intervention', {
        description: error.message || 'Please try again'
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleDismissIntervention = async (id: string) => {
    if (!canEdit) return;
    try {
      const response = await tenantFetch('/api/interventions/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interventionId: id, userId: 'current-user' })
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Failed with status ${response.status}`);
      }
      
      queryClient.invalidateQueries({ queryKey: ['interventions'] });
      toast.info(`Intervention dismissed`);
    } catch (error: any) {
      toast.error('Failed to dismiss intervention', {
        description: error.message || 'Please try again'
      });
    }
  };

  const handleRefreshDiscussions = () => {
    queryClient.invalidateQueries({ queryKey: ['discussions'] });
    toast.info('Refreshing discussions...');
  };

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'dismissed' | 'modeled'>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'high' | 'medium'>('all');
  // Distinguishes "agent self-approved" from "human approved" inside the
  // status='approved' bucket. Driven by the rollup strip click-throughs.
  const [autonomyFilter, setAutonomyFilter] = useState<'all' | 'self-approved' | 'human-approved'>('all');
  
  const actionInterventions = interventions.filter(i => i.status !== 'modeled');
  const pendingInterventions = actionInterventions.filter(i => i.status === 'pending' && !isModeledPrompt(i));
  const approvedCount = actionInterventions.filter(i => i.status === 'approved').length;
  const criticalCount = actionInterventions.filter(i => !isModeledPrompt(i) && i.severity === 'critical').length;
  const highCount = actionInterventions.filter(i => !isModeledPrompt(i) && i.severity === 'high').length;
  const mediumCount = actionInterventions.filter(i => !isModeledPrompt(i) && i.severity === 'medium').length;
  const lowCount = actionInterventions.filter(i => !isModeledPrompt(i) && i.severity === 'low').length;
  
  const isSelfApproved = (i: any) =>
    i?.selfApproved === true || i?.selfApproved === 'true';
  const filteredInterventions = interventions
    .filter(i => selectedProject === 'all' || i.projectId === selectedProject)
    .filter(i => statusFilter === 'all' || i.status === statusFilter)
    .filter(i => severityFilter === 'all' || i.severity === severityFilter)
    .filter(i => {
      if (autonomyFilter === 'all') return true;
      if (autonomyFilter === 'self-approved') return isSelfApproved(i);
      if (autonomyFilter === 'human-approved') return i.status === 'approved' && !isSelfApproved(i);
      return true;
    })
    .sort((a, b) => {
      const statusOrder: Record<string, number> = { pending: 0, executing: 1, approved: 2, dismissed: 3, modeled: 4 };
      const severityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
      const statusDiff = (statusOrder[a.status] || 9) - (statusOrder[b.status] || 9);
      if (statusDiff !== 0) return statusDiff;
      const severityDiff = (severityOrder[a.severity] || 9) - (severityOrder[b.severity] || 9);
      if (severityDiff !== 0) return severityDiff;
      return b.timestamp.getTime() - a.timestamp.getTime();
    });

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-500 text-white';
      case 'high': return 'bg-orange-500 text-white';
      case 'medium': return 'bg-yellow-500 text-black';
      default: return 'bg-gray-500 text-white';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'dependency': return <Activity className="h-4 w-4" />;
      case 'budget': return <TrendingUp className="h-4 w-4" />;
      case 'timeline': return <Clock className="h-4 w-4" />;
      case 'resource': return <Users className="h-4 w-4" />;
      case 'quality': return <Shield className="h-4 w-4" />;
      default: return <AlertTriangle className="h-4 w-4" />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <RouteBreadcrumb />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => setLocation('/dashboard')}
              data-testid="button-back-dashboard"
              aria-label="Go back to dashboard"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="h-12 w-12 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 flex items-center justify-center shadow-lg">
              <Brain className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900" data-testid="text-page-title">
                Agent Command Center
              </h1>
              <p className="text-gray-500">Unified AI orchestration for autonomous portfolio management</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <Select value={selectedProject} onValueChange={setSelectedProject}>
              <SelectTrigger className="w-[280px]" data-testid="select-project-filter">
                <SelectValue placeholder="Filter by project" />
              </SelectTrigger>
              <SelectContent>
                {projects.map(p => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            
            <Badge className="bg-green-100 text-green-800 px-3 py-1.5" data-testid="badge-agents-active">
              <Zap className="h-3 w-3 mr-1" />
              7 Agents Active
            </Badge>
            {approvedCount > 0 && (
              <Badge className="bg-blue-100 text-blue-800 px-3 py-1.5" data-testid="badge-approved-count">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                {approvedCount} Approved
              </Badge>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 mb-8">
          <Card 
            className={`bg-gradient-to-br from-red-500 to-red-600 text-white cursor-pointer transition-all hover:scale-105 hover:shadow-lg ${severityFilter === 'critical' ? 'ring-4 ring-white ring-opacity-50' : ''}`}
            onClick={() => { setSeverityFilter(severityFilter === 'critical' ? 'all' : 'critical'); setStatusFilter('pending'); setActiveTab('interventions'); }}
            data-testid="card-critical-alerts"
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-red-100 text-sm">Critical Alerts</p>
                  <p className="text-2xl font-bold">{criticalCount}</p>
                </div>
                <AlertTriangle className="h-8 w-8 text-red-200" />
              </div>
              <p className="text-xs text-red-200 mt-2">Click to filter</p>
            </CardContent>
          </Card>
          <Card 
            className={`bg-gradient-to-br from-orange-500 to-orange-600 text-white cursor-pointer transition-all hover:scale-105 hover:shadow-lg ${severityFilter === 'high' ? 'ring-4 ring-white ring-opacity-50' : ''}`}
            onClick={() => { setSeverityFilter(severityFilter === 'high' ? 'all' : 'high'); setStatusFilter('pending'); setActiveTab('interventions'); }}
            data-testid="card-high-priority"
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-orange-100 text-sm">High Priority</p>
                  <p className="text-2xl font-bold">{highCount}</p>
                </div>
                <Shield className="h-8 w-8 text-orange-200" />
              </div>
              <p className="text-xs text-orange-200 mt-2">Click to filter</p>
            </CardContent>
          </Card>
          <Card 
            className={`bg-gradient-to-br from-blue-500 to-blue-600 text-white cursor-pointer transition-all hover:scale-105 hover:shadow-lg ${statusFilter === 'approved' ? 'ring-4 ring-white ring-opacity-50' : ''}`}
            onClick={() => { setStatusFilter(statusFilter === 'approved' ? 'all' : 'approved'); setSeverityFilter('all'); setActiveTab('interventions'); }}
            data-testid="card-agent-actions"
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-100 text-sm">Agent Actions</p>
                  <p className="text-2xl font-bold">{approvedCount}</p>
                </div>
                <Bot className="h-8 w-8 text-blue-200" />
              </div>
              <p className="text-xs text-blue-200 mt-2">Click to view approved</p>
            </CardContent>
          </Card>
          <Card 
            className="bg-gradient-to-br from-green-500 to-green-600 text-white cursor-pointer transition-all hover:scale-105 hover:shadow-lg"
            onClick={() => setActiveTab('discussion')}
            data-testid="card-discussions"
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-green-100 text-sm">Discussions</p>
                  <p className="text-2xl font-bold">{discussionMessages.length}</p>
                </div>
                <MessageSquare className="h-8 w-8 text-green-200" />
              </div>
              <p className="text-xs text-green-200 mt-2">Click to view</p>
            </CardContent>
          </Card>
        </div>
        
        <AutonomyRollupStrip
          interventions={interventions}
          autonomyMode={autonomyMode}
          onSelectAutoApproved={() => { setStatusFilter('all'); setAutonomyFilter('self-approved'); setSeverityFilter('all'); setActiveTab('interventions'); }}
          onSelectHumanApproved={() => { setStatusFilter('approved'); setAutonomyFilter('human-approved'); setSeverityFilter('all'); setActiveTab('interventions'); }}
          onSelectDismissed={() => { setStatusFilter('dismissed'); setAutonomyFilter('all'); setSeverityFilter('all'); setActiveTab('interventions'); }}
          onSelectPending={() => { setStatusFilter('pending'); setAutonomyFilter('all'); setSeverityFilter('all'); setActiveTab('interventions'); }}
        />

        {(statusFilter !== 'all' || severityFilter !== 'all' || autonomyFilter !== 'all') && (
          <div className="flex items-center gap-2 mb-4" data-testid="active-filters-strip">
            <span className="text-sm text-gray-600">Currently showing:</span>
            {severityFilter !== 'all' && (
              <Badge variant="outline" className="capitalize">{severityFilter} severity</Badge>
            )}
            {statusFilter !== 'all' && (
              <Badge variant="outline" className="capitalize">{statusFilter} items</Badge>
            )}
            {autonomyFilter !== 'all' && (
              <Badge variant="outline" className="capitalize" data-testid="active-filter-autonomy">
                {autonomyFilter === 'self-approved' ? 'Agent self-approved' : 'Human approved'}
              </Badge>
            )}
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => { setStatusFilter('all'); setSeverityFilter('all'); setAutonomyFilter('all'); }}
              className="text-xs"
            >
              ← Show All
            </Button>
          </div>
        )}

        <AgentRoster />

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4 mb-6">
            <TabsTrigger value="interventions" className="flex items-center gap-2 py-3" data-testid="tab-interventions">
              <Sparkles className="h-4 w-4" />
              Agent Actions
              {pendingInterventions.length > 0 && (
                <Badge className="bg-purple-500 text-white text-xs ml-1">{pendingInterventions.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="activity" className="flex items-center gap-2 py-3" data-testid="tab-activity">
              <Activity className="h-4 w-4" />
              Live Activity
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
              </span>
            </TabsTrigger>
            <TabsTrigger value="discussion" className="flex items-center gap-2 py-3" data-testid="tab-discussion">
              <Users className="h-4 w-4" />
              Multi-Agent Discussion
            </TabsTrigger>
            <TabsTrigger value="chat" className="flex items-center gap-2 py-3" data-testid="tab-chat">
              <MessageSquare className="h-4 w-4" />
              Ask PM Assistant
            </TabsTrigger>
          </TabsList>

          <TabsContent value="interventions">
            <Card>
              <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-purple-600" />
                    Agent recommendations and decisions
                </CardTitle>
                <CardDescription>Review observed interventions and clearly labeled modeled planning prompts.</CardDescription>
                
                {/* Quick Filter Buttons */}
                <div className="flex flex-wrap gap-2 mt-4">
                  <Button 
                    variant={statusFilter === 'all' && autonomyFilter === 'all' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => { setStatusFilter('all'); setSeverityFilter('all'); setAutonomyFilter('all'); }}
                    className={statusFilter === 'all' && autonomyFilter === 'all' ? 'bg-purple-600 hover:bg-purple-700' : ''}
                  >
                    All Records ({interventions.length})
                  </Button>
                  <Button 
                    variant={statusFilter === 'pending' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => { setStatusFilter('pending'); setSeverityFilter('all'); setAutonomyFilter('all'); }}
                    className={statusFilter === 'pending' ? 'bg-red-600 hover:bg-red-700' : 'border-red-300 text-red-700 hover:bg-red-50'}
                  >
                    <AlertTriangle className="h-4 w-4 mr-1" />
                    Needs Decision ({pendingInterventions.length})
                  </Button>
                  <Button 
                    variant={statusFilter === 'approved' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => { setStatusFilter('approved'); setSeverityFilter('all'); setAutonomyFilter('all'); }}
                    className={statusFilter === 'approved' ? 'bg-green-600 hover:bg-green-700' : 'border-green-300 text-green-700 hover:bg-green-50'}
                  >
                    <CheckCircle2 className="h-4 w-4 mr-1" />
                    Completed ({interventions.filter(i => i.status === 'approved').length})
                  </Button>
                  <Button 
                    variant={statusFilter === 'dismissed' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => { setStatusFilter('dismissed'); setSeverityFilter('all'); setAutonomyFilter('all'); }}
                    className={statusFilter === 'dismissed' ? 'bg-gray-600 hover:bg-gray-700' : ''}
                  >
                    Dismissed ({interventions.filter(i => i.status === 'dismissed').length})
                  </Button>
                  <Button
                    variant={statusFilter === 'modeled' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => { setStatusFilter('modeled'); setSeverityFilter('all'); setAutonomyFilter('all'); }}
                    className={statusFilter === 'modeled' ? 'bg-slate-700 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}
                  >
                    Modeled Prompts ({interventions.filter(i => i.status === 'modeled').length})
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {isLoadingInterventions ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-purple-600" />
                    <span className="ml-2 text-gray-600">Loading interventions...</span>
                  </div>
                ) : interventionsError ? (
                  <div className="text-center py-12 text-red-500" data-testid="interventions-error">
                    <AlertTriangle className="h-16 w-16 mx-auto mb-4" />
                    <p className="font-medium text-lg">Failed to load interventions</p>
                    <p className="text-sm">Please try refreshing the page</p>
                  </div>
                ) : filteredInterventions.length === 0 ? (
                  <div className="text-center py-12 text-gray-500" data-testid="no-interventions">
                    <CheckCircle2 className="h-16 w-16 mx-auto mb-4 text-green-500" />
                    <p className="font-medium text-lg">
                      {statusFilter !== 'all' || severityFilter !== 'all' 
                        ? 'No actions match your filters' 
                        : 'No pending actions'}
                    </p>
                    <p className="text-sm">
                      {statusFilter !== 'all' || severityFilter !== 'all' 
                        ? 'Try adjusting your filter criteria' 
                        : 'Agents are working smoothly in the background'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredInterventions.map((intervention) => (
                      <motion.div
                        key={intervention.id}
                        ref={highlightedId === intervention.id ? highlightRef : undefined}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ 
                          opacity: 1, 
                          y: 0,
                          scale: highlightedId === intervention.id ? [1, 1.02, 1] : 1,
                          boxShadow: highlightedId === intervention.id 
                            ? ['0 0 0 0 rgba(99, 102, 241, 0)', '0 0 0 4px rgba(99, 102, 241, 0.4)', '0 0 0 0 rgba(99, 102, 241, 0)']
                            : '0 1px 2px rgba(0, 0, 0, 0.05)'
                        }}
                        transition={{ 
                          duration: highlightedId === intervention.id ? 1.5 : 0.3,
                          repeat: highlightedId === intervention.id ? 2 : 0
                        }}
                        className={`border rounded-xl p-5 bg-white shadow-sm hover:shadow-md transition-shadow ${
                          highlightedId === intervention.id ? 'ring-2 ring-indigo-500 ring-offset-2' : ''
                        }`}
                        data-testid={`intervention-${intervention.id}`}
                      >
                        <div className="flex items-start gap-4">
                          <div className={`p-3 rounded-full ${isModeledPrompt(intervention)
                            ? 'bg-slate-100 text-slate-700'
                            : getSeverityColor(intervention.severity)}`}>
                            {getTypeIcon(intervention.type)}
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2 flex-wrap">
                              <h4 className="font-semibold text-gray-900">{intervention.title.replace('[AUTONOMOUS] ', '').replace('[AGENT→AGENT] ', '').replace('[Agent Self Approved] ', '')}</h4>
                              <AutonomyBadge
                                intervention={{
                                  status: intervention.status,
                                  isAutonomous: intervention.isAutonomous,
                                  selfApproved: intervention.selfApproved,
                                  triggerSource: intervention.triggerSource,
                                  confidence: intervention.confidence,
                                  severity: intervention.severity,
                                  approvedBy: intervention.approvedBy,
                                  agentSource: intervention.agentSource,
                                }}
                                mode={autonomyMode}
                                size="md"
                                testId={`autonomy-badge-${intervention.id}`}
                              />
                              <Badge className={isModeledPrompt(intervention)
                                ? 'bg-slate-100 text-slate-700 border border-slate-300'
                                : getSeverityColor(intervention.severity)}>
                                {isModeledPrompt(intervention) ? `Modeled priority: ${intervention.severity}` : intervention.severity}
                              </Badge>
                            </div>
                            <p className="text-sm text-gray-600 mb-3">{intervention.description}</p>
                            <div className="flex items-center gap-2 text-xs text-gray-500 mb-3">
                              <Bot className="h-3 w-3" />
                              <span>Source: {intervention.agentSource}</span>
                              <span className="mx-2">•</span>
                              <span>{intervention.projectName}</span>
                              {intervention.selfApproved && intervention.approvedBy && (
                                <>
                                  <span className="mx-2">•</span>
                                  <span className="text-emerald-600 font-medium">Executed by: {intervention.approvedBy}</span>
                                </>
                              )}
                            </div>
                            
                            <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
                              <div className="flex items-center gap-2 mb-2">
                                <Sparkles className="h-4 w-4 text-purple-600" />
                                <span className="font-medium text-purple-800">Suggested action</span>
                              </div>
                              <p className="text-sm text-purple-700">{intervention.suggestedAction}</p>
                              <p className="text-xs text-purple-600 mt-2">Impact: {intervention.impact}</p>
                            </div>
                          </div>
                        </div>
                        
                        {intervention.status === 'pending' && !isModeledPrompt(intervention) && canEdit && (
                          <div className="flex items-center gap-3 mt-4 justify-end">
                            <Button
                              variant="outline"
                              onClick={() => handleDismissIntervention(intervention.id)}
                              disabled={processingId === intervention.id}
                              data-testid={`btn-dismiss-${intervention.id}`}
                            >
                              <XCircle className="h-4 w-4 mr-2" />
                              Dismiss
                            </Button>
                            <Button
                              className="bg-green-600 hover:bg-green-700"
                              onClick={() => handleApproveIntervention(intervention.id)}
                              disabled={processingId === intervention.id}
                              data-testid={`btn-approve-${intervention.id}`}
                            >
                              {processingId === intervention.id ? (
                                <>
                                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                  Executing...
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-4 w-4 mr-2" />
                                  Approve Action
                                </>
                              )}
                            </Button>
                          </div>
                        )}
                      </motion.div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="activity">
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader className="border-b border-gray-700">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-red-500"></div>
                      <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                      <div className="w-3 h-3 rounded-full bg-green-500"></div>
                    </div>
                    <CardTitle className="flex items-center gap-2 text-green-400 font-mono text-sm">
                      <Activity className="h-4 w-4" />
                      AGENT_ACTIVITY_STREAM
                      <span className="relative flex h-2 w-2 ml-1">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                      </span>
                    </CardTitle>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-500 font-mono">
                    <span className="text-green-400">{agentActivities.length}</span> events
                    <span className="mx-1">|</span>
                    <span>polling: 3s</span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {isLoadingActivities ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-green-400" />
                    <span className="ml-2 text-green-400 font-mono text-sm">Connecting to agent network...</span>
                  </div>
                ) : agentActivities.length === 0 ? (
                  <div className="text-center py-12 font-mono">
                    <Activity className="h-10 w-10 text-gray-600 mx-auto mb-3" />
                    <p className="text-gray-400 text-sm">No agent activity detected</p>
                    <p className="text-gray-600 text-xs mt-1">
                      Use Live Demo tab to trigger agent actions
                    </p>
                  </div>
                ) : (
                  <ScrollArea className="h-[550px]">
                    <div className="font-mono text-xs">
                      {agentActivities.map((activity, index) => {
                        const time = activity.createdAt.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
                        const msec = activity.createdAt.getMilliseconds().toString().padStart(3, '0');
                        
                        const eventColor = activity.eventType === 'detection' ? 'text-amber-400' :
                          activity.eventType === 'autonomous_action' ? 'text-green-400' :
                          activity.eventType === 'agent_to_agent' ? 'text-purple-400' :
                          'text-blue-400';
                        
                        const eventIcon = activity.eventType === 'detection' ? '🔍' :
                          activity.eventType === 'autonomous_action' ? '⚡' :
                          activity.eventType === 'agent_to_agent' ? '↔️' :
                          '🤖';
                        
                        const eventLabel = activity.eventType === 'detection' ? 'DETECT' :
                          activity.eventType === 'autonomous_action' ? 'ACTION' :
                          activity.eventType === 'agent_to_agent' ? 'A2A' :
                          'EVENT';

                        return (
                          <motion.div
                            key={activity.id}
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.02 }}
                            className="px-4 py-2 border-b border-gray-800 hover:bg-gray-800/50 transition-colors"
                          >
                            <div className="flex items-start gap-3">
                              <span className="text-gray-400 whitespace-nowrap">{time}.{msec}</span>
                              <span className={`${eventColor} font-bold w-16`}>[{eventLabel}]</span>
                              <div className="flex-1">
                                <span className="text-cyan-400">{activity.primaryAgentName}</span>
                                {activity.secondaryAgentName && (
                                  <>
                                    <span className="text-gray-500 mx-1">→</span>
                                    <span className="text-pink-400">{activity.secondaryAgentName}</span>
                                  </>
                                )}
                                <span className="text-gray-500 mx-2">:</span>
                                <span className="text-gray-300">{activity.summary}</span>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                      <div className="px-4 py-3 flex items-center gap-2 text-green-400">
                        <span className="animate-pulse">▋</span>
                        <span className="text-gray-500">Listening for agent activity...</span>
                      </div>
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="discussion">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-indigo-600" />
                      Multi-Agent Collaboration
                      <Badge variant="outline" className="text-indigo-600 border-indigo-300">Live</Badge>
                    </CardTitle>
                    <CardDescription>Agents deliberating on portfolio issues in real-time</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleRefreshDiscussions}
                      data-testid="btn-refresh-discussion"
                      aria-label="Refresh discussions"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {isLoadingDiscussions ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                    <span className="ml-2 text-gray-600">Loading discussions...</span>
                  </div>
                ) : discussionMessages.length === 0 ? (
                  <div className="text-center py-12 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                    <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <p className="font-medium text-gray-700 mb-2">No Active Discussions</p>
                    <p className="text-sm text-gray-500">Agent discussions will appear here when they collaborate on portfolio issues.</p>
                  </div>
                ) : (
                  <>
                    <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-lg p-4 border border-indigo-200 mb-6">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5 text-orange-500" />
                        <span className="font-semibold text-gray-900">Active Agent Discussion</span>
                        <Badge className="bg-orange-500 text-white">In Progress</Badge>
                      </div>
                      <p className="text-sm text-gray-600 mt-2">Agents deliberating on portfolio issues</p>
                    </div>

                    <ScrollArea className="h-[400px] pr-4">
                      <div className="space-y-4">
                        {discussionMessages.map((msg) => (
                          <motion.div
                            key={msg.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={`border-l-4 pl-4 py-3 rounded-r-lg bg-white shadow-sm`}
                            style={{ borderLeftColor: msg.agentColor?.includes('green') ? NEE.teal : 
                                                       msg.agentColor?.includes('blue') ? NEE.blue : 
                                                       msg.agentColor?.includes('purple') ? '#9333ea' :
                                                       msg.agentColor?.includes('orange') ? '#f97316' :
                                                       msg.agentColor?.includes('teal') ? '#14b8a6' : NEE.grey }}
                            data-testid={`discussion-msg-${msg.id}`}
                          >
                            <div className="flex items-center gap-2 mb-2">
                              <Badge variant="outline" className="text-xs">{msg.agent}</Badge>
                              <Badge variant="secondary" className="text-xs capitalize">{msg.type}</Badge>
                            </div>
                            <p className="text-sm text-gray-700">{msg.message}</p>
                          </motion.div>
                        ))}
                      </div>
                    </ScrollArea>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="chat">
            <Card className="h-[600px] flex flex-col">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bot className="h-5 w-5 text-purple-600" />
                  Ask PM Assistant
                  <Badge className="bg-purple-100 text-purple-800">AI Powered</Badge>
                </CardTitle>
                <CardDescription>Ask questions about your portfolio, projects, dependencies, and risks</CardDescription>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col overflow-hidden p-0">
                <AIChat
                  pageContext={{ pageType: 'portfolio' }}
                  loadHistory={activeTab === 'chat'}
                  onAgentCascade={handleAgentCascade}
                  suggestedQuestions={[
                    "Which projects have the highest risk exposure?",
                    "What are the critical dependencies blocking delivery?",
                    "Show me budget utilization across the portfolio",
                  ]}
                  emptyState={(
                    <div className="text-center py-12">
                      <Sparkles className="h-16 w-16 text-purple-300 mx-auto mb-4" />
                      <h3 className="font-semibold text-gray-800 mb-2">Welcome to Ask PM</h3>
                      <p className="text-sm text-gray-600 mb-6">
                        I have access to all 21 projects in your portfolio. Ask me anything!
                      </p>
                    </div>
                  )}
                  placeholder="Ask about projects, dependencies, risks..."
                  className="flex-1 flex flex-col overflow-hidden"
                  testIdPrefix="page-chat"
                />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
