import { getActiveCurrencySymbol } from '../lib/utils';
import { formatFiniteNumber } from "@/lib/formatters";
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { usePMOProjects, useVROPrograms, useRiskIssues, useBUPortfolios, useChallenges, type PMOProject, type VROProgram, type RiskIssue, type BUPortfolio, type AISignal, type ProactiveAction, type TrendPoint, type SAFeMetrics, type SAFePortfolioStage, type Challenge, type VROMetric } from '@/hooks/usePortfolioData';
import { type ProjectDependency } from "@/lib/projects";
import { useEnrichedProjects } from "@/hooks/useProjects";
import { 
  Building2, TrendingUp, AlertTriangle, CheckCircle, Clock, 
  DollarSign, Brain, Users, Target, Sparkles, Shield,
  ChevronDown, ChevronUp, Zap, AlertCircle, RotateCcw,
  Rocket, Search, ArrowUpRight, Activity, ExternalLink,
  FileText, ChevronRight, ChevronLeft, Play, MessageSquare, Layers,
  GitBranch, Calendar, BarChart3, Eye, X
} from "lucide-react";
import { LineChart, Line, ResponsiveContainer, Tooltip, AreaChart, Area, XAxis, YAxis, BarChart, Bar } from "recharts";
import { formatValueInMillions } from "@/lib/formatters";
import { formatRecordedBudget, normalizeProjectBudget } from "@shared/projectBudget";
import { getProjectStatus } from "@shared/projectStatus";
import { tenantFetch } from "@/lib/queryClient";

function cs() { return getActiveCurrencySymbol(); }


type DataMode = "VRO" | "PMO";

interface BUProgramsSectionProps {
  dataMode: DataMode;
  onDrillDown?: (type: string, id: string) => void;
}

const BU_COLORS: Record<string, string> = {
  "Motor Insurance": "var(--color-brand-primary)",
  "Non-Motor Insurance": "var(--color-brand-secondary)",
  "Health Insurance": "var(--color-util-cyan)",
  "Agency Network": "var(--color-util-purple)",
  "Distribution": "var(--color-neutral-grey700)"
};

const signalIcons: Record<AISignal["type"], React.ReactNode> = {
  warning: <AlertTriangle size={14} className="text-amber-500" />,
  opportunity: <Rocket size={14} className="text-green-500" />,
  insight: <Brain size={14} className="text-purple-500" />,
  prediction: <Sparkles size={14} className="text-blue-500" />
};

const actionTypeColors: Record<ProactiveAction["type"], string> = {
  mitigate: "var(--color-brand-accent)",
  accelerate: "var(--color-brand-secondary)",
  investigate: "var(--color-brand-primary)",
  escalate: "var(--color-semantic-warning-amber)"
};

const actionTypeIcons: Record<ProactiveAction["type"], React.ReactNode> = {
  mitigate: <Shield size={12} />,
  accelerate: <Rocket size={12} />,
  investigate: <Search size={12} />,
  escalate: <ArrowUpRight size={12} />
};

// ============================================================================
// VIEW FULL DETAILS BUTTON - Uses wouter navigation
// ============================================================================
function ViewFullDetailsButton({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const [, navigate] = useLocation();
  
  const handleClick = () => {
    onClose();
    navigate(`/project/${projectId}`);
  };
  
  return (
    <div className="flex items-center gap-2">
      <Button 
        variant="outline" 
        size="sm" 
        className="gap-1" 
        data-testid="button-view-full-details"
        onClick={handleClick}
      >
        <ExternalLink size={14} />
        View Full Details
      </Button>
      <Button variant="ghost" size="icon" onClick={onClose} data-testid="button-close-project-flyout" aria-label="Close project flyout">
        <X className="h-5 w-5" />
      </Button>
    </div>
  );
}

// ============================================================================
// PROJECT DETAIL MODAL - Full AI Briefing with SAFe 6.0 Metrics
// ============================================================================
function ProjectDetailModal({ 
  project, 
  program,
  open, 
  onClose,
  mode,
  onDrillDown
}: { 
  project?: PMOProject; 
  program?: VROProgram;
  open: boolean; 
  onClose: () => void;
  mode: DataMode;
  onDrillDown?: (type: string, id: string) => void;
}) {
  const [actionsTaken, setActionsTaken] = useState<string[]>([]);
  
  // Escape key handler - must be before any conditional returns
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [open, onClose]);
  
  const item = project || program;
  if (!item) return null;
  
  const isPMO = mode === "PMO" && project;
  const isVRO = mode === "VRO" && program;
  
  // Use actual SAFe metrics from project/program
  const safeData = (project || program)?.safe;
  const safeMetrics = {
    piNumber: safeData?.currentPI || "PI 24.4",
    velocity: safeData?.velocity || 45,
    predictability: safeData?.predictability || 82,
    flowEfficiency: safeData?.flowEfficiency || 68,
    wip: 4,
    leadTime: Math.round((100 - (safeData?.flowEfficiency || 68)) * 0.15 + 8)
  };

  const epicData = [
    { name: "Completed", value: Math.round((safeData?.epicProgress || 60) / 10) },
    { name: "In Progress", value: Math.round((100 - (safeData?.epicProgress || 60)) / 15) },
    { name: "Planned", value: 2 }
  ];

  // Use actual PI trend data from project/program
  const piTrendData = safeData?.piTrend?.map(t => ({
    pi: t.pi,
    planned: t.predictability + 3,
    actual: t.predictability
  })) || [
    { pi: "PI 24.1", planned: 85, actual: 82 },
    { pi: "PI 24.2", planned: 90, actual: 88 },
    { pi: "PI 24.3", planned: 88, actual: 91 },
    { pi: "PI 24.4", planned: 92, actual: 89 }
  ];
  
  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-50"
            onClick={onClose}
          />
          
          {/* Flyout Panel */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 h-full w-full max-w-5xl bg-white shadow-2xl z-50 flex flex-col"
            data-testid={`flyout-project-${item.id}`}
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b bg-gradient-to-r from-blue-50 to-transparent">
              <div className="space-y-2">
                <div className="flex items-center gap-3 flex-wrap">
                  <Badge 
                    className="text-white"
                    style={{ backgroundColor: BU_COLORS[item.bu] || "var(--color-brand-primary)" }}
                  >
                    {item.bu}
                  </Badge>
                  <Badge variant="outline" className={isPMO ? "border-gray-500 bg-gray-50" : "border-teal-500 text-teal-700 bg-teal-50"}>
                    {isPMO ? "DELIVERY VIEW" : "VALUE VIEW"}
                  </Badge>
                  <Badge variant="outline" className="border-blue-500 text-blue-700">
                    {safeMetrics.piNumber}
                  </Badge>
                </div>
                <h2 className="text-xl font-bold">{item.name}</h2>
                <p className="text-sm text-muted-foreground flex items-center gap-1">
                  <FileText size={12} />
                  Source: Consolidated Financial Report, Sustainability Section
                </p>
              </div>
              <ViewFullDetailsButton projectId={item.id} onClose={onClose} />
            </div>

            {/* Content */}
            <ScrollArea className="flex-1 p-6">
              <Tabs defaultValue="overview">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview" data-testid="tab-overview">Overview</TabsTrigger>
            <TabsTrigger value="safe" data-testid="tab-safe">SAFe Metrics</TabsTrigger>
            <TabsTrigger value="ai" data-testid="tab-ai">AI Briefing</TabsTrigger>
            <TabsTrigger value="actions" data-testid="tab-actions">Actions</TabsTrigger>
          </TabsList>
          
          {/* Overview Tab - UNIFIED: Shows both VRO and PMO metrics */}
          <TabsContent value="overview" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* VRO Value Metrics - Always Show */}
              <Card className="border-l-4 border-teal-500">
                <CardContent className="py-4">
                  <h4 className="font-semibold mb-3 flex items-center gap-2 text-teal-700">
                    <Target size={16} className="text-teal-600" /> Value Metrics
                  </h4>
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="text-center p-3 bg-teal-50 rounded-lg">
                      <p className="text-2xl font-bold text-teal-700">{program?.expectedROI || "Awaiting entry"}</p>
                      <p className="text-xs text-teal-600">Expected ROI</p>
                    </div>
                    <div className="text-center p-3 bg-green-50 rounded-lg">
                      <p className="text-2xl font-bold text-green-700">{formatValueInMillions(program?.valueRealized)}</p>
                      <p className="text-xs text-green-600">Value Realized</p>
                    </div>
                  </div>
                  {program?.keyOutcomes && (
                    <div className="space-y-3">
                      {program.keyOutcomes.slice(0, 2).map((outcome, i) => (
                        <div key={i}>
                          <div className="flex justify-between text-sm mb-1">
                            <span>{outcome.outcome}</span>
                            <span className="font-medium">{formatFiniteNumber(outcome.progress)} / {formatFiniteNumber(outcome.target)} {outcome.unit}</span>
                          </div>
                          <Progress value={(outcome.progress / outcome.target) * 100} className="h-2" />
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
              
              {/* PMO Delivery Metrics - Always Show */}
              <Card className="border-l-4 border-blue-500">
                <CardContent className="py-4">
                  <h4 className="font-semibold mb-3 flex items-center gap-2 text-blue-700">
                    <DollarSign size={16} className="text-blue-600" /> Delivery Metrics
                  </h4>
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-sm mb-1">
                        <span>Budget</span>
                        <span className={project && project.budget.spent != null && project.budget.total != null && project.budget.spent > project.budget.total ? "text-red-600 font-medium" : ""}>
                          {formatRecordedBudget(project?.budget.spent, project?.budget.unit)} / {formatRecordedBudget(project?.budget.total, project?.budget.unit)}
                        </span>
                      </div>
                      {project?.budget.spent != null && project?.budget.total != null && project.budget.total > 0 && <Progress value={Math.min((project.budget.spent / project.budget.total) * 100, 100)} className="h-2" />}
                    </div>
                    <div>
                      <div className="flex justify-between text-sm mb-1">
                        <span>Timeline</span>
                        <span>{project?.timeline.elapsed || 8} / {project?.timeline.total || 12} {project?.timeline.unit || "months"}</span>
                      </div>
                      <Progress value={project ? (project.timeline.elapsed / project.timeline.total) * 100 : 67} className="h-2" />
                    </div>
                    <div>
                      <div className="flex justify-between text-sm mb-1">
                        <span>Deliverables</span>
                        <span>{project?.deliverables.completed || 12} / {project?.deliverables.total || 18}</span>
                      </div>
                      <Progress value={project ? (project.deliverables.completed / project.deliverables.total) * 100 : 67} className="h-2" />
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t">
                    <p className="text-sm text-muted-foreground">Next Milestone:</p>
                    <p className="font-medium">{project?.nextMilestone || "Phase 2 UAT Complete"}</p>
                  </div>
                </CardContent>
              </Card>
            </div>
            
            {/* Trend Chart */}
            <Card>
              <CardContent className="py-4">
                <h4 className="font-semibold mb-3 flex items-center gap-2">
                  <Activity size={16} /> Progress Trend
                </h4>
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={(project || program)?.trendData}>
                      <defs>
                        <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#7c3aed" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip contentStyle={{ fontSize: 12 }} />
                      <Area type="monotone" dataKey="value" stroke="#7c3aed" fillOpacity={1} fill="url(#colorValue)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          
          {/* SAFe 6.0 Metrics Tab */}
          <TabsContent value="safe" className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Card className="bg-blue-50 border-blue-200">
                <CardContent className="py-3 text-center">
                  <p className="text-2xl font-bold text-blue-700">{safeMetrics.velocity}</p>
                  <p className="text-xs text-blue-600">Velocity (pts/sprint)</p>
                </CardContent>
              </Card>
              <Card className="bg-green-50 border-green-200">
                <CardContent className="py-3 text-center">
                  <p className="text-2xl font-bold text-green-700">{safeMetrics.predictability}%</p>
                  <p className="text-xs text-green-600">Predictability</p>
                </CardContent>
              </Card>
              <Card className="bg-purple-50 border-purple-200">
                <CardContent className="py-3 text-center">
                  <p className="text-2xl font-bold text-purple-700">{safeMetrics.flowEfficiency}%</p>
                  <p className="text-xs text-purple-600">Flow Efficiency</p>
                </CardContent>
              </Card>
              <Card className="bg-amber-50 border-amber-200">
                <CardContent className="py-3 text-center">
                  <p className="text-2xl font-bold text-amber-700">{safeMetrics.leadTime}d</p>
                  <p className="text-xs text-amber-600">Lead Time</p>
                </CardContent>
              </Card>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardContent className="py-4">
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <Layers size={16} /> EPICs Status
                  </h4>
                  <div className="space-y-2">
                    {epicData.map((epic, i) => (
                      <div key={i} className="flex items-center justify-between">
                        <span className="text-sm">{epic.name}</span>
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-2 bg-gray-100 rounded-full overflow-hidden">
                            <motion.div 
                              className="h-full rounded-full"
                              style={{ backgroundColor: i === 0 ? "var(--color-brand-secondary)" : i === 1 ? "var(--color-brand-primary)" : "#9ca3af" }}
                              initial={{ width: 0 }}
                              animate={{ width: `${(epic.value / 10) * 100}%` }}
                            />
                          </div>
                          <span className="text-sm font-medium w-6">{epic.value}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
              
              <Card>
                <CardContent className="py-4">
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <Calendar size={16} /> PI Predictability Trend
                  </h4>
                  <div className="h-32">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={piTrendData}>
                        <XAxis dataKey="pi" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} domain={[70, 100]} />
                        <Tooltip contentStyle={{ fontSize: 12 }} />
                        <Bar dataKey="planned" fill="#93c5fd" name="Planned" />
                        <Bar dataKey="actual" fill="var(--color-brand-primary)" name="Actual" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
            
            <Card>
              <CardContent className="py-4">
                <h4 className="font-semibold mb-3 flex items-center gap-2">
                  <GitBranch size={16} /> Current PI Objectives (OKRs)
                </h4>
                <div className="space-y-3">
                  {safeData?.okr && (
                    <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-sm">{safeData.okr.objective}</span>
                        <Badge className={safeData.okr.progress >= 70 ? "bg-green-600 text-white" : safeData.okr.progress >= 50 ? "bg-amber-500 text-white" : "bg-red-500 text-white"}>
                          {safeData.okr.progress >= 70 ? "On Track" : safeData.okr.progress >= 50 ? "At Risk" : "Behind"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mb-2">KR: {safeData.okr.keyResult}</p>
                      <Progress value={safeData.okr.progress} className="h-1.5" />
                      <p className="text-xs text-muted-foreground mt-1">{safeData.okr.progress}% complete</p>
                    </div>
                  )}
                  <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-sm">{safeData?.epicName || "EPIC Progress"}</span>
                      <Badge className="bg-blue-600 text-white">{safeData?.epicName || 'Epic'}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mb-2">EPIC Completion</p>
                    <Progress value={safeData?.epicProgress || 60} className="h-1.5" />
                    <p className="text-xs text-muted-foreground mt-1">{safeData?.epicProgress || 60}% complete</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          
          {/* AI Briefing Tab */}
          <TabsContent value="ai" className="space-y-4">
            <Card className="bg-gradient-to-br from-purple-50 to-blue-50 border-purple-200">
              <CardContent className="py-4">
                <h4 className="font-semibold mb-3 flex items-center gap-2 text-purple-700">
                  <Brain size={16} /> AI Intelligence Briefing
                </h4>
                
                {isVRO && program && (
                  <div className="space-y-3 mb-4">
                    <div className="p-3 bg-white/80 rounded-lg border border-purple-100">
                      <p className="text-xs font-medium text-purple-600 mb-1">AI INSIGHT</p>
                      <p className="text-sm">{program.aiInsight}</p>
                    </div>
                    <div className="p-3 bg-white/80 rounded-lg border border-blue-100">
                      <p className="text-xs font-medium text-blue-600 mb-1">PREDICTION</p>
                      <p className="text-sm">{program.prediction}</p>
                    </div>
                  </div>
                )}
                
                <div className="space-y-2">
                  <p className="text-xs font-medium text-purple-600">AI SIGNALS ({(project || program)?.aiSignals.length})</p>
                  {(project || program)?.aiSignals.map((signal, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.1 }}
                      className="p-3 bg-white/80 rounded-lg border border-purple-100"
                    >
                      <div className="flex items-start gap-2">
                        {signalIcons[signal.type]}
                        <div className="flex-1">
                          <p className="text-sm">{signal.message}</p>
                          <div className="flex items-center gap-3 mt-2">
                            <div className="flex items-center gap-1">
                              <div className="w-16 h-1.5 bg-purple-100 rounded-full overflow-hidden">
                                <motion.div 
                                  className="h-full bg-purple-600 rounded-full"
                                  initial={{ width: 0 }}
                                  animate={{ width: `${signal.confidence}%` }}
                                  transition={{ duration: 0.8, delay: 0.3 }}
                                />
                              </div>
                              <span className="text-xs text-purple-600">{signal.confidence}% confidence</span>
                            </div>
                            <span className="text-xs text-muted-foreground">{signal.dataSource}</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          
          {/* Actions Tab */}
          <TabsContent value="actions" className="space-y-4">
            <Card className="border-green-200">
              <CardContent className="py-4">
                <h4 className="font-semibold mb-3 flex items-center gap-2 text-green-700">
                  <Zap size={16} /> Proactive Actions
                </h4>
                <p className="text-xs text-muted-foreground mb-3">Click to initiate action workflow</p>
                <div className="space-y-2">
                  {(project || program)?.proactiveActions.map((action) => {
                    const taken = actionsTaken.includes(action.id);
                    return (
                      <motion.button
                        key={action.id}
                        className="w-full text-left p-3 rounded-lg border-2 transition-all"
                        style={{ 
                          borderColor: taken ? "var(--color-brand-secondary)" : actionTypeColors[action.type],
                          backgroundColor: taken ? "rgb(220 252 231)" : "white"
                        }}
                        whileHover={{ scale: 1.01, x: 4 }}
                        whileTap={{ scale: 0.99 }}
                        onClick={() => {
                          if (!taken) {
                            setActionsTaken(prev => [...prev, action.id]);
                            if (onDrillDown) {
                              onDrillDown('action', action.type);
                            }
                          }
                        }}
                        data-testid={`modal-action-${action.id}`}
                      >
                        <div className="flex items-start gap-3">
                          <div 
                            className="p-1.5 rounded text-white"
                            style={{ backgroundColor: taken ? "var(--color-brand-secondary)" : actionTypeColors[action.type] }}
                          >
                            {taken ? <CheckCircle size={14} /> : actionTypeIcons[action.type]}
                          </div>
                          <div className="flex-1">
                            <p className="font-medium text-sm">{action.action}</p>
                            <div className="flex items-center gap-2 mt-1">
                              <Badge 
                                variant="outline" 
                                className="text-xs"
                                style={{ borderColor: actionTypeColors[action.type], color: actionTypeColors[action.type] }}
                              >
                                {action.urgency}
                              </Badge>
                              <span className="text-xs text-green-600 font-medium">{action.impact}</span>
                            </div>
                          </div>
                          {!taken && <ChevronRight size={16} className="text-muted-foreground" />}
                          {taken && <CheckCircle size={18} className="text-green-600" />}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
                
                {actionsTaken.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-4 p-3 bg-green-100 rounded-lg border border-green-200"
                  >
                    <p className="text-sm text-green-700 font-medium flex items-center gap-2">
                      <CheckCircle size={14} />
                      {actionsTaken.length} action(s) initiated - notifications sent to stakeholders
                    </p>
                  </motion.div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
              </Tabs>
            </ScrollArea>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ============================================================================
// UNIFIED PORTFOLIO CARD - BU-level with BOTH VRO + PMO metrics side-by-side
// Exported for use in Overview section
// ============================================================================
export function PortfolioCard({ portfolio, onDrillDown }: { portfolio: BUPortfolio; onDrillDown: () => void; mode?: DataMode }) {
  const healthColor = portfolio.healthScore == null ? "var(--color-text-secondary)" : portfolio.healthScore >= 80 ? "var(--color-brand-secondary)" : portfolio.healthScore >= 60 ? "var(--color-semantic-warning-amber)" : "var(--color-brand-accent)";
  
  const BU_COLORS: Record<string, string> = {
    "Motor Insurance": "var(--color-brand-primary)",
    "Non-Motor Insurance": "var(--color-brand-secondary)",
    "Health Insurance": "var(--color-util-cyan)",
    "Agency Network": "var(--color-util-purple)",
    "Distribution": "var(--color-neutral-grey700)"
  };

  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -4 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2 }}
    >
      <Card 
        className="h-full hover:shadow-xl transition-all cursor-pointer relative overflow-hidden border-l-4 bg-gradient-to-br from-white to-gray-50 border-t-2 border-t-purple-500"
        style={{ borderLeftColor: BU_COLORS[portfolio.name] || "var(--color-brand-primary)" }}
        onClick={onDrillDown}
        data-testid={`portfolio-${portfolio.id}`}
      >
        {/* UNIFIED Badge */}
        <div className="absolute top-0 right-0 px-3 py-1 text-[10px] font-bold text-white rounded-bl-lg bg-gradient-to-r from-teal-600 to-blue-600">
          UNIFIED
        </div>
        
        <CardHeader className="pb-2 pt-4">
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-lg">{portfolio.name}</CardTitle>
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{portfolio.description}</p>
            </div>
          </div>
        </CardHeader>
        
        <CardContent className="space-y-3">
          {/* DUAL METRICS - VRO left, PMO right */}
          <div className="grid grid-cols-2 gap-2">
            {/* VRO Side - Value Metrics (Teal) */}
            <div className="p-2 bg-teal-50 rounded-lg border border-teal-200">
              <div className="flex items-center gap-1 mb-2">
                <div className="w-2 h-2 rounded-full bg-teal-500" />
                <span className="text-[9px] font-bold text-teal-700">VALUE</span>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-teal-600">Realized</span>
                  <span className="text-sm font-bold text-teal-700">{formatValueInMillions(portfolio.valueRealized)}</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-teal-600">Programs</span>
                  <span className="text-sm font-bold text-emerald-700">{portfolio.programCount}</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-teal-600">Value Score</span>
                  <span className="text-sm font-bold" style={{ color: healthColor }} title="Green / assessed delivery statuses; excludes planning and unassessed">{portfolio.healthScore == null ? "Not assessed" : `${portfolio.healthScore}%`}</span>
                </div>
              </div>
            </div>
            
            {/* PMO Side - Delivery Metrics (Blue) */}
            <div className="p-2 bg-blue-50 rounded-lg border border-blue-200">
              <div className="flex items-center gap-1 mb-2">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <span className="text-[9px] font-bold text-blue-700">DELIVERY</span>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-blue-600">Projects</span>
                  <span className="text-sm font-bold text-blue-700">{portfolio.projectCount}</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-blue-600">On-Time</span>
                  <span className="text-sm font-bold text-blue-700">{portfolio.predictability}%</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-blue-600">EPICs</span>
                  <span className="text-sm font-bold text-gray-700">{portfolio.activeEpics}</span>
                </div>
              </div>
            </div>
          </div>
          
          {/* SAFe Metrics Row - Unified purple */}
          <div className="grid grid-cols-3 gap-2 text-center text-xs bg-gradient-to-r from-blue-50 to-teal-50 p-2 rounded-lg border border-purple-100">
            <div className="p-1.5 bg-white rounded shadow-sm">
              <p className="font-bold text-purple-700">{portfolio.velocity}</p>
              <p className="text-[9px] text-muted-foreground">Velocity</p>
            </div>
            <div className="p-1.5 bg-white rounded shadow-sm">
              <p className="font-bold text-purple-700">{portfolio.predictability}%</p>
              <p className="text-[9px] text-muted-foreground">Predict.</p>
            </div>
            <div className="p-1.5 bg-white rounded shadow-sm">
              <p className="font-bold text-purple-700">{portfolio.currentPI}</p>
              <p className="text-[9px] text-muted-foreground">Current PI</p>
            </div>
          </div>
          
          {/* OKR Progress */}
          {portfolio.okrs[0] && (
            <div className="p-2 bg-purple-50 rounded-lg border border-purple-100">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium truncate flex-1">{portfolio.okrs[0].objective}</span>
                <Badge 
                  className="text-[9px] ml-2"
                  variant={portfolio.okrs[0].status === "on-track" ? "default" : "outline"}
                  style={{ 
                    backgroundColor: portfolio.okrs[0].status === "on-track" ? "var(--color-brand-secondary)" : undefined,
                    color: portfolio.okrs[0].status === "on-track" ? "white" : portfolio.okrs[0].status === "at-risk" ? "var(--color-semantic-warning-amber)" : "var(--color-brand-accent)"
                  }}
                >
                  {portfolio.okrs[0].status}
                </Badge>
              </div>
              <Progress value={portfolio.okrs[0].progress} className="h-1.5" />
            </div>
          )}
          
          {/* AI Signal */}
          <motion.div 
            className="p-2 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-lg border border-purple-200"
            animate={{ borderColor: ["#e9d5ff", "#a855f7", "#e9d5ff"] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            <div className="flex items-start gap-2">
              <Brain size={12} className="text-purple-600 mt-0.5" />
              <p className="text-[10px] text-purple-900 leading-tight line-clamp-2">{portfolio.topAISignal.message}</p>
            </div>
          </motion.div>
          
          {/* Drill Down CTA */}
          <motion.div 
            className="flex items-center justify-center gap-2 text-xs font-medium pt-2 border-t text-purple-600"
            animate={{ x: [0, 3, 0] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          >
            <Layers size={12} />
            <span>View {portfolio.projectCount} Projects</span>
            <ChevronRight size={14} />
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ============================================================================
// PMO PROJECT CARD - AI insights visible on front, clickable for details
// ============================================================================
function PMOProjectCard({ project, onViewDetails }: { project: PMOProject; onViewDetails: () => void }) {
  const statusColors: Record<string, string> = {
    planning: "#64748b", unknown: "#64748b", "on-hold": "#64748b", cancelled: "#64748b",
    green: "var(--color-brand-secondary)",
    amber: "var(--color-semantic-warning-amber)",
    red: "var(--color-brand-accent)"
  };
  
  const budgetPercent = normalizeProjectBudget({ budgetSpent: project.budget.spent, budgetTotal: project.budget.total, budgetUnit: project.budget.unit }).utilizationPct;
  const timelinePercent = (project.timeline.elapsed / project.timeline.total) * 100;
  const topSignal = project.aiSignals[0];
  const topAction = project.proactiveActions[0];

  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -4 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2 }}
    >
      <Card 
        className="h-full border-l-4 hover:shadow-xl transition-all cursor-pointer relative overflow-hidden" 
        style={{ borderLeftColor: statusColors[project.status] }}
        data-testid={`card-pmo-${project.id}`}
        onClick={onViewDetails}
      >
        {/* PMO Label Banner */}
        <div className="absolute top-0 right-0 px-2 py-0.5 text-[9px] font-bold text-white bg-gray-600 rounded-bl">
          DELIVERY
        </div>
        
        <CardHeader className="pb-2 pt-4">
          <div className="flex items-start justify-between">
            <div>
              <Badge 
                className="mb-2 text-white text-xs"
                style={{ backgroundColor: BU_COLORS[project.bu] || "var(--color-brand-primary)" }}
              >
                {project.bu}
              </Badge>
              <CardTitle className="text-base leading-tight">{project.name}</CardTitle>
            </div>
            <Badge 
              className="text-white uppercase text-xs"
              style={{ backgroundColor: statusColors[project.status] }}
            >
              {project.status}
            </Badge>
          </div>
        </CardHeader>
        
        <CardContent className="space-y-3">
          {/* Quick Stats */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 bg-gray-50 rounded">
              <p className="text-lg font-bold" style={{ color: budgetPercent != null && budgetPercent > 100 ? "var(--color-brand-accent)" : "var(--color-brand-primary)" }}>
                {budgetPercent == null ? "Awaiting entry" : `${Math.round(budgetPercent)}%`}
              </p>
              <p className="text-[10px] text-muted-foreground">Budget</p>
            </div>
            <div className="p-2 bg-gray-50 rounded">
              <p className="text-lg font-bold text-blue-700">{Math.round(timelinePercent)}%</p>
              <p className="text-[10px] text-muted-foreground">Timeline</p>
            </div>
            <div className="p-2 bg-gray-50 rounded">
              <p className="text-lg font-bold text-green-700">{project.deliverables.completed}/{project.deliverables.total}</p>
              <p className="text-[10px] text-muted-foreground">Done</p>
            </div>
          </div>
          
          {/* SAFe 6.0 Metrics Row */}
          <div className="p-2 bg-blue-50 rounded-lg border border-blue-200">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[9px] font-semibold text-blue-700 flex items-center gap-1">
                <GitBranch size={10} /> SAFe 6.0 | {project.safe.currentPI}
              </span>
              <Badge className="text-[8px] bg-blue-600 text-white">{project.safe.epicName || 'Epic'}</Badge>
            </div>
            <div className="grid grid-cols-3 gap-1 text-center">
              <div>
                <p className="text-sm font-bold text-blue-700">{project.safe.velocity}</p>
                <p className="text-[8px] text-muted-foreground">Velocity</p>
              </div>
              <div>
                <p className="text-sm font-bold text-blue-700">{project.safe.predictability}%</p>
                <p className="text-[8px] text-muted-foreground">Predict.</p>
              </div>
              <div>
                <p className="text-sm font-bold text-blue-700">{project.safe.flowEfficiency}%</p>
                <p className="text-[8px] text-muted-foreground">Flow</p>
              </div>
            </div>
          </div>
          
          {/* AI SIGNAL - Visible on front! */}
          {topSignal && (
            <motion.div 
              className="p-3 bg-gradient-to-r from-purple-50 to-blue-50 rounded-lg border border-purple-200"
              animate={{ borderColor: ["#e9d5ff", "#a855f7", "#e9d5ff"] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <div className="flex items-start gap-2">
                <Brain size={14} className="text-purple-600 mt-0.5" />
                <div className="flex-1">
                  <p className="text-[10px] font-semibold text-purple-700 mb-1">AI INSIGHT</p>
                  <p className="text-xs text-purple-900 leading-tight line-clamp-2">{topSignal.message}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex items-center gap-1">
                      <div className="w-12 h-1.5 bg-purple-200 rounded-full overflow-hidden">
                        <motion.div 
                          className="h-full bg-purple-600 rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${topSignal.confidence}%` }}
                          transition={{ duration: 0.8 }}
                        />
                      </div>
                      <span className="text-[9px] text-purple-600 font-medium">{topSignal.confidence}%</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
          
          {/* Proactive Action - Clickable */}
          {topAction && (
            <motion.div 
              className="p-2 rounded-lg border-2 flex items-center gap-2"
              style={{ borderColor: actionTypeColors[topAction.type], backgroundColor: `${actionTypeColors[topAction.type]}10` }}
              whileHover={{ x: 4 }}
            >
              <div 
                className="p-1.5 rounded text-white"
                style={{ backgroundColor: actionTypeColors[topAction.type] }}
              >
                <Zap size={12} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{topAction.action}</p>
                <p className="text-[10px] text-green-600 font-medium">{topAction.impact}</p>
              </div>
              <ChevronRight size={14} className="text-muted-foreground" />
            </motion.div>
          )}
          
          {/* View Details CTA */}
          <motion.div 
            className="flex items-center justify-center gap-2 text-xs font-medium text-blue-600 pt-2 border-t"
            animate={{ x: [0, 3, 0] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          >
            <Eye size={12} />
            <span>Click for Full AI Briefing</span>
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ============================================================================
// VRO PROGRAM CARD - Value-focused with AI insights on front
// ============================================================================
function VROProgramCard({ program, onViewDetails }: { program: VROProgram; onViewDetails: () => void }) {
  const statusColors = {
    accelerating: "var(--color-brand-secondary)",
    "on-track": "var(--color-brand-primary)",
    "at-risk": "var(--color-semantic-warning-amber)",
    blocked: "var(--color-brand-accent)"
  };
  
  // ROI is a percentage, not a monetary benefit denominator.
  const valuePercent = null;
  const topSignal = program.aiSignals[0];
  const topAction = program.proactiveActions[0];

  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -4 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2 }}
    >
      <Card 
        className="h-full border-l-4 hover:shadow-xl transition-all cursor-pointer relative overflow-hidden" 
        style={{ borderLeftColor: statusColors[program.valueStatus] }}
        data-testid={`card-vro-${program.id}`}
        onClick={onViewDetails}
      >
        {/* VRO Label Banner */}
        <div className="absolute top-0 right-0 px-2 py-0.5 text-[9px] font-bold text-white bg-teal-600 rounded-bl">
          VALUE
        </div>
        
        <CardHeader className="pb-2 pt-4">
          <div className="flex items-start justify-between">
            <div>
              <Badge 
                className="mb-2 text-white text-xs"
                style={{ backgroundColor: BU_COLORS[program.bu] || "var(--color-brand-primary)" }}
              >
                {program.bu}
              </Badge>
              <CardTitle className="text-base leading-tight">{program.name}</CardTitle>
            </div>
            <Badge 
              className="text-white capitalize text-xs"
              style={{ backgroundColor: statusColors[program.valueStatus] }}
            >
              {program.valueStatus === "on-track" ? "On Track" : program.valueStatus}
            </Badge>
          </div>
        </CardHeader>
        
        <CardContent className="space-y-3">
          {/* Value Stats */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2 bg-teal-50 rounded text-center">
              <p className="text-lg font-bold text-teal-700">{program.expectedROI}</p>
              <p className="text-[10px] text-teal-600">Expected ROI</p>
            </div>
            <div className="p-2 bg-green-50 rounded text-center">
              <p className="text-lg font-bold text-green-700">{formatValueInMillions(program.valueRealized)}</p>
              <p className="text-[10px] text-green-600">Realized</p>
            </div>
          </div>
          
          {/* Value Progress */}
          {valuePercent !== null && valuePercent > 0 && (
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="flex items-center gap-1"><TrendingUp size={12} /> Value Realization</span>
                <span className="font-medium">{Math.round(valuePercent)}%</span>
              </div>
              <Progress value={valuePercent} className="h-1.5" />
            </div>
          )}
          
          {/* SAFe 6.0 Metrics Row */}
          <div className="p-2 bg-teal-50 rounded-lg border border-teal-200">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[9px] font-semibold text-teal-700 flex items-center gap-1">
                <GitBranch size={10} /> SAFe 6.0 | {program.safe.currentPI}
              </span>
              <Badge className="text-[8px] bg-teal-600 text-white">{program.safe.epicName || 'Epic'}</Badge>
            </div>
            <div className="grid grid-cols-3 gap-1 text-center">
              <div>
                <p className="text-sm font-bold text-teal-700">{program.safe.velocity}</p>
                <p className="text-[8px] text-muted-foreground">Velocity</p>
              </div>
              <div>
                <p className="text-sm font-bold text-teal-700">{program.safe.predictability}%</p>
                <p className="text-[8px] text-muted-foreground">Predict.</p>
              </div>
              <div>
                <p className="text-sm font-bold text-teal-700">{program.safe.flowEfficiency}%</p>
                <p className="text-[8px] text-muted-foreground">Flow</p>
              </div>
            </div>
          </div>
          
          {/* AI Insight - Visible on front! */}
          <motion.div 
            className="p-3 bg-gradient-to-r from-purple-50 to-teal-50 rounded-lg border border-purple-200"
            animate={{ borderColor: ["#e9d5ff", "#14b8a6", "#e9d5ff"] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            <div className="flex items-start gap-2">
              <Brain size={14} className="text-purple-600 mt-0.5" />
              <div className="flex-1">
                <p className="text-[10px] font-semibold text-purple-700 mb-1">AI PREDICTION</p>
                <p className="text-xs text-purple-900 leading-tight line-clamp-2">{program.prediction}</p>
              </div>
            </div>
          </motion.div>
          
          {/* Proactive Action */}
          {topAction && (
            <motion.div 
              className="p-2 rounded-lg border-2 flex items-center gap-2"
              style={{ borderColor: actionTypeColors[topAction.type], backgroundColor: `${actionTypeColors[topAction.type]}10` }}
              whileHover={{ x: 4 }}
            >
              <div 
                className="p-1.5 rounded text-white"
                style={{ backgroundColor: actionTypeColors[topAction.type] }}
              >
                <Zap size={12} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{topAction.action}</p>
                <p className="text-[10px] text-green-600 font-medium">{topAction.impact}</p>
              </div>
              <ChevronRight size={14} className="text-muted-foreground" />
            </motion.div>
          )}
          
          {/* View Details CTA */}
          <motion.div 
            className="flex items-center justify-center gap-2 text-xs font-medium text-teal-600 pt-2 border-t"
            animate={{ x: [0, 3, 0] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          >
            <Eye size={12} />
            <span>Click for Full AI Briefing</span>
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ============================================================================
// UNIFIED PROJECT CARD - Shows both VRO value + PMO delivery on same card
// ============================================================================
interface UnifiedProject {
  id: string;
  name: string;
  bu: string;
  status: string;
  valueStatus: 'accelerating' | 'on-track' | 'at-risk' | 'blocked';
  // PMO Delivery Metrics
  budget: { spent: number | null; total: number | null; unit: string };
  timeline: { elapsed: number; total: number };
  deliverables: { completed: number; total: number };
  // VRO Value Metrics
  expectedROI: string;
  valueRealized: number | null;
  roiValue: number | null;
  // SAFe
  safe: {
    currentPI: string;
    epicId: string;
    epicName?: string;
    velocity: number;
    predictability: number;
    flowEfficiency: number;
  };
  // AI
  aiInsight: string;
  aiConfidence: number;
  proactiveAction?: { action: string; impact: string; type: string };
}

interface LiveAgentAlert {
  projectId: string;
  agentName: string;
  message: string;
  type: 'insight' | 'warning' | 'action' | 'update';
  timestamp: Date;
}

// Alert banner with proper SPA navigation - deep links to specific intervention
function AlertBannerWithNavigation({ 
  liveAlert, 
  alertColors, 
  projectId 
}: { 
  liveAlert: LiveAgentAlert; 
  alertColors: Record<string, { bg: string; border: string; text: string }>;
  projectId: string;
}) {
  const [, setLocation] = useLocation();
  const [interventionId, setInterventionId] = useState<string | null>(null);
  
  // Find a related intervention for deep-linking - use robust matching
  useEffect(() => {
    const findIntervention = async () => {
      try {
        const response = await tenantFetch('/api/interventions');
        if (response.ok) {
          const interventions = await response.json();
          // Map alert agent name to agent ID for matching
          const agentIdMap: Record<string, string> = {
            'integrated management': 'integrated',
            'finops': 'finops',
            'tmo': 'tmo',
            'governance': 'governance',
            'okr': 'planning',
            'planning': 'planning',
            'ocm': 'ocm',
            'risk': 'risk'
          };
          const agentKey = liveAlert.agentName.toLowerCase().replace(/\s*agent\s*/gi, '').trim();
          const expectedAgentId = agentIdMap[agentKey] || agentKey;
          
          // Priority-based matching
          const exactProjectMatch = interventions.find((i: any) => i.projectId === projectId);
          if (exactProjectMatch) {
            setInterventionId(exactProjectMatch.id);
            return;
          }
          
          const agentMatch = interventions.find((i: any) => i.agentId === expectedAgentId);
          if (agentMatch) {
            setInterventionId(agentMatch.id);
            return;
          }
          
          // Fallback to most recent intervention for visibility
          if (interventions.length > 0) {
            setInterventionId(interventions[0].id);
          }
        }
      } catch (e) {
        // Fallback to no specific intervention
      }
    };
    findIntervention();
  }, [projectId, liveAlert.agentName]);
  
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (interventionId) {
      setLocation(`/command-center?highlight=${interventionId}`);
    } else {
      setLocation('/command-center');
    }
  };
  
  return (
    <motion.div
      className={`absolute top-0 left-0 right-0 px-3 py-1.5 ${alertColors[liveAlert.type].bg} text-white text-xs flex items-center gap-2 z-10 cursor-pointer hover:brightness-110`}
      initial={{ y: -30 }}
      animate={{ y: 0 }}
      transition={{ type: 'spring', bounce: 0.4 }}
      onClick={handleClick}
      data-testid={`alert-${projectId}`}
    >
      <motion.div
        animate={{ scale: [1, 1.3, 1] }}
        transition={{ duration: 0.5, repeat: Infinity }}
      >
        <Sparkles size={12} />
      </motion.div>
      <span className="font-medium">{liveAlert.agentName}:</span>
      <span className="truncate flex-1">{liveAlert.message}</span>
      <span className="text-[10px] opacity-75 hover:opacity-100">View in Command Center →</span>
    </motion.div>
  );
}

function UnifiedProjectCard({ project, onViewDetails, liveAlert }: { project: UnifiedProject; onViewDetails: () => void; liveAlert?: LiveAgentAlert }) {
  const statusColors: Record<string, string> = {
    planning: "#64748b", unknown: "#64748b", "on-hold": "#64748b", cancelled: "#64748b",
    green: "var(--color-brand-secondary)",
    amber: "var(--color-semantic-warning-amber)", 
    red: "var(--color-brand-accent)"
  };
  
  const budgetPercent = normalizeProjectBudget({ budgetSpent: project.budget.spent, budgetTotal: project.budget.total, budgetUnit: project.budget.unit }).utilizationPct;
  const timelinePercent = (project.timeline.elapsed / project.timeline.total) * 100;
  const valuePercent = null;
  
  const alertColors = {
    insight: { bg: 'bg-purple-500', border: 'border-purple-400', text: 'text-purple-700' },
    warning: { bg: 'bg-amber-500', border: 'border-amber-400', text: 'text-amber-700' },
    action: { bg: 'bg-teal-500', border: 'border-teal-400', text: 'text-teal-700' },
    update: { bg: 'bg-blue-500', border: 'border-blue-400', text: 'text-blue-700' }
  };

  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -4 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.2 }}
      className="relative"
    >
      {/* Live Agent Alert Pulse */}
      {liveAlert && (
        <motion.div
          className="absolute -inset-1 rounded-xl bg-gradient-to-r from-purple-500 via-teal-500 to-blue-500 opacity-50 blur-sm z-0"
          animate={{ opacity: [0.3, 0.6, 0.3] }}
          transition={{ duration: 1.5, repeat: Infinity }}
        />
      )}
      
      <Card 
        className={`h-full border-l-4 hover:shadow-xl transition-all cursor-pointer relative overflow-hidden ${liveAlert ? 'ring-2 ring-purple-400' : ''}`}
        style={{ borderLeftColor: statusColors[project.status] }}
        data-testid={`card-unified-${project.id}`}
        onClick={onViewDetails}
      >
        {/* Live Alert Banner - clickable to Command Center */}
        {liveAlert && (
          <AlertBannerWithNavigation
            liveAlert={liveAlert}
            alertColors={alertColors}
            projectId={project.id}
          />
        )}
        
        
        <CardHeader className="pb-2 pt-4">
          <div className="flex items-start justify-between">
            <div>
              <Badge 
                className="mb-2 text-white text-xs"
                style={{ backgroundColor: BU_COLORS[project.bu] || "var(--color-brand-primary)" }}
              >
                {project.bu}
              </Badge>
              <CardTitle className="text-base leading-tight">{project.name}</CardTitle>
            </div>
            <Badge 
              className="text-white uppercase text-xs"
              style={{ backgroundColor: statusColors[project.status] }}
            >
              {project.status}
            </Badge>
          </div>
        </CardHeader>
        
        <CardContent className="space-y-3">
          {/* DUAL METRICS - VRO left, PMO right */}
          <div className="grid grid-cols-2 gap-2">
            {/* VRO Side - Value */}
            <div className="p-2 bg-teal-50 rounded-lg border border-teal-200">
              <div className="flex items-center gap-1 mb-1.5">
                <div className="w-2 h-2 rounded-full bg-teal-500" />
                <span className="text-[9px] font-bold text-teal-700">VALUE</span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-teal-600">ROI</span>
                  <span className="text-sm font-bold text-teal-700">{project.expectedROI}</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-teal-600">Realized</span>
                  <span className="text-sm font-bold text-green-700">{formatValueInMillions(project.valueRealized)}</span>
                </div>
                {valuePercent !== null && valuePercent > 0 && (
                  <Progress value={valuePercent} className="h-1 [&>div]:bg-teal-500" />
                )}
              </div>
            </div>
            
            {/* PMO Side - Delivery */}
            <div className="p-2 bg-blue-50 rounded-lg border border-blue-200">
              <div className="flex items-center gap-1 mb-1.5">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                <span className="text-[9px] font-bold text-blue-700">DELIVERY</span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-blue-600">Budget</span>
                  <span className={`text-sm font-bold ${budgetPercent != null && budgetPercent > 100 ? 'text-red-600' : 'text-blue-700'}`}>
                    {budgetPercent == null ? "Awaiting entry" : `${Math.round(budgetPercent)}%`}
                  </span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-blue-600">Timeline</span>
                  <span className="text-sm font-bold text-blue-700">{Math.round(timelinePercent)}%</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-blue-600">Done</span>
                  <span className="text-sm font-bold text-green-700">{project.deliverables.completed}/{project.deliverables.total}</span>
                </div>
              </div>
            </div>
          </div>
          
          {/* SAFe 6.0 Metrics Row */}
          <div className="p-2 bg-gradient-to-r from-blue-50 to-teal-50 rounded-lg border border-purple-200">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[9px] font-semibold text-purple-700 flex items-center gap-1">
                <GitBranch size={10} /> SAFe 6.0 | {project.safe.currentPI}
              </span>
              <Badge className="text-[8px] bg-purple-600 text-white">{project.safe.epicName || 'Epic'}</Badge>
            </div>
            <div className="grid grid-cols-3 gap-1 text-center">
              <div>
                <p className="text-sm font-bold text-purple-700">{project.safe.velocity}</p>
                <p className="text-[8px] text-muted-foreground">Velocity</p>
              </div>
              <div>
                <p className="text-sm font-bold text-purple-700">{project.safe.predictability}%</p>
                <p className="text-[8px] text-muted-foreground">Predict.</p>
              </div>
              <div>
                <p className="text-sm font-bold text-purple-700">{project.safe.flowEfficiency}%</p>
                <p className="text-[8px] text-muted-foreground">Flow</p>
              </div>
            </div>
          </div>
          
          {/* AI INSIGHT - Unified */}
          <motion.div 
            className="p-3 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-lg border border-purple-200"
            animate={{ borderColor: ["#e9d5ff", "#a855f7", "#e9d5ff"] }}
            transition={{ duration: 2, repeat: Infinity }}
          >
            <div className="flex items-start gap-2">
              <Brain size={14} className="text-purple-600 mt-0.5" />
              <div className="flex-1">
                <p className="text-[10px] font-semibold text-purple-700 mb-1">AI INSIGHT</p>
                <p className="text-xs text-purple-900 leading-tight line-clamp-2">{project.aiInsight}</p>
                <div className="flex items-center gap-2 mt-1">
                  <div className="flex items-center gap-1">
                    <div className="w-12 h-1.5 bg-purple-200 rounded-full overflow-hidden">
                      <motion.div 
                        className="h-full bg-purple-600 rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${project.aiConfidence}%` }}
                        transition={{ duration: 0.8 }}
                      />
                    </div>
                    <span className="text-[9px] text-purple-600 font-medium">{project.aiConfidence}%</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
          
          {/* Proactive Action */}
          {project.proactiveAction && (
            <motion.div 
              className="p-2 rounded-lg border-2 flex items-center gap-2"
              style={{ borderColor: actionTypeColors[project.proactiveAction.type], backgroundColor: `${actionTypeColors[project.proactiveAction.type]}10` }}
              whileHover={{ x: 4 }}
            >
              <div 
                className="p-1.5 rounded text-white"
                style={{ backgroundColor: actionTypeColors[project.proactiveAction.type] }}
              >
                <Zap size={12} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{project.proactiveAction.action}</p>
                <p className="text-[10px] text-green-600 font-medium">{project.proactiveAction.impact}</p>
              </div>
              <ChevronRight size={14} className="text-muted-foreground" />
            </motion.div>
          )}
          
          {/* View Details CTA */}
          <motion.div 
            className="flex items-center justify-center gap-2 text-xs font-medium text-purple-600 pt-2 border-t"
            animate={{ x: [0, 3, 0] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          >
            <Eye size={12} />
            <span>Click for Full AI Briefing</span>
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// Helper to merge PMO + VRO data into unified format
function createUnifiedProjects(pmoProjects: PMOProject[], vroPrograms: VROProgram[]): UnifiedProject[] {
  if (pmoProjects.length === 0) return [];
  return pmoProjects.map(pmo => {
    const matchingVRO = vroPrograms.find(v => v.bu === pmo.bu) || vroPrograms[0];
    return {
      id: pmo.id,
      name: pmo.name,
      bu: pmo.bu,
      status: pmo.status,
      valueStatus: matchingVRO.valueStatus,
      budget: pmo.budget,
      timeline: pmo.timeline,
      deliverables: pmo.deliverables,
      expectedROI: matchingVRO.expectedROI,
      valueRealized: matchingVRO.valueRealized,
      roiValue: matchingVRO.roiValue,
      safe: pmo.safe,
      aiInsight: pmo.aiSignals[0]?.message || matchingVRO.prediction,
      aiConfidence: pmo.aiSignals[0]?.confidence || 85,
      proactiveAction: pmo.proactiveActions[0]
    };
  });
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================
// Agent alert messages for simulation
const AGENT_ALERTS: Omit<LiveAgentAlert, 'projectId' | 'timestamp'>[] = [
  { agentName: 'Integrated Management', message: 'Combined ratio improving to 91.8% on Non-Motor book — 1.2pp below target', type: 'insight' },
  { agentName: 'FinOps Agent', message: 'Motor claims cost trending 3.2% above technical pricing — actuarial review triggered', type: 'warning' },
  { agentName: 'TMO Agent', message: 'Regulatory Reg. 40 compliance filing deadline in 3 weeks — data validation 72% complete', type: 'update' },
  { agentName: 'Governance Agent', message: 'DORA ICT third-party risk assessment completed for 62% of critical vendors', type: 'action' },
  { agentName: 'OKR Agent', message: 'Telematics penetration reached 40% — on trajectory to 45% target by Q4', type: 'insight' },
  { agentName: 'Planning Agent', message: `Solvency II SCR optimization sprint delivered ${cs()}45m capital efficiency gain`, type: 'update' },
  { agentName: 'OCM Agent', message: 'Enterprise Portal agency platform adoption at 40% — accelerating rollout to 2,200 agents', type: 'action' },
  { agentName: 'Integrated Management', message: 'Reinsurance XoL program renewal — market hardening may impact placement terms', type: 'warning' },
];

export function BUProgramsSection({ dataMode, onDrillDown }: BUProgramsSectionProps) {
  const { pmoProjects, pmoSummary } = usePMOProjects();
  const { vroPrograms, vroSummary } = useVROPrograms();
  const { riskIssues, riskSummary } = useRiskIssues();
  const { buPortfolios } = useBUPortfolios();
  const { data: challenges = [] } = useChallenges();

  const [selectedBU, setSelectedBU] = useState<string | null>(null);
  const [pulseActive, setPulseActive] = useState(true);
  const [selectedProject, setSelectedProject] = useState<PMOProject | null>(null);
  const [selectedProgram, setSelectedProgram] = useState<VROProgram | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<Map<string, LiveAgentAlert>>(new Map());
  
  // Generate unified projects (VRO + PMO combined)
  const unifiedProjects = createUnifiedProjects(pmoProjects, vroPrograms);
  
  // Get projects for selected BU (now always unified)
  const filteredUnified = selectedBU 
    ? unifiedProjects.filter(p => p.bu === selectedBU)
    : [];
  
  // Keep legacy filters for modal compatibility
  const filteredPMO = selectedBU 
    ? pmoProjects.filter(p => p.bu === selectedBU)
    : [];
    
  const filteredVRO = selectedBU 
    ? vroPrograms.filter(p => p.bu === selectedBU)
    : [];

  useEffect(() => {
    const interval = setInterval(() => {
      setPulseActive(p => !p);
    }, 3000);
    return () => clearInterval(interval);
  }, []);
  
  // Simulate live agent alerts on project cards
  useEffect(() => {
    if (!selectedBU || filteredUnified.length === 0) return;
    
    const alertInterval = setInterval(() => {
      // Pick a random project to alert
      const randomProject = filteredUnified[Math.floor(Math.random() * filteredUnified.length)];
      const randomAlert = AGENT_ALERTS[Math.floor(Math.random() * AGENT_ALERTS.length)];
      
      const newAlert: LiveAgentAlert = {
        projectId: randomProject.id,
        agentName: randomAlert.agentName,
        message: randomAlert.message,
        type: randomAlert.type,
        timestamp: new Date()
      };
      
      setLiveAlerts(prev => new Map(prev).set(randomProject.id, newAlert));
      
      // Clear alert after 5 seconds
      setTimeout(() => {
        setLiveAlerts(prev => {
          const newMap = new Map(prev);
          newMap.delete(randomProject.id);
          return newMap;
        });
      }, 5000);
    }, 8000); // New alert every 8 seconds
    
    return () => clearInterval(alertInterval);
  }, [selectedBU, filteredUnified]);

  const handleViewProjectDetails = (project: PMOProject) => {
    setSelectedProject(project);
    setSelectedProgram(null);
    setModalOpen(true);
  };

  const handleViewProgramDetails = (program: VROProgram) => {
    setSelectedProgram(program);
    setSelectedProject(null);
    setModalOpen(true);
  };

  const handleDrillDown = (buName: string) => {
    setSelectedBU(buName);
  };

  const handleBackToPortfolios = () => {
    setSelectedBU(null);
  };

  return (
    <div className="space-y-6">
      {/* Header - Value Realization */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-teal-600">
              <Layers size={20} className="text-white" />
            </div>
            {selectedBU ? `${selectedBU} - Unified View` : "Value Realization Portfolios"}
            <motion.div
              animate={{ scale: pulseActive ? [1, 1.2, 1] : 1, opacity: pulseActive ? [0.7, 1, 0.7] : 0.7 }}
              transition={{ duration: 1.5, repeat: pulseActive ? Infinity : 0 }}
            >
              <Activity size={20} className="text-green-500" />
            </motion.div>
          </h2>
          <p className="text-muted-foreground text-sm">
            {selectedBU 
              ? "Unified value + delivery view - Click any project to access full AI briefing"
              : "Click a portfolio to see unified value + delivery metrics"
            }
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          {selectedBU && (
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleBackToPortfolios}
              data-testid="back-to-portfolios"
            >
              <ChevronLeft size={14} className="mr-1" />
              Back to Portfolios
            </Button>
          )}
          {/* Unified summary showing value + delivery signals */}
          <div className="flex gap-2 items-center">
            <div className="flex items-center gap-1 px-2 py-1 bg-teal-50 rounded border border-teal-200">
              <span className="text-[10px] text-teal-600">Value:</span>
              <span className="text-xs font-bold text-teal-700">{formatValueInMillions(vroSummary.totalRealized)}</span>
            </div>
            <div className="flex items-center gap-1 px-2 py-1 bg-blue-50 rounded border border-blue-200">
              <span className="text-[10px] text-blue-600">Delivery:</span>
              <Badge className="bg-green-600 text-white text-[10px]">{pmoSummary.green}</Badge>
              <Badge className="bg-amber-500 text-white text-[10px]">{pmoSummary.amber}</Badge>
              <Badge className="bg-red-600 text-white text-[10px]">{pmoSummary.red}</Badge>
              <span className="text-[10px] text-slate-600">{pmoSummary.planning} planning · {pmoSummary.unknown} unassessed · {pmoSummary.other} other</span>
            </div>
          </div>
        </div>
      </div>

      {/* Portfolio Grid (when no BU selected) */}
      {!selectedBU && (
        <motion.div 
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          layout
        >
          <AnimatePresence mode="popLayout">
            {buPortfolios.map((portfolio, i) => (
              <motion.div
                key={portfolio.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: i * 0.05 }}
                layout
              >
                <PortfolioCard 
                  portfolio={portfolio} 
                  onDrillDown={() => handleDrillDown(portfolio.name)}
                  mode={dataMode}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Unified Project Grid (when BU selected) - Always shows combined VRO + PMO */}
      {selectedBU && (
        <motion.div 
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          layout
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <AnimatePresence mode="popLayout">
            {filteredUnified.map((project, i) => (
              <motion.div
                key={project.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: i * 0.05 }}
                layout
              >
                <UnifiedProjectCard 
                  project={project} 
                  liveAlert={liveAlerts.get(project.id)}
                  onViewDetails={() => {
                    if (onDrillDown) {
                      onDrillDown('project', project.id);
                    } else {
                      const pmoProject = pmoProjects.find(p => p.id === project.id);
                      if (pmoProject) handleViewProjectDetails(pmoProject);
                    }
                  }} 
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
      
      {/* Risk Intelligence - Always visible in unified view */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold flex items-center gap-2">
              <Shield className="text-red-600" size={20} />
              Risk Intelligence Dashboard
            </h3>
            <p className="text-sm text-muted-foreground">
              AI-monitored risk landscape with proactive alerts
            </p>
          </div>
          <div className="flex gap-2">
            <Badge className="bg-red-600 text-white">{riskSummary.critical} Critical</Badge>
            <Badge className="bg-amber-500 text-white">{riskSummary.high} High</Badge>
            <Badge className="bg-blue-600 text-white">{riskSummary.medium} Medium</Badge>
          </div>
        </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {riskIssues.slice(0, 4).map((risk, i) => {
              const severityColors: Record<string, string> = {
                critical: "var(--color-brand-accent)",
                high: "var(--color-semantic-warning-amber)",
                medium: "var(--color-brand-primary)",
                low: "var(--color-brand-secondary)"
              };
              
              return (
                <motion.div
                  key={risk.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  whileHover={{ scale: 1.01 }}
                >
                  <Card className="border-l-4 hover:shadow-md transition-shadow" style={{ borderLeftColor: severityColors[risk.severity] }}>
                    <CardContent className="py-3">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <Badge 
                              className="text-white text-[10px] uppercase"
                              style={{ backgroundColor: severityColors[risk.severity] }}
                            >
                              {risk.severity}
                            </Badge>
                            <Badge variant="outline" className="text-[10px] capitalize">{risk.category}</Badge>
                          </div>
                          <p className="font-medium text-sm">{risk.name}</p>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mb-2">{risk.description}</p>
                      {risk.aiAlert && (
                        <motion.div 
                          className="p-2 bg-purple-50 rounded border border-purple-100 text-xs"
                          animate={{ borderColor: ["#e9d5ff", "#a855f7", "#e9d5ff"] }}
                          transition={{ duration: 2, repeat: Infinity }}
                        >
                          <div className="flex items-start gap-1">
                            <Brain size={12} className="text-purple-600 mt-0.5" />
                            <span className="text-purple-700">{risk.aiAlert}</span>
                          </div>
                        </motion.div>
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>

      {/* Detail Modal */}
      <ProjectDetailModal
        project={selectedProject || undefined}
        program={selectedProgram || undefined}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        mode={dataMode}
        onDrillDown={onDrillDown}
      />
    </div>
  );
}
