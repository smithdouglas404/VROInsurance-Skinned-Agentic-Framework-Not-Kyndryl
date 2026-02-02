import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, CheckCircle2, Clock, DollarSign, Users, GitBranch, Shield, ChevronRight, Zap } from 'lucide-react';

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
  agentFilter?: string;
  maxItems?: number;
  onItemClick?: (entityType: string, entityId: string) => void;
  title?: string;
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
  agentFilter, 
  maxItems = 5, 
  onItemClick,
  title = "Items Needing Attention"
}: ActionItemsPanelProps) {
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchInterventions = async () => {
      try {
        const response = await fetch('/api/interventions');
        if (response.ok) {
          const data = await response.json();
          let filtered = data.filter((i: Intervention) => i.status === 'pending');
          
          if (agentFilter) {
            filtered = filtered.filter((i: Intervention) => 
              i.agentSource.toLowerCase().includes(agentFilter.toLowerCase())
            );
          }
          
          filtered.sort((a: Intervention, b: Intervention) => {
            const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
            return severityOrder[a.severity] - severityOrder[b.severity];
          });
          
          setInterventions(filtered.slice(0, maxItems));
        }
      } catch (error) {
        console.error('Failed to fetch interventions:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchInterventions();
    const interval = setInterval(fetchInterventions, 30000);
    return () => clearInterval(interval);
  }, [agentFilter, maxItems]);

  if (loading) {
    return (
      <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 mb-6">
        <CardContent className="p-4">
          <div className="animate-pulse flex items-center gap-2">
            <div className="h-4 w-4 bg-amber-200 rounded" />
            <div className="h-4 w-32 bg-amber-200 rounded" />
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
    <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 mb-6">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Zap className="h-4 w-4 text-amber-600" />
          <span className="text-amber-900">{title}</span>
          <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300 ml-auto">
            {interventions.length} item{interventions.length !== 1 ? 's' : ''}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-2">
          {interventions.map((item) => (
            <Button
              key={item.id}
              variant="ghost"
              className="w-full justify-between h-auto py-3 px-3 bg-white hover:bg-amber-100 border border-amber-200 rounded-lg"
              onClick={() => onItemClick?.('project', item.projectId)}
              data-testid={`action-item-${item.id}`}
            >
              <div className="flex items-start gap-3 text-left">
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
                  <p className="text-sm font-medium text-gray-900 mt-1 truncate">{item.title}</p>
                  <p className="text-xs text-gray-500 truncate">{item.projectName}</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-amber-400 shrink-0" />
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
