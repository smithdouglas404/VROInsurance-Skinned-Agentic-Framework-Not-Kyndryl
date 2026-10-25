import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAllianzDemo } from "@/lib/useAllianzDemo";
import { useRef, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { TrendingUp, TrendingDown, Clock, Activity, Database, Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { ValueStreamsColumn } from "@/components/ValueStreamsColumn";
import { DeliveryQuickWidgets } from "@/components/DeliveryQuickWidgets";
import { BusinessOutcomeWidgets, type BusinessOutcomeId } from "@/components/BusinessOutcomeWidgets";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { useSectionLayout } from "@/hooks/useSectionLayout";
import { SectionLayoutControls } from "@/components/SectionLayoutControls";
import { MetricEvidenceEditor, type MetricEvidenceUpdate } from "@/components/MetricEvidenceEditor";
import { useCapabilities } from "@/hooks/use-capabilities";

interface DashboardMetric {
  id: string;
  recordId: string;
  configId: string | null;
  name: string;
  currentValue: number | null;
  targetValue: number | null;
  unit: string;
  source: string;
  lastUpdated: string;
  evidenceStatus: "modeled" | "unverified" | "verified";
  evidenceLabel: string;
  evidenceNote: string;
  scopeLabel: string;
  sourceUrl: string | null;
  reportingPeriod: string | null;
  measuredScope: string | null;
  evidenceVerified: boolean;
}

interface DashboardMetricsResponse {
  vro: DashboardMetric[];
  pmo: DashboardMetric[];
  timestamp: string;
}

const PULSE_KEYFRAMES = `
  @keyframes pulseRingBlue {
    0%, 100% { box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.3), 0 0 8px rgba(59, 130, 246, 0.1); }
    50% { box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.6), 0 0 20px rgba(59, 130, 246, 0.3); }
  }
  @keyframes pulseRingPurple {
    0%, 100% { box-shadow: 0 0 0 2px rgba(147, 51, 234, 0.3), 0 0 8px rgba(147, 51, 234, 0.1); }
    50% { box-shadow: 0 0 0 4px rgba(147, 51, 234, 0.6), 0 0 20px rgba(147, 51, 234, 0.3); }
  }
`;

function MetricCard({ 
  metric, 
  prevValue,
  domain,
  onClick,
  canEditEvidence,
  onSaveEvidence,
}: { 
  metric: DashboardMetric;
  prevValue?: number;
  domain: 'VRO' | 'PMO';
  onClick?: () => void;
  canEditEvidence: boolean;
  onSaveEvidence: (metric: DashboardMetric, update: MetricEvidenceUpdate) => Promise<void>;
}) {
  const allianzDemo = useAllianzDemo();
  const progress = metric.currentValue !== null && metric.targetValue !== null && metric.targetValue > 0
    ? Math.min(100, (metric.currentValue / metric.targetValue) * 100)
    : null;
  const isOnTrack = progress !== null && progress >= 90;
  const hasChanged = metric.currentValue !== null && prevValue !== undefined && prevValue !== metric.currentValue;
  const delta = prevValue !== undefined && metric.currentValue !== null ? metric.currentValue - prevValue : 0;
  const trend = prevValue !== undefined 
    && metric.currentValue !== null
    ? (metric.currentValue > prevValue ? 'up' : metric.currentValue < prevValue ? 'down' : 'stable')
    : 'stable';
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Activity;
  
  const domainColors = domain === 'VRO' 
    ? { 
        bg: 'bg-blue-50', 
        border: 'border-blue-200', 
        accent: 'text-blue-600', 
        ring: 'ring-blue-400',
        pulseRing: 'shadow-[0_0_0_3px_rgba(59,130,246,0.5),0_0_12px_rgba(59,130,246,0.3)]',
        flashBg: 'rgba(59, 130, 246, 0.15)',
        pulseAnimation: 'pulseRingBlue 1.5s ease-in-out infinite',
      }
    : { 
        bg: 'bg-purple-50', 
        border: 'border-purple-200', 
        accent: 'text-purple-600', 
        ring: 'ring-purple-400',
        pulseRing: 'shadow-[0_0_0_3px_rgba(147,51,234,0.5),0_0_12px_rgba(147,51,234,0.3)]',
        flashBg: 'rgba(147, 51, 234, 0.15)',
        pulseAnimation: 'pulseRingPurple 1.5s ease-in-out infinite',
      };
  
  const [isPulsing, setIsPulsing] = useState(false);
  const [showChange, setShowChange] = useState(false);
  const [displayValue, setDisplayValue] = useState<number | null>(metric.currentValue);
  const animatingRef = useRef(false);

  useEffect(() => {
    if (metric.currentValue === null) {
      setDisplayValue(null);
      return;
    }
    if (hasChanged) {
      setIsPulsing(true);
      setShowChange(true);

      if (animatingRef.current) return;
      animatingRef.current = true;

      const startVal = prevValue ?? metric.currentValue;
      const endVal = metric.currentValue;
      const steps = 15;
      const stepDuration = 30;
      let step = 0;

      const interval = setInterval(() => {
        step++;
        const t = step / steps;
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplayValue(Math.round(startVal + (endVal - startVal) * eased));
        if (step >= steps) {
          clearInterval(interval);
          setDisplayValue(endVal);
          animatingRef.current = false;
        }
      }, stepDuration);

      const pulseTimer = setTimeout(() => setIsPulsing(false), 6000);
      const changeTimer = setTimeout(() => setShowChange(false), 5000);
      return () => {
        clearTimeout(pulseTimer);
        clearTimeout(changeTimer);
        clearInterval(interval);
        animatingRef.current = false;
      };
    } else {
      setDisplayValue(metric.currentValue);
    }
  }, [hasChanged, metric.currentValue]);

  return (
    <motion.div
      animate={hasChanged ? { 
        scale: [1, 1.04, 0.99, 1.01, 1],
        backgroundColor: [
          'transparent',
          domainColors.flashBg,
          domainColors.flashBg,
          'transparent',
        ],
      } : {}}
      transition={{ duration: 0.8, ease: "easeOut" }}
      className={cn(
        `${domainColors.bg} ${domainColors.border} border rounded-lg p-4 transition-all relative overflow-hidden`,
        onClick && 'hover:shadow-md cursor-pointer',
        isPulsing && `ring-2 ${domainColors.ring} ring-opacity-75 ${domainColors.pulseRing}`,
      )}
      style={isPulsing ? {
        animation: domainColors.pulseAnimation,
      } : undefined}
      data-testid={`metric-card-${metric.id}`}
      onClick={onClick}
    >
      <AnimatePresence>
        {showChange && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.8 }}
            transition={{ duration: 0.4, type: "spring", stiffness: 200 }}
            className={cn(
              "absolute top-1 right-1 px-2 py-0.5 rounded-md text-[10px] font-bold z-10 shadow-md",
              delta > 0 ? "bg-green-100 text-green-700 border-2 border-green-400" : "bg-orange-100 text-orange-700 border-2 border-orange-400"
            )}
          >
            {prevValue} → {metric.currentValue} ({delta > 0 ? '+' : ''}{delta})
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-gray-700 truncate pr-2">{metric.name}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {!allianzDemo && <Badge
            variant="outline"
            className={cn(
              "text-[9px] px-1.5 py-0",
              metric.evidenceStatus === "modeled"
                ? "bg-amber-50 text-amber-800 border-amber-200"
                : metric.evidenceStatus === "verified"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-slate-50 text-slate-700 border-slate-300",
            )}
            title={`${metric.evidenceNote} ${metric.scopeLabel}.`}
          >
            {metric.evidenceLabel}
          </Badge>}
          <motion.div
            animate={isPulsing ? { rotate: [0, 15, -15, 0] } : {}}
            transition={{ duration: 0.5 }}
          >
            <TrendIcon className={cn(
              "h-4 w-4 flex-shrink-0",
              trend === 'up' ? 'text-green-500' : trend === 'down' ? 'text-orange-500' : 'text-gray-400'
            )} />
          </motion.div>
        </div>
      </div>
      
      <div className="flex items-baseline gap-1 mb-2">
        <motion.span 
          className={cn("text-2xl font-bold", isOnTrack ? 'text-green-700' : 'text-gray-900')}
          animate={isPulsing ? { 
            scale: [1, 1.15, 1],
            color: trend === 'up' 
              ? ['currentColor', '#059669', 'currentColor'] 
              : trend === 'down' 
                ? ['currentColor', '#ea580c', 'currentColor'] 
                : undefined,
          } : {}}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          {displayValue ?? "—"}
        </motion.span>
        <span className="text-sm text-gray-500">{metric.unit}</span>
      </div>
      
      {progress !== null && <Progress value={progress} className="h-1.5 mb-1.5" />}
      
      <div className="flex justify-between items-center">
        <span className="text-[10px] text-gray-500">
          {metric.targetValue === null ? "Target pending" : `Target: ${metric.targetValue}${metric.unit}`}
        </span>
        {progress !== null && (
          <span className={cn(
            "text-[10px] font-medium",
            isOnTrack ? 'text-green-600' : progress >= 70 ? 'text-amber-600' : 'text-red-600'
          )}>
            {Math.round(progress)}%
          </span>
        )}
      </div>
      
      {metric.source && (
        <div className="mt-1">
          <span className={cn("text-[10px] font-medium", domainColors.accent)}>{metric.source}</span>
        </div>
      )}
      <MetricEvidenceEditor
        sourceTitle={metric.source}
        sourceUrl={metric.sourceUrl}
        reportingPeriod={metric.reportingPeriod}
        measuredScope={metric.measuredScope}
        evidenceVerified={metric.evidenceVerified}
        evidenceStatus={metric.evidenceStatus}
        canEdit={canEditEvidence && !!metric.configId}
        onSave={(update) => onSaveEvidence(metric, update)}
      />
    </motion.div>
  );
}

interface UnifiedMetricsSectionProps {
  onDrillDown?: (type: string, id: string) => void;
  deliveryOnly?: boolean;
}

export function UnifiedMetricsSection({ onDrillDown, deliveryOnly = false }: UnifiedMetricsSectionProps) {
  const config = useCompanyConfig();
  const resolved = useCompanyConfigResolved();
  const capabilities = useCapabilities();
  const queryClient = useQueryClient();
  const { widgets } = useSectionLayout("delivery");
  const prevMetricsRef = useRef<Record<string, number>>({});
  const [prevValues, setPrevValues] = useState<Record<string, number>>({});

  const { data, isLoading, isError, error, refetch } = useQuery<DashboardMetricsResponse>({
    queryKey: ['dashboard-metrics', config.id],
    enabled: resolved,
    queryFn: async () => {
      const res = await tenantFetch('/api/dashboard-metrics', { headers: { "x-config-id": config.id } });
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

    const snapshotForCards: Record<string, number> = {};
    for (const m of allMetrics) {
      if (currentMap[m.id] !== undefined) {
        snapshotForCards[m.id] = currentMap[m.id];
      }
    }
    setPrevValues(snapshotForCards);

    const newMap: Record<string, number> = {};
    for (const m of allMetrics) {
      if (m.currentValue !== null) newMap[m.id] = m.currentValue;
    }
    prevMetricsRef.current = newMap;
  }, [data]);

  useEffect(() => {
    if (isError) {
      const timer = setTimeout(() => refetch(), 3000);
      return () => clearTimeout(timer);
    }
  }, [isError, refetch]);

  const pmoMetrics = data?.pmo || [];
  const metricById = new Map(pmoMetrics.map(metric => [metric.id, metric]));
  const lastUpdate = data?.timestamp ? new Date(data.timestamp) : new Date();
  const isLive = !!data;
  const canEditEvidence = capabilities.isAuthenticated && capabilities.canEdit;
  const saveEvidence = async (metric: DashboardMetric, update: MetricEvidenceUpdate) => {
    const response = await tenantFetch(`/api/vro-metrics/${encodeURIComponent(metric.recordId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-config-id": config.id },
      body: JSON.stringify(update),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || "Metric evidence could not be saved.");
    }
    await queryClient.invalidateQueries({ queryKey: ["dashboard-metrics", config.id] });
    await queryClient.invalidateQueries({ queryKey: ["/api/vro-metrics"] });
  };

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

  if (pmoMetrics.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-gray-500" data-testid="metrics-empty">
        <Database className="h-5 w-5 mr-2" />
        <span className="text-sm">No metrics available yet.</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <style>{PULSE_KEYFRAMES}</style>
      <div className="flex items-center justify-between">
          <div className="flex items-center gap-4 flex-wrap">
          {!deliveryOnly && <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-emerald-500" />
            <span className="text-sm font-medium text-gray-600">Value Streams</span>
          </div>}
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-purple-500" />
            <span className="text-sm font-medium text-gray-600">Delivery Metrics</span>
          </div>
        </div>
        {isLive && (
          <div className="flex items-center gap-2">
            <motion.div
              animate={{ scale: [1, 1.3, 1], opacity: [1, 0.7, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="flex items-center gap-1"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.6)]" />
              <span className="text-xs text-green-600 font-bold">LIVE</span>
            </motion.div>
            <Database className="h-3 w-3 text-gray-400" />
            <span className="text-xs text-gray-400">DB: {lastUpdate.toLocaleTimeString()}</span>
          </div>
        )}
      </div>
      
      <div className={deliveryOnly ? "grid grid-cols-1 gap-6" : "grid grid-cols-1 lg:grid-cols-2 gap-6"} data-testid={deliveryOnly ? "pmo-delivery-metrics" : "portfolio-metrics"}>
        {!deliveryOnly && <ValueStreamsColumn key={config.id} />}

        <div className="space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-purple-200">
            <Clock className="h-4 w-4 text-purple-600" />
            <h3 className="text-sm font-semibold text-purple-800">Delivery Execution</h3>
            <Badge variant="outline" className="text-[10px] bg-purple-50 text-purple-700 border-purple-200">
              Business Outcomes
            </Badge>
            <div className="ml-auto"><SectionLayoutControls section="delivery" /></div>
          </div>
          {widgets === null ? <>
            <DeliveryQuickWidgets key={`delivery-overview:${config.id}`} />
            <BusinessOutcomeWidgets key={`business-outcomes:${config.id}`} />
            {pmoMetrics.length > 0 && (
              <section className="space-y-3" data-testid="stored-delivery-metrics">
                <h4 className="text-sm font-semibold text-purple-800">Stored delivery metrics</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pmoMetrics.map((metric) => (
                    <MetricCard
                      key={metric.id}
                      metric={metric}
                      prevValue={prevValues[metric.id]}
                      domain="PMO"
                      canEditEvidence={canEditEvidence && metric.configId === config.id}
                      onSaveEvidence={saveEvidence}
                    />
                  ))}
                </div>
              </section>
            )}
          </> : widgets.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4">No widgets in your view. Choose Customize to add widgets or reset to the company default.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="custom-delivery-widgets">
              {widgets.map(id => {
                if (id === "delivery-risk" || id === "delivery-budget") {
                  return <DeliveryQuickWidgets key={`${config.id}:${id}`} widget={id} />;
                }
                if (id === "business-benefits" || id === "business-return" || id === "business-goals" || id === "business-customer-impact") {
                  return <BusinessOutcomeWidgets key={`${config.id}:${id}`} widget={id as BusinessOutcomeId} />;
                }
                const metric = metricById.get(id);
                return metric ? <MetricCard
                  key={id}
                  metric={metric}
                  prevValue={prevValues[id]}
                  domain="PMO"
                  canEditEvidence={canEditEvidence && metric.configId === config.id}
                  onSaveEvidence={saveEvidence}
                /> : (
                  <div key={id} className="rounded-lg border p-3 text-xs text-muted-foreground">This delivery metric is not available for this company.</div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
