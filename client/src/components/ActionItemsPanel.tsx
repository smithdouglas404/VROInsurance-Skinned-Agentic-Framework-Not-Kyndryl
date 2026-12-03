import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, CheckCircle2, Clock, DollarSign, Users, GitBranch, Shield, ChevronDown, ChevronRight, Zap, Lightbulb, Target } from 'lucide-react';
import { actionIdsAttr } from '@/lib/aiopsActionIds';
import { useCompanyConfig } from '@/lib/company-config-context';
import { tenantFetch } from "@/lib/queryClient";
import { formatFinitePercent } from "@/lib/formatters";

interface Intervention {
  id: string;
  type: 'dependency' | 'budget' | 'timeline' | 'resource' | 'quality' | 'risk';
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  description: string;
  projectId: string;
  projectName: string;
  confidence: string;
  suggestedAction: string;
  impact: string;
  status: string;
  agentSource: string;
  createdAt: string;
}

interface ActionItemsPanelProps {
  maxItems?: number;
  title?: string;
  agentFilter?: string;
}

const severityColors: Record<string, string> = {
  critical: 'bg-red-100 text-red-800 border-red-200',
  high: 'bg-amber-100 text-amber-800 border-amber-200',
  medium: 'bg-blue-100 text-blue-800 border-blue-200',
  low: 'bg-green-100 text-green-800 border-green-200'
};

const typeIcons: Record<string, React.ReactNode> = {
  budget: <DollarSign size={16} className="text-amber-600" />,
  timeline: <Clock size={16} className="text-blue-600" />,
  resource: <Users size={16} className="text-purple-600" />,
  dependency: <GitBranch size={16} className="text-indigo-600" />,
  quality: <Shield size={16} className="text-green-600" />,
  risk: <AlertTriangle size={16} className="text-red-600" />
};

export function ActionItemsPanel({ 
  maxItems = 5, 
  title = "Items Needing Attention",
  agentFilter
}: ActionItemsPanelProps) {
  const companyConfig = useCompanyConfig();
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setInterventions([]);
    const fetchInterventions = async () => {
      try {
        // Build URL with query parameters for server-side filtering
        const params = new URLSearchParams({ status: 'pending' });
        if (agentFilter) {
          params.append('agent', agentFilter);
        }
        
        const response = await tenantFetch(`/api/interventions?${params.toString()}`, {
          headers: { "x-config-id": companyConfig.id }, signal: controller.signal,
        });
        if (response.ok) {
          const data = await response.json();
          const interventionsList = data.interventions || data;
          
          // Sort by severity (critical first)
          const sorted = [...interventionsList].sort((a: Intervention, b: Intervention) => {
            const severityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
            return (severityOrder[a.severity] ?? 4) - (severityOrder[b.severity] ?? 4);
          });
          
          setInterventions(sorted.slice(0, maxItems));
        }
      } catch (error) {
        if (!controller.signal.aborted) console.error('Failed to fetch interventions:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchInterventions();
    const interval = setInterval(fetchInterventions, 30000);
    return () => { clearInterval(interval); controller.abort(); };
  }, [maxItems, agentFilter, companyConfig.id]);

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  if (loading) {
    return (
      <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 mb-6">
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <div className="h-4 w-4 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-sm font-medium text-amber-700 animate-pulse">Loading items...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (interventions.length === 0) {
    return (
      <Card className="border-green-200 bg-gradient-to-br from-green-50 to-emerald-50 mb-6">
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-green-600" />
            <div>
              <p className="font-medium text-green-800">All Clear</p>
              <p className="text-sm text-green-600">No items requiring immediate attention</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 mb-6 overflow-hidden">
      <button
        className="w-full p-4 flex items-center gap-2 hover:bg-amber-100/50 transition-colors text-left"
        onClick={() => setIsPanelOpen(!isPanelOpen)}
        data-testid="action-items-toggle"
      >
        <div className="shrink-0 text-amber-500">
          {isPanelOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        </div>
        <Zap className="h-4 w-4 text-amber-600" />
        <span className="text-sm font-semibold text-amber-900">{title}</span>
        <Badge variant="outline" className="bg-red-100 text-red-800 border-red-300 ml-auto">
          {interventions.length} item{interventions.length !== 1 ? 's' : ''}
        </Badge>
      </button>

      <AnimatePresence>
        {isPanelOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <CardContent className="pt-0 pb-4 px-4">
              <div className="space-y-2">
                {interventions.map((item) => {
                  const isExpanded = expandedId === item.id;
                  // Tag the row with both the DB intervention id (existing
                  // behavior) and the AIOps handoff action-ids that this row
                  // could correspond to, so deep-links from AIOps badges
                  // (e.g. `?action=okr-realign-<projectId>`) land on the row.
                  const handoffIds = actionIdsAttr({
                    agent: agentFilter ?? item.agentSource,
                    projectId: item.projectId,
                    configId: companyConfig.id,
                  });
                  return (
                    <div
                      key={item.id}
                      className="bg-white border border-amber-200 rounded-lg overflow-hidden"
                      data-testid={`action-item-${item.id}`}
                      data-action-id={item.id}
                      data-action-ids={handoffIds}
                    >
                      <button
                        className="w-full text-left p-3 hover:bg-amber-50 transition-colors"
                        onClick={() => toggleExpand(item.id)}
                      >
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5">
                            {typeIcons[item.type] || <AlertTriangle size={16} className="text-amber-600" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge variant="outline" className={severityColors[item.severity]}>
                                {item.severity}
                              </Badge>
                              <span className="text-xs text-gray-500">{item.agentSource}</span>
                            </div>
                            <p className="text-sm font-medium text-gray-900 mt-1">{item.title}</p>
                            <p className="text-xs text-gray-500">{item.projectName}</p>
                          </div>
                          <div className="shrink-0 text-amber-400">
                            {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </div>
                        </div>
                      </button>

                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="border-t border-amber-100"
                          >
                            <div className="p-4 bg-amber-50/50 space-y-3">
                              <div>
                                <p className="text-xs font-medium text-gray-500 uppercase mb-1">Description</p>
                                <p className="text-sm text-gray-700">{item.description}</p>
                              </div>
                              
                              <div className="flex items-start gap-2 p-2 bg-blue-50 rounded border border-blue-100">
                                <Lightbulb size={14} className="text-blue-500 mt-0.5 shrink-0" />
                                <div>
                                  <p className="text-xs font-medium text-blue-700">Suggested Action</p>
                                  <p className="text-sm text-blue-800">{item.suggestedAction}</p>
                                </div>
                              </div>

                              <div className="flex items-start gap-2 p-2 bg-purple-50 rounded border border-purple-100">
                                <Target size={14} className="text-purple-500 mt-0.5 shrink-0" />
                                <div>
                                  <p className="text-xs font-medium text-purple-700">Impact</p>
                                  <p className="text-sm text-purple-800">{item.impact}</p>
                                </div>
                              </div>

                              <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-amber-100">
                                <span>Confidence: {formatFinitePercent(parseFloat(item.confidence) * 100, 0)}</span>
                                <span>Project: {item.projectName}</span>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
