import { useQuery } from "@tanstack/react-query";
import { useRef, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { TrendingUp, TrendingDown, BarChart3, Clock, Activity, Database, Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface DashboardMetric {
  id: string;
  name: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  source: string;
  lastUpdated: string;
}

interface DashboardMetricsResponse {
  vro: DashboardMetric[];
  pmo: DashboardMetric[];
  timestamp: string;
}

function MetricCard({ 
  metric, 
  prevValue,
  domain,
  onClick
}: { 
  metric: DashboardMetric;
  prevValue?: number;
  domain: 'VRO' | 'PMO';
  onClick?: () => void;
}) {
  const progress = metric.targetValue > 0 ? Math.min(100, (metric.currentValue / metric.targetValue) * 100) : 0;
  const isOnTrack = progress >= 90;
  const hasChanged = prevValue !== undefined && prevValue !== metric.currentValue;
  const delta = prevValue !== undefined ? metric.currentValue - prevValue : 0;
  const trend = prevValue !== undefined 
    ? (metric.currentValue > prevValue ? 'up' : metric.currentValue < prevValue ? 'down' : 'stable')
    : 'stable';
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Activity;
  
  const domainColors = domain === 'VRO' 
    ? { bg: 'bg-blue-50', border: 'border-blue-200', accent: 'text-blue-600', ring: 'ring-blue-400' }
    : { bg: 'bg-purple-50', border: 'border-purple-200', accent: 'text-purple-600', ring: 'ring-purple-400' };
  
  const [showChange, setShowChange] = useState(false);

  useEffect(() => {
    if (hasChanged) {
      setShowChange(true);
      const timer = setTimeout(() => setShowChange(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [hasChanged, metric.currentValue]);

  return (
    <motion.div
      animate={hasChanged ? { 
        scale: [1, 1.02, 1], 
      } : {}}
      transition={{ duration: 0.5 }}
      className={cn(
        `${domainColors.bg} ${domainColors.border} border rounded-lg p-4 transition-all hover:shadow-md cursor-pointer relative overflow-hidden`,
        hasChanged && `ring-2 ${domainColors.ring} ring-opacity-50`
      )}
      data-testid={`metric-card-${metric.id}`}
      onClick={onClick}
    >
      <AnimatePresence>
        {showChange && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.3 }}
            className={cn(
              "absolute top-1 right-1 px-2 py-0.5 rounded-md text-[10px] font-bold z-10 shadow-sm",
              delta > 0 ? "bg-green-100 text-green-700 border border-green-300" : "bg-orange-100 text-orange-700 border border-orange-300"
            )}
          >
            {prevValue} → {metric.currentValue} ({delta > 0 ? '+' : ''}{delta})
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-gray-700 truncate pr-2">{metric.name}</span>
        <TrendIcon className={cn(
          "h-4 w-4 flex-shrink-0",
          trend === 'up' ? 'text-green-500' : trend === 'down' ? 'text-orange-500' : 'text-gray-400'
        )} />
      </div>
      
      <div className="flex items-baseline gap-1 mb-2">
        <span className={cn("text-2xl font-bold", isOnTrack ? 'text-green-700' : 'text-gray-900')}>
          {metric.currentValue}
        </span>
        <span className="text-sm text-gray-500">{metric.unit}</span>
      </div>
      
      <Progress 
        value={progress} 
        className="h-1.5 mb-1.5" 
      />
      
      <div className="flex justify-between items-center">
        <span className="text-[10px] text-gray-500">
          Target: {metric.targetValue}{metric.unit}
        </span>
        <span className={cn(
          "text-[10px] font-medium",
          isOnTrack ? 'text-green-600' : progress >= 70 ? 'text-amber-600' : 'text-red-600'
        )}>
          {Math.round(progress)}%
        </span>
      </div>
      
      {metric.source && (
        <div className="mt-1">
          <span className={cn("text-[10px] font-medium", domainColors.accent)}>{metric.source}</span>
        </div>
      )}
    </motion.div>
  );
}

interface UnifiedMetricsSectionProps {
  onDrillDown?: (type: string, id: string) => void;
}

export function UnifiedMetricsSection({ onDrillDown }: UnifiedMetricsSectionProps) {
  const prevMetricsRef = useRef<Record<string, number>>({});
  const [prevValues, setPrevValues] = useState<Record<string, number>>({});

  const { data, isLoading, isError, error, refetch } = useQuery<DashboardMetricsResponse>({
    queryKey: ['dashboard-metrics'],
    queryFn: async () => {
      const res = await fetch('/api/dashboard-metrics');
      if (!res.ok) throw new Error('Failed to fetch dashboard metrics');
      return res.json();
    },
    refetchInterval: 8000,
    staleTime: 4000,
    retry: 5,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
  });

  useEffect(() => {
    if (!data) return;

    const allMetrics = [...data.vro, ...data.pmo];
    const currentMap = prevMetricsRef.current;
    let anyChanged = false;

    for (const m of allMetrics) {
      if (currentMap[m.id] !== undefined && currentMap[m.id] !== m.currentValue) {
        anyChanged = true;
        break;
      }
    }

    if (anyChanged) {
      setPrevValues({ ...currentMap });
    }

    const newMap: Record<string, number> = {};
    for (const m of allMetrics) {
      newMap[m.id] = m.currentValue;
    }
    prevMetricsRef.current = newMap;
  }, [data]);

  useEffect(() => {
    if (isError) {
      const timer = setTimeout(() => refetch(), 3000);
      return () => clearTimeout(timer);
    }
  }, [isError, refetch]);

  const vroMetrics = data?.vro || [];
  const pmoMetrics = data?.pmo || [];
  const lastUpdate = data?.timestamp ? new Date(data.timestamp) : new Date();
  const isLive = !!data;

  if (isLoading) {
    return (
      <div className="space-y-6" data-testid="metrics-loading">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-28" />
          </div>
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <Skeleton className="h-5 w-40" />
            <div className="grid grid-cols-2 gap-3">
              {[1,2,3,4].map(i => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
            </div>
          </div>
          <div className="space-y-3">
            <Skeleton className="h-5 w-40" />
            <div className="grid grid-cols-2 gap-3">
              {[1,2,3,4].map(i => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <Alert variant="destructive" data-testid="metrics-error">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Failed to load metrics</AlertTitle>
        <AlertDescription className="mt-2">
          {(error as Error)?.message || "Unable to connect to metrics server."}
          <Button variant="outline" size="sm" className="mt-3 flex items-center gap-2" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" /> Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (vroMetrics.length === 0 && pmoMetrics.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-gray-500" data-testid="metrics-empty">
        <Database className="h-5 w-5 mr-2" />
        <span className="text-sm">No metrics available yet. Simulation will populate data shortly.</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-blue-500" />
            <span className="text-sm font-medium text-gray-600">VRO Metrics</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-purple-500" />
            <span className="text-sm font-medium text-gray-600">PMO Metrics</span>
          </div>
        </div>
        {isLive && (
          <div className="flex items-center gap-2">
            <motion.div
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="flex items-center gap-1"
            >
              <span className="w-2 h-2 rounded-full bg-green-500" />
              <span className="text-xs text-green-600 font-medium">LIVE</span>
            </motion.div>
            <Database className="h-3 w-3 text-gray-400" />
            <span className="text-xs text-gray-400">DB: {lastUpdate.toLocaleTimeString()}</span>
          </div>
        )}
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-blue-200">
            <BarChart3 className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-blue-800">Value Realization (VRO)</h3>
            <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200">
              Strategic Outcomes
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {vroMetrics.map((metric) => (
              <MetricCard 
                key={metric.id}
                metric={metric}
                prevValue={prevValues[metric.id]}
                domain="VRO"
                onClick={() => onDrillDown?.('metric', `${metric.id}::${metric.name}`)}
              />
            ))}
          </div>
        </div>
        
        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-purple-200">
            <Clock className="h-4 w-4 text-purple-600" />
            <h3 className="text-sm font-semibold text-purple-800">Delivery Execution (PMO)</h3>
            <Badge variant="outline" className="text-[10px] bg-purple-50 text-purple-700 border-purple-200">
              Flow Metrics
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {pmoMetrics.map((metric) => (
              <MetricCard 
                key={metric.id}
                metric={metric}
                prevValue={prevValues[metric.id]}
                domain="PMO"
                onClick={() => onDrillDown?.('metric', `${metric.id}::${metric.name}`)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
