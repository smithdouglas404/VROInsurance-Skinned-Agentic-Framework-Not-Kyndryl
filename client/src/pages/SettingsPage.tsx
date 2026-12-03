import { getActiveCurrencySymbol } from '../lib/utils';
import { tenantFetch } from "@/lib/queryClient";
import { formatBudgetAggregate } from '@shared/projectBudget';
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Settings, Layout, Activity, Database, ArrowUp, ArrowDown, Eye, EyeOff, RefreshCw, Download, FileSpreadsheet, FileJson, Loader2, Key, CheckCircle, XCircle, Save, ArrowLeft, ArrowLeftRight, Sparkles, AlertCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { useLocation } from "wouter";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { Input } from "@/components/ui/input";
import { useQueryClient } from "@tanstack/react-query";
import { useCompanyConfig } from "@/lib/company-config-context";
import { useDashboardWidgets, useUpdateDashboardWidget, useReorderDashboardWidgets } from "@/hooks/useDashboardWidgets";
import { useDemoMode, useToggleDemoMode } from "@/hooks/useAppConfig";
import { usePortfolioMetrics } from "@/hooks/usePortfolioMetrics";
import { useExportJobs, useCreateExportJob } from "@/hooks/useExportJobs";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useCapabilities } from "@/hooks/use-capabilities";

function cs() { return getActiveCurrencySymbol(); }


function WidgetConfiguration() {
  const { data: widgets, isLoading, refetch } = useDashboardWidgets(undefined, true);
  const updateWidget = useUpdateDashboardWidget();
  const reorderWidgets = useReorderDashboardWidgets();
  const [localWidgets, setLocalWidgets] = useState<typeof widgets>([]);

  const handleToggleVisibility = async (widgetId: string, currentVisibility: boolean) => {
    try {
      await updateWidget.mutateAsync({ id: widgetId, updates: { isVisible: !currentVisibility } });
      toast.success("Widget visibility updated");
    } catch (error) {
      toast.error("Failed to update widget");
    }
  };

  const handleMoveUp = async (index: number) => {
    if (!widgets || index === 0) return;
    const newOrder = widgets.map((w, i) => ({
      id: w.id,
      sortOrder: i === index ? index - 1 : i === index - 1 ? index : i,
    }));
    try {
      await reorderWidgets.mutateAsync(newOrder);
      toast.success("Widget order updated");
    } catch (error) {
      toast.error("Failed to reorder widgets");
    }
  };

  const handleMoveDown = async (index: number) => {
    if (!widgets || index === widgets.length - 1) return;
    const newOrder = widgets.map((w, i) => ({
      id: w.id,
      sortOrder: i === index ? index + 1 : i === index + 1 ? index : i,
    }));
    try {
      await reorderWidgets.mutateAsync(newOrder);
      toast.success("Widget order updated");
    } catch (error) {
      toast.error("Failed to reorder widgets");
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4" data-testid="loading-widgets">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="flex items-center justify-between p-4 border rounded-lg">
            <div className="flex items-center gap-4">
              <div className="flex flex-col gap-1"><Skeleton className="h-6 w-6" /><Skeleton className="h-6 w-6" /></div>
              <div className="space-y-2"><Skeleton className="h-5 w-48" /><Skeleton className="h-4 w-64" /></div>
            </div>
            <Skeleton className="h-8 w-8 rounded" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">Configure which widgets appear on the dashboard and their order.</p>
        <Button variant="outline" size="sm" onClick={() => refetch()} data-testid="button-refresh-widgets">
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>
      
      <div className="space-y-2">
        {widgets?.map((widget, index) => (
          <div
            key={widget.id}
            className={cn(
              "flex items-center justify-between p-4 border rounded-lg bg-white",
              !widget.isVisible && "opacity-60 bg-gray-50"
            )}
            data-testid={`widget-config-${widget.widgetKey}`}
          >
            <div className="flex items-center gap-4">
              <div className="flex flex-col gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => handleMoveUp(index)}
                  disabled={index === 0}
                  data-testid={`button-move-up-${widget.widgetKey}`}
                  aria-label="Move widget up"
                >
                  <ArrowUp className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => handleMoveDown(index)}
                  disabled={index === (widgets?.length || 0) - 1}
                  data-testid={`button-move-down-${widget.widgetKey}`}
                  aria-label="Move widget down"
                >
                  <ArrowDown className="h-3 w-3" />
                </Button>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{widget.title}</span>
                  <Badge variant="outline" className="text-xs">{widget.widgetType}</Badge>
                  <Badge variant="secondary" className="text-xs">{widget.category}</Badge>
                </div>
                <p className="text-sm text-gray-500">{widget.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <Badge variant="outline">{widget.size}</Badge>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => handleToggleVisibility(widget.id, widget.isVisible || false)}
                data-testid={`button-toggle-${widget.widgetKey}`}
                aria-label={widget.isVisible ? "Hide widget" : "Show widget"}
              >
                {widget.isVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-gray-400" />}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SystemSettings() {
  const { isDemoMode, isLoading: demoLoading } = useDemoMode();
  const { toggle: toggleDemoMode, isPending: isToggling } = useToggleDemoMode();

  const handleToggleDemoMode = async () => {
    try {
      toggleDemoMode();
      toast.success(isDemoMode ? "Demo mode disabled" : "Demo mode enabled");
    } catch (error) {
      toast.error("Failed to toggle demo mode");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between p-4 border rounded-lg">
        <div className="space-y-1">
          <Label htmlFor="demo-mode" className="text-base font-medium">Demo Mode</Label>
          <p className="text-sm text-gray-500">
            When enabled, the system simulates agent activity for demonstration purposes.
          </p>
        </div>
        <Switch
          id="demo-mode"
          checked={isDemoMode}
          onCheckedChange={handleToggleDemoMode}
          disabled={demoLoading || isToggling}
          data-testid="switch-demo-mode"
        />
      </div>

      <AutonomySettings />
    </div>
  );
}

function AutonomySettings() {
  const queryClient = useQueryClient();
  const config = useCompanyConfig();
  const [saving, setSaving] = useState<string | null>(null);

  const OPTIONS: Array<{ value: 'off' | 'hitl' | 'hootl' | 'auto'; label: string; description: string }> = [
    { value: 'off', label: 'Off (label only)', description: 'Phase 1: routing labels show "manual" intent. Underlying agent behavior is unchanged in this phase — Phase 2 will enforce.' },
    { value: 'hitl', label: 'HITL — Human in the loop (label only)', description: 'Phase 1: labels reflect the existing default — agents propose, humans approve. (Active default)' },
    { value: 'hootl', label: 'HOOTL — Human on the loop (label only)', description: 'Phase 1: labels reflect the existing self-approval rule (severity ≤ medium AND confidence ≥ 90%). Phase 2 will widen the rule.' },
    { value: 'auto', label: 'Full autonomy (label only)', description: 'Phase 1: labels reflect "full auto" intent. Underlying agent behavior is unchanged — Phase 2 will enforce.' },
  ];

  const handleSelect = async (mode: 'off' | 'hitl' | 'hootl' | 'auto') => {
    if (!config?.id || config.isDefault) {
      toast.error('No active tenant configuration. Apply a white-label config first.');
      return;
    }
    if (mode === config.autonomyMode) return;
    setSaving(mode);
    try {
      const res = await tenantFetch(`/api/white-label/config/${config.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autonomyMode: mode }),
      });
      if (!res.ok) throw new Error(await res.text());
      await queryClient.invalidateQueries({ queryKey: ['/api/white-label/active'] });
      toast.success(`Autonomy mode set to ${mode.toUpperCase()}`);
    } catch (e: any) {
      toast.error(`Failed to save autonomy mode: ${e?.message ?? e}`);
    } finally {
      setSaving(null);
    }
  };

  const current = config?.autonomyMode ?? 'hitl';
  const disabled = !config?.id || config.isDefault;

  return (
    <div className="p-4 border rounded-lg space-y-3" data-testid="autonomy-settings">
      <div className="space-y-1">
        <Label className="text-base font-medium">Agent Autonomy Mode</Label>
        <p className="text-sm text-gray-500">
          Controls how agent decisions are labeled across the dashboard. The current mode is shown next to every agent action so reviewers can see at a glance whether a human, an agent self-approval, or an agent-to-agent escalation made the call.
        </p>
        {disabled && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1">
            Apply a white-label tenant configuration first to change autonomy mode.
          </p>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3">
        {OPTIONS.map((opt) => {
          const selected = current === opt.value;
          const isSaving = saving === opt.value;
          return (
            <button
              type="button"
              key={opt.value}
              onClick={() => handleSelect(opt.value)}
              disabled={disabled || isSaving || !!saving}
              data-testid={`autonomy-mode-${opt.value}`}
              className={cn(
                'text-left p-3 rounded-lg border transition-colors',
                selected
                  ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200'
                  : 'border-gray-200 bg-white hover:bg-gray-50',
                (disabled || !!saving) && 'opacity-60 cursor-not-allowed',
              )}
            >
              <div className="flex items-center gap-2">
                <div className={cn('h-3 w-3 rounded-full border', selected ? 'bg-indigo-600 border-indigo-600' : 'border-gray-400')} />
                <div className="font-semibold text-sm text-gray-900">{opt.label}</div>
                {selected && <Badge className="bg-indigo-600 text-white text-[10px]">Active</Badge>}
                {isSaving && <Loader2 className="h-3 w-3 animate-spin text-indigo-600" />}
              </div>
              <p className="text-xs text-gray-600 mt-1.5 leading-snug">{opt.description}</p>
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-gray-500 mt-2">
        This setting is read-only routing in Phase 1: it changes how decisions are labeled and explained, not the underlying policy. The reactive metric monitor still self-approves only severity ≤ medium with confidence ≥ 90%.
      </p>
    </div>
  );
}

function APIKeySettings() {
  const [anthropicKey, setAnthropicKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<'unknown' | 'valid' | 'invalid' | 'checking'>('unknown');
  const [isSaving, setIsSaving] = useState(false);

  const checkKeyStatus = async () => {
    setKeyStatus('checking');
    try {
      const res = await tenantFetch('/api/ai/check-key');
      const data = await res.json();
      setKeyStatus(data.valid ? 'valid' : 'invalid');
    } catch {
      setKeyStatus('unknown');
    }
  };

  useEffect(() => {
    checkKeyStatus();
  }, []);

  const handleSaveKey = async () => {
    if (!anthropicKey.trim()) {
      toast.error("Please enter an API key");
      return;
    }
    
    setIsSaving(true);
    try {
      const res = await tenantFetch('/api/admin/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'ANTHROPIC_API_KEY', value: anthropicKey })
      });
      
      if (res.ok) {
        toast.success("API key saved successfully. Restart the application to apply changes.");
        setAnthropicKey("");
        checkKeyStatus();
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to save API key");
      }
    } catch {
      toast.error("Failed to save API key");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-4 border rounded-lg space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Label className="text-base font-medium">Anthropic API Key</Label>
              {keyStatus === 'checking' && (
                <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
              )}
              {keyStatus === 'valid' && (
                <Badge variant="default" className="bg-green-500">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Configured
                </Badge>
              )}
              {keyStatus === 'invalid' && (
                <Badge variant="destructive">
                  <XCircle className="h-3 w-3 mr-1" />
                  Not Configured
                </Badge>
              )}
            </div>
            <p className="text-sm text-gray-500">
              Required for AI Executive Summary, AI insights, and intelligent analysis features.
            </p>
          </div>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={checkKeyStatus}
            disabled={keyStatus === 'checking'}
            data-testid="button-check-api-key"
          >
            <RefreshCw className={cn("h-4 w-4 mr-1", keyStatus === 'checking' && "animate-spin")} />
            Check Status
          </Button>
        </div>
        
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Input
              type={showKey ? "text" : "password"}
              placeholder="sk-ant-api03-..."
              value={anthropicKey}
              onChange={(e) => setAnthropicKey(e.target.value)}
              className="pr-10"
              data-testid="input-anthropic-key"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
              onClick={() => setShowKey(!showKey)}
              data-testid="button-toggle-key-visibility"
              aria-label={showKey ? "Hide API key" : "Show API key"}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          </div>
          <Button 
            onClick={handleSaveKey}
            disabled={isSaving || !anthropicKey.trim()}
            data-testid="button-save-api-key"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Key
          </Button>
        </div>
        
        <p className="text-xs text-gray-400">
          Get your API key from{" "}
          <a 
            href="https://console.anthropic.com/settings/keys" 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-blue-500 hover:underline"
          >
            console.anthropic.com
          </a>
        </p>
      </div>

      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
        <div className="flex items-start gap-3">
          <Key className="h-5 w-5 text-amber-600 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-amber-800">Security Note</p>
            <p className="text-xs text-amber-700">
              API keys are stored securely as environment secrets. After saving a new key, 
              you may need to restart the application for changes to take effect.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function PortfolioStats() {
  const { data: metrics, isLoading, refetch } = usePortfolioMetrics();

  if (isLoading) {
    return (
      <div className="space-y-4" data-testid="loading-metrics">
        <div className="flex justify-between items-center"><Skeleton className="h-4 w-48" /><Skeleton className="h-8 w-24 rounded" /></div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <Card key={i}><CardContent className="p-4 space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-16" /></CardContent></Card>)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">Real-time calculated metrics from project data.</p>
        <Button variant="outline" size="sm" onClick={() => refetch()} data-testid="button-refresh-metrics">
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>
      
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Projects</CardDescription>
            <CardTitle className="text-2xl">{metrics?.summary.totalProjects}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Budget Utilization</CardDescription>
            <CardTitle className="text-2xl">{metrics?.financial.budgetUtilization == null ? "Not available" : `${metrics.financial.budgetUtilization}%`}</CardTitle>
            <CardDescription>{metrics?.financial.budgetSummary ? formatBudgetAggregate(metrics.financial.budgetSummary) : 'Budget units pending'}</CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Average expected ROI (unweighted planning estimates)</CardDescription>
            <CardTitle className="text-2xl">{!Number.isFinite(metrics?.financial.expectedROI?.value) ? "Awaiting entry" : `${metrics!.financial.expectedROI!.value!.toFixed(2)}%`}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Health Score</CardDescription>
            <CardTitle className="text-2xl">{metrics?.performance.healthScore == null ? "Not assessed" : `${metrics.performance.healthScore}%`}</CardTitle>
            <CardDescription>Green / {metrics?.performance.healthDenominator ?? 0} assessed; planning and unassessed excluded</CardDescription>
          </CardHeader>
        </Card>
      </div>

      <Card className="border-l-4 border-l-red-500" data-testid="card-budget-at-risk">
        <CardHeader className="pb-2">
          <CardDescription>Budget at Risk</CardDescription>
          <CardTitle className="text-2xl" data-testid="text-budget-at-risk">
            {metrics?.financial.budgetAtRiskSummary ? formatBudgetAggregate(metrics.financial.budgetAtRiskSummary) : "Awaiting entry"}
          </CardTitle>
          <p className="text-xs text-gray-500" data-testid="text-budget-at-risk-detail">
            Recorded estimated costs of {metrics?.financial.budgetAtRiskEpicCount ?? 0} amber/red epics. Explicit units only; no FX or inferred loss.
          </p>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-3 gap-4">
        <Card className="border-l-4 border-l-green-500">
          <CardHeader className="pb-2">
            <CardDescription>Green Projects</CardDescription>
            <CardTitle className="text-xl">{metrics?.summary.projectsByStatus.green}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <CardHeader className="pb-2">
            <CardDescription>Amber Projects</CardDescription>
            <CardTitle className="text-xl">{metrics?.summary.projectsByStatus.amber}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="border-l-4 border-l-red-500">
          <CardHeader className="pb-2">
            <CardDescription>Red Projects</CardDescription>
            <CardTitle className="text-xl">{metrics?.summary.projectsByStatus.red}</CardTitle>
            <CardDescription>{metrics?.summary.projectsByStatus.planning ?? 0} planning · {metrics?.summary.projectsByStatus.unknown ?? 0} unassessed · {metrics?.summary.projectsByStatus.other ?? 0} other neutral</CardDescription>
          </CardHeader>
        </Card>
      </div>

      <p className="text-xs text-gray-400">
        Last calculated: {metrics?.lastCalculated ? new Date(metrics.lastCalculated).toLocaleString() : 'N/A'}
      </p>
    </div>
  );
}

function DataExport() {
  const { data: jobs = [], isLoading, refetch } = useExportJobs();
  const createExport = useCreateExportJob();

  const handleExport = async (exportType: 'projects' | 'metrics' | 'reports' | 'full_backup', format: 'csv' | 'json') => {
    try {
      await createExport.mutateAsync({ exportType, format });
      toast.success(`Export job created. Check back in a moment.`);
      setTimeout(() => refetch(), 3000);
    } catch (error) {
      toast.error("Failed to create export job");
    }
  };

  const recentJobs = jobs.slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <h3 className="font-medium">Export Data</h3>
        <p className="text-sm text-gray-600">Download your data in various formats for backup or analysis.</p>
        
        <div className="grid grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Projects</CardTitle>
              <CardDescription className="text-xs">Export all project data</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => handleExport('projects', 'csv')}
                disabled={createExport.isPending}
                data-testid="button-export-projects-csv"
              >
                <FileSpreadsheet className="h-4 w-4 mr-1" />
                CSV
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => handleExport('projects', 'json')}
                disabled={createExport.isPending}
                data-testid="button-export-projects-json"
              >
                <FileJson className="h-4 w-4 mr-1" />
                JSON
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Metrics</CardTitle>
              <CardDescription className="text-xs">Export VRO metrics data</CardDescription>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => handleExport('metrics', 'csv')}
                disabled={createExport.isPending}
                data-testid="button-export-metrics-csv"
              >
                <FileSpreadsheet className="h-4 w-4 mr-1" />
                CSV
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => handleExport('metrics', 'json')}
                disabled={createExport.isPending}
                data-testid="button-export-metrics-json"
              >
                <FileJson className="h-4 w-4 mr-1" />
                JSON
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-medium">Recent Exports</h3>
          <Button variant="ghost" size="sm" onClick={() => refetch()} data-testid="button-refresh-exports">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
        
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
          </div>
        ) : recentJobs.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">No exports yet. Create one above.</p>
        ) : (
          <div className="space-y-2">
            {recentJobs.map(job => (
              <div 
                key={job.id} 
                className="flex items-center justify-between p-3 border rounded-lg bg-white"
                data-testid={`export-job-${job.id}`}
              >
                <div className="flex items-center gap-3">
                  {job.format === 'json' ? (
                    <FileJson className="h-5 w-5 text-blue-500" />
                  ) : (
                    <FileSpreadsheet className="h-5 w-5 text-green-500" />
                  )}
                  <div>
                    <p className="font-medium text-sm capitalize">{job.exportType}</p>
                    <p className="text-xs text-gray-500">
                      {job.createdAt ? new Date(job.createdAt).toLocaleString() : 'Just now'}
                      {job.rowCount && ` • ${job.rowCount} rows`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge 
                    variant={job.status === 'completed' ? 'default' : job.status === 'failed' ? 'destructive' : 'secondary'}
                  >
                    {job.status}
                  </Badge>
                  {job.status === 'completed' && (
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => window.open(`/api/export-jobs/${job.id}/download`, '_blank')}
                      data-testid={`button-download-${job.id}`}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const [location, setLocation] = useLocation();
  const capabilities = useCapabilities();
  const canManagePlatform = capabilities.canManagePlatform;
  const returnToWorkbench = new URLSearchParams(location.split("?")[1] || "").get("from") === "value-office";
  const backPath = returnToWorkbench ? "/value-office" : "/dashboard";
  
  return (
    <div>
      <RouteBreadcrumb />
      <div className="container mx-auto py-8 px-4 max-w-4xl">
      <div className="flex items-center gap-3 mb-6">
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={() => setLocation(backPath)}
          className="mr-2"
          data-testid="button-back"
          aria-label="Go back to dashboard"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <Settings className="h-8 w-8 text-[var(--color-brand-primary)]" />
        <div>
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="text-gray-500">Configure dashboard and system settings</p>
        </div>
        <Button
          variant="outline"
          className="ml-auto"
          onClick={() => setLocation(`/white-label/switch?returnTo=${encodeURIComponent(backPath)}`)}
          data-testid="button-switch-company-settings"
        >
          <ArrowLeftRight className="mr-2 h-4 w-4" />
          Switch Company
        </Button>
      </div>

      {!canManagePlatform && (
        <Alert className="mb-6" data-testid="settings-read-only-notice">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Platform settings are read-only</AlertTitle>
          <AlertDescription>Metrics and existing exports remain available. System, API key, widget, and white-label configuration requires separate platform administrator access.</AlertDescription>
        </Alert>
      )}
      <Tabs defaultValue={canManagePlatform ? "widgets" : "metrics"} className="space-y-6">
        <TabsList className={cn("grid w-full", canManagePlatform ? "grid-cols-6" : "grid-cols-2")}>
          {canManagePlatform && (
          <TabsTrigger value="widgets" className="flex items-center gap-2" data-testid="tab-widgets">
            <Layout className="h-4 w-4" />
            Widgets
          </TabsTrigger>
          )}
          <TabsTrigger value="metrics" className="flex items-center gap-2" data-testid="tab-metrics">
            <Database className="h-4 w-4" />
            Metrics
          </TabsTrigger>
          <TabsTrigger value="export" className="flex items-center gap-2" data-testid="tab-export">
            <Download className="h-4 w-4" />
            Export
          </TabsTrigger>
          {canManagePlatform && <TabsTrigger value="api-keys" className="flex items-center gap-2" data-testid="tab-api-keys">
            <Key className="h-4 w-4" />
            API Keys
          </TabsTrigger>}
          {canManagePlatform && <TabsTrigger value="system" className="flex items-center gap-2" data-testid="tab-system">
            <Activity className="h-4 w-4" />
            System
          </TabsTrigger>}
          {canManagePlatform && <TabsTrigger value="white-label" className="flex items-center gap-2" data-testid="tab-white-label">
            <Sparkles className="h-4 w-4" />
            White-Label
          </TabsTrigger>}
        </TabsList>

        {canManagePlatform && <TabsContent value="widgets">
          <Card>
            <CardHeader>
              <CardTitle>Dashboard Widget Configuration</CardTitle>
              <CardDescription>
                Control which widgets appear on the dashboard and their display order.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <WidgetConfiguration />
            </CardContent>
          </Card>
        </TabsContent>}

        <TabsContent value="metrics">
          <Card>
            <CardHeader>
              <CardTitle>Calculated Portfolio Metrics</CardTitle>
              <CardDescription>
                These metrics are calculated in real-time from your project data.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PortfolioStats />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="export">
          <Card>
            <CardHeader>
              <CardTitle>Data Export</CardTitle>
              <CardDescription>
                Export your project and metrics data for backup or external analysis.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DataExport />
            </CardContent>
          </Card>
        </TabsContent>

        {canManagePlatform && <TabsContent value="api-keys">
          <Card>
            <CardHeader>
              <CardTitle>API Key Management</CardTitle>
              <CardDescription>
                Configure API keys for AI features and external integrations.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <APIKeySettings />
            </CardContent>
          </Card>
        </TabsContent>}

        {canManagePlatform && <TabsContent value="system">
          <Card>
            <CardHeader>
              <CardTitle>System Settings</CardTitle>
              <CardDescription>
                Configure system-wide settings and feature toggles.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SystemSettings />
              <div className="mt-6 pt-6 border-t">
                <h3 className="font-semibold mb-1">AI cost controls</h3>
                <p className="text-sm text-muted-foreground mb-3">Cap Perplexity / Anthropic spend: toggle the Data Quality Agent, set cache TTLs, and clear cached AI answers.</p>
                <a href="/admin/ai-cost-settings" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline" data-testid="link-ai-cost-settings">
                  Open AI cost controls →
                </a>
              </div>
            </CardContent>
          </Card>
        </TabsContent>}

        {canManagePlatform && <TabsContent value="white-label">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-purple-500" />
                White-Label Configuration
              </CardTitle>
              <CardDescription>
                Set up this dashboard for a new corporate client. The wizard uses AI to research the company, pull data from public filings, and rebuild the entire dashboard with the new client's branding, structure, and projects.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="bg-gradient-to-br from-blue-50 to-purple-50 rounded-xl p-6 border border-blue-200">
                  <h3 className="font-semibold text-lg mb-2">AI-Powered Client Setup</h3>
                  <p className="text-sm text-gray-600 mb-4">
                    Enter a company name and our AI will research their annual reports, 10-K filings, sustainability data, organizational structure, and strategic plan. You can also upload additional documents for more accurate results.
                  </p>
                  <div className="grid grid-cols-2 gap-3 mb-6 text-sm text-gray-500">
                    <div className="flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> Auto-detect brand colors & logo</div>
                    <div className="flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> Generate 21+ transformation projects</div>
                    <div className="flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> Map divisions & business units</div>
                    <div className="flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> Create project dependencies</div>
                    <div className="flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> Extract financial KPIs & metrics</div>
                    <div className="flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-500" /> Import sustainability & ESG data</div>
                  </div>
                  <Button
                    onClick={() => setLocation("/white-label")}
                    className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
                    data-testid="button-launch-wizard"
                  >
                    <Sparkles className="h-4 w-4 mr-2" />
                    Launch White-Label Wizard
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>}
      </Tabs>
    </div>
    </div>
  );
}
