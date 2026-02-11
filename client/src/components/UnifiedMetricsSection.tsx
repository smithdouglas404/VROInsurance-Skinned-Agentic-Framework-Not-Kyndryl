import { useQuery } from "@tanstack/react-query";
import { useRef, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { TrendingUp, TrendingDown, BarChart3, Clock, Activity, Database, Loader2, AlertCircle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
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

interface ChangeNotification {
  id: string;
  name: string;
  oldValue: number;
  newValue: number;
  unit: string;
  domain: 'VRO' | 'PMO';
  timestamp: number;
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
  const trend = prevValue !== undefined 
    ? (metric.currentValue > prevValue ? 'up' : metric.currentValue < prevValue ? 'down' : 'stable')
    : 'stable';
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Activity;
  
  const domainColors = domain === 'VRO' 
    ? { bg: 'bg-blue-50', border: 'border-blue-200', accent: 'text-blue-600', ring: 'ring-blue-400' }
    : { bg: 'bg-purple-50', border: 'border-purple-200', accent: 'text-purple-600', ring: 'ring-purple-400' };
  
  return (
    <motion.div
      animate={hasChanged ? { 
        scale: [1, 1.02, 1], 
        backgroundColor: domain === 'VRO' 
          ? ['rgba(59, 130, 246, 0)', 'rgba(59, 130, 246, 0.1)', 'rgba(59, 130, 246, 0)']
          : ['rgba(147, 51, 234, 0)', 'rgba(147, 51, 234, 0.1)', 'rgba(147, 51, 234, 0)']
      } : {}}
      transition={{ duration: 0.5 }}
      className={cn(
        `${domainColors.bg} ${domainColors.border} border rounded-lg p-4 transition-all hover:shadow-md cursor-pointer`,
        hasChanged && `ring-2 ${domainColors.ring} ring-opacity-50`
      )}
      data-testid={`metric-card-${metric.id}`}
      onClick={onClick}
    >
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

function ChangeNotificationBox({ notification, onDismiss }: { notification: ChangeNotification; onDismiss: () => void }) {
  const delta = notification.newValue - notification.oldValue;
  const isPositive = delta > 0;
  const domainColor = notification.domain === 'VRO' ? 'blue' : 'purple';

  useEffect(() => {
    const timer = setTimeout(onDismiss, 4000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <motion.div
      initial={{ opacity: 0, y: -10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.95 }}
      transition={{ duration: 0.3 }}
      className={cn(
        "px-3 py-2 rounded-lg shadow-lg border text-xs flex items-center gap-2",
        domainColor === 'blue'
          ? "bg-blue-50 border-blue-300 text-blue-800"
          : "bg-purple-50 border-purple-300 text-purple-800"
      )}
      data-testid={`change-notification-${notification.id}`}
    >
      {isPositive ? (
        <TrendingUp className="h-3.5 w-3.5 text-green-500 flex-shrink-0" />
      ) : (
        <TrendingDown className="h-3.5 w-3.5 text-orange-500 flex-shrink-0" />
      )}
      <span className="font-medium">{notification.name}</span>
      <span className="text-gray-500">{notification.oldValue}</span>
      <span className="text-gray-400">→</span>
      <span className={cn("font-bold", isPositive ? "text-green-600" : "text-orange-600")}>
        {notification.newValue}{notification.unit}
      </span>
      <span className={cn(
        "ml-1 font-semibold",
        isPositive ? "text-green-600" : "text-orange-600"
      )}>
        ({isPositive ? '+' : ''}{delta})
      </span>
    </motion.div>
  );
}

interface UnifiedMetricsSectionProps {
  onDrillDown?: (type: string, id: string) => void;
}

export function UnifiedMetricsSection({ onDrillDown }: UnifiedMetricsSectionProps) {
  const prevMetricsRef = useRef<Record<string, number>>({});
  const [prevValues, setPrevValues] = useState<Record<string, number>>({});
  const [changeNotifications, setChangeNotifications] = useState<ChangeNotification[]>([]);

  const { data, isLoading, isError, error } = useQuery<DashboardMetricsResponse>({
    queryKey: ['dashboard-metrics'],
    queryFn: async () => {
      const res = await fetch('/api/dashboard-metrics');
      if (!res.ok) throw new Error('Failed to fetch dashboard metrics');
      return res.json();
    },
    refetchInterval: 8000,
    staleTime: 4000,
  });

  useEffect(() => {
    if (!data) return;

    const allMetrics = [...data.vro, ...data.pmo];
    const currentMap = prevMetricsRef.current;
    const newNotifications: ChangeNotification[] = [];

    for (const m of allMetrics) {
      if (currentMap[m.id] !== undefined && currentMap[m.id] !== m.currentValue) {
        const domain: 'VRO' | 'PMO' = data.vro.some(v => v.id === m.id) ? 'VRO' : 'PMO';
        newNotifications.push({
          id: m.id,
          name: m.name,
          oldValue: currentMap[m.id],
          newValue: m.currentValue,
          unit: m.unit,
          domain,
          timestamp: Date.now(),
        });
      }
    }

    if (newNotifications.length > 0) {
      setPrevValues({ ...currentMap });
      setChangeNotifications(prev => [...newNotifications, ...prev].slice(0, 5));
    }

    const newMap: Record<string, number> = {};
    for (const m of allMetrics) {
      newMap[m.id] = m.currentValue;
    }
    prevMetricsRef.current = newMap;
  }, [data]);

  const dismissNotification = (id: string, timestamp: number) => {
    setChangeNotifications(prev => prev.filter(n => !(n.id === id && n.timestamp === timestamp)));
  };

  const vroMetrics = data?.vro || [];
  const pmoMetrics = data?.pmo || [];
  const lastUpdate = data?.timestamp ? new Date(data.timestamp) : new Date();
  const isLive = !!data;

  const getPrevValue = (id: string): number | undefined => {
    return prevValues[id];
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-gray-500" data-testid="metrics-loading">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        <span className="text-sm">Loading metrics from database...</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex items-center justify-center py-8 px-4 bg-red-50 border border-red-200 rounded-lg" data-testid="metrics-error">
        <AlertCircle className="h-5 w-5 text-red-500 mr-2 flex-shrink-0" />
        <span className="text-sm text-red-700">Unable to load metrics: {(error as Error)?.message || 'Connection error'}</span>
      </div>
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
    <div className="space-y-6 relative">
      <AnimatePresence>
        {changeNotifications.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1"
          >
            {changeNotifications.map((n) => (
              <ChangeNotificationBox 
                key={`${n.id}-${n.timestamp}`}
                notification={n}
                onDismiss={() => dismissNotification(n.id, n.timestamp)}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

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
                prevValue={getPrevValue(metric.id)}
                domain="VRO"
                onClick={() => onDrillDown?.('metric', metric.id)}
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
                prevValue={getPrevValue(metric.id)}
                domain="PMO"
                onClick={() => onDrillDown?.('metric', metric.id)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
