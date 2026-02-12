import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Shield, Globe, Layers, AlertTriangle, ExternalLink, Loader2 } from 'lucide-react';

interface ExternalItem {
  id: string;
  name: string;
  description?: string;
  status: string;
  projectId: string;
  projectName: string;
  impactIfDelayed?: string;
  dependencyType: string;
}

interface ExternalGroup {
  type: string;
  label: string;
  count: number;
  items: ExternalItem[];
}

const statusColor = (s: string) => {
  switch (s) {
    case 'red': return 'bg-red-100 text-red-800 border-red-200';
    case 'yellow': return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'green': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    default: return 'bg-slate-100 text-slate-800 border-slate-200';
  }
};

const typeIcon = (type: string) => {
  if (type === 'regulatory') return <Shield className="h-5 w-5 text-blue-600" />;
  if (type === 'technology') return <Layers className="h-5 w-5 text-teal-600" />;
  return <Globe className="h-5 w-5 text-purple-600" />;
};

export function ExternalInfluencesPanel({ 
  projectId, 
  compact = false 
}: { 
  projectId?: string; 
  compact?: boolean;
}) {
  const [influences, setInfluences] = useState<ExternalGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(false);
    fetch('/api/external-influences')
      .then(r => {
        if (!r.ok) throw new Error('Failed');
        return r.json();
      })
      .then((data: ExternalGroup[]) => {
        if (projectId) {
          const filtered = data.map(g => ({
            ...g,
            items: g.items.filter(i => i.projectId === projectId),
          })).filter(g => g.items.length > 0);
          filtered.forEach(g => g.count = g.items.length);
          setInfluences(filtered);
        } else {
          setInfluences(data);
        }
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, [projectId]);

  useEffect(() => { loadData(); }, [loadData]);

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading external influences...</p>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-6 text-center py-8">
          <AlertTriangle className="h-12 w-12 mx-auto mb-3 text-amber-400" />
          <p className="text-muted-foreground mb-3">Failed to load external influences</p>
          <Button variant="outline" size="sm" onClick={loadData} data-testid="retry-external">Retry</Button>
        </CardContent>
      </Card>
    );
  }

  if (!influences.length) {
    return (
      <Card>
        <CardContent className="p-6 text-center py-8">
          <Globe className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p className="text-muted-foreground">No external influences {projectId ? 'for this project' : 'tracked'}</p>
        </CardContent>
      </Card>
    );
  }

  if (compact) {
    const totalItems = influences.reduce((s, g) => s + g.count, 0);
    const atRisk = influences.reduce((s, g) => s + g.items.filter(i => i.status === 'yellow' || i.status === 'red').length, 0);
    return (
      <Card data-testid="external-influences-compact">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Globe className="h-4 w-4 text-purple-600" />
            External Forces
            <Badge variant="secondary" className="ml-auto text-xs">{totalItems}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {influences.map(group => (
            <div key={group.type} className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                {typeIcon(group.type)}
                <span>{group.label}</span>
                <Badge variant="outline" className="text-xs ml-auto">{group.count}</Badge>
              </div>
              {group.items.slice(0, 3).map(item => (
                <div
                  key={item.id}
                  data-testid={`ext-compact-${item.id}`}
                  className="pl-7 flex items-center gap-2 text-xs"
                >
                  <div className={`w-2 h-2 rounded-full shrink-0 ${
                    item.status === 'red' ? 'bg-red-500' :
                    item.status === 'yellow' ? 'bg-amber-500' : 'bg-emerald-500'
                  }`} />
                  <span className="truncate">{item.name}</span>
                </div>
              ))}
              {group.items.length > 3 && (
                <p className="pl-7 text-xs text-muted-foreground">+{group.items.length - 3} more</p>
              )}
            </div>
          ))}
          {atRisk > 0 && (
            <div className="flex items-center gap-1.5 p-2 bg-amber-50 rounded border border-amber-100 text-xs text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {atRisk} force{atRisk > 1 ? 's' : ''} at risk or critical
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6" data-testid="external-influences-full">
      {influences.map(group => (
        <Card key={group.type} data-testid={`external-group-${group.type}`}>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              {typeIcon(group.type)}
              {group.label}
              <Badge variant="secondary" className="ml-auto">{group.count} forces</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {group.items.map(item => {
              const isCurrentProject = projectId && item.projectId === projectId;
              return (
                <div
                  key={item.id}
                  data-testid={`external-item-${item.id}`}
                  className={`p-4 rounded-lg border ${isCurrentProject ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200 bg-slate-50/50'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-semibold text-sm">{item.name}</h4>
                        <Badge className={`text-xs ${statusColor(item.status)}`} variant="outline">
                          {item.status === 'red' ? 'Critical' : item.status === 'yellow' ? 'At Risk' : 'On Track'}
                        </Badge>
                      </div>
                      {item.description && (
                        <p className="text-xs text-muted-foreground mb-2">{item.description}</p>
                      )}
                      {item.impactIfDelayed && (
                        <div className="flex items-start gap-1.5 mt-2 p-2 bg-amber-50 rounded border border-amber-100">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                          <p className="text-xs text-amber-800">{item.impactIfDelayed}</p>
                        </div>
                      )}
                    </div>
                    <Badge variant="outline" className="text-xs whitespace-nowrap shrink-0">
                      <ExternalLink className="h-3 w-3 mr-1" />
                      {item.projectName}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
