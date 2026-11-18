import { useState, useEffect } from 'react';
import { SavedTenantRecords } from "@/components/SavedTenantRecords";
import { BupaGroupReportPanel } from "@/components/BupaGroupReportPanel";
import { Link, useLocation } from 'wouter';
import { useCompanyConfig } from '@/lib/company-config-context';
import { projectDetailPath } from '@/lib/projectNavigation';
import { usePageContext } from '@/contexts/PageContext';
import {
  Shield, AlertTriangle, AlertCircle, RefreshCw, Brain,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AgentSidebar, MobileMenuButton } from '@/components/AgentSidebar';
import { RouteBreadcrumb } from '@/components/RouteBreadcrumb';
import { CompanyLogo } from '@/components/CompanyLogo';
import { useRiskData } from '@/hooks/useCompanyData';
import { useSimulation } from '@/contexts/SimulationContext';
import { agentColors } from '@/lib/designTokens';
import { DashboardShell } from '@/components/agent-first/DashboardShell';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import { AgentCommentary } from '@/components/agent-first/AgentCommentary';
import { GenerativeWidget } from '@/components/agent-first/GenerativeWidget';
import { PendingInterventionsSidecar } from '@/components/PendingInterventionsSidecar';
import { HitlAccordion } from '@/components/HitlAccordion';
import { ActionItemsPanel } from '@/components/ActionItemsPanel';
import { AiopsLinkedActionBanner } from '@/components/AiopsLinkedActionBanner';
import RiskCenter from '@/pages/RiskCenter';
import { FitText, FitTextGroup } from '@/components/FitText';

function NavBar() {
  return (
    <header className="h-16 border-b border-border bg-white flex items-center px-4 md:px-8 justify-between sticky top-0 z-50">
      <div className="flex items-center gap-4 md:gap-8">
        <MobileMenuButton />
        <Link href="/">
          <CompanyLogo size="md" className="cursor-pointer whitespace-nowrap" />
        </Link>
        <nav className="hidden md:flex gap-6">
          <Link href="/dashboard" className="text-sm font-medium text-[var(--color-brand-primary)]">
            Dashboard
          </Link>
        </nav>
      </div>
    </header>
  );
}

function ViewModeToggle({
  viewMode,
  setViewMode,
}: {
  viewMode: string;
  setViewMode: (v: 'realtime' | 'snapshot') => void;
}) {
  return (
    <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1">
      <button
        onClick={() => setViewMode('realtime')}
        className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${viewMode === 'realtime' ? 'bg-white shadow-sm text-green-700' : 'text-gray-500'}`}
        data-testid="btn-realtime"
      >
        Real-time
      </button>
      <button
        onClick={() => setViewMode('snapshot')}
        className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${viewMode === 'snapshot' ? 'bg-white shadow-sm text-blue-700' : 'text-gray-500'}`}
        data-testid="btn-snapshot"
      >
        Historical Trend
      </button>
    </div>
  );
}

interface SubRisk {
  name?: string;
  severity?: string;
}
interface RiskCategory {
  id?: string;
  name?: string;
  subRisks?: SubRisk[];
}

export default function RiskDashboard() {
  const { dataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const { companyName } = useCompanyConfig();
  const [, navigate] = useLocation();

  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'risk',
      entityName: 'Risk Intelligence Center',
      breadcrumb: ['Dashboard', 'Risk'],
    });
  }, [setPageContext]);

  const { data: riskData, isLoading, error } = useRiskData();

  const categories: RiskCategory[] = (riskData?.categories ?? []) as RiskCategory[];
  const allSubRisks: SubRisk[] = categories.flatMap((c) => c.subRisks ?? []);
  const totalRisks = allSubRisks.length;
  const highSeverity = allSubRisks.filter((r) => r.severity === 'high').length;
  const mediumSeverity = allSubRisks.filter((r) => r.severity === 'medium').length;
  const lowSeverity = allSubRisks.filter((r) => r.severity === 'low').length;
  const emergingRisks = (riskData?.emergingRisks?.keyEmergingRisks ?? []).length as number;
  const climateCats = (riskData?.climateRiskCategories ?? []).length as number;
  const categoryCount = categories.length;

  const heroPrompt =
    `Compose a chart that shows ${companyName}'s enterprise risk distribution by severity ` +
    `(${highSeverity} high · ${mediumSeverity} medium · ${lowSeverity} low across ${categoryCount} categories) ` +
    `for the Risk Agent. Use a donut/pie chart with red/amber/green. Include a 1-2 sentence Risk Agent ` +
    `commentary on which severity bucket needs attention next and which risk category is most exposed.`;

  const titleSlot = (
    <>
      <Shield className="h-5 w-5 text-red-600" />
      <Badge className="bg-green-100 text-green-700 gap-1">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
        </span>
        Live
      </Badge>
      <Badge variant="outline">{dataMode} Mode</Badge>
      <Badge
        variant="outline"
        className="text-[10px] border-0"
        style={{ background: agentColors.surface, color: agentColors.text }}
      >
        <Brain className="h-3 w-3 mr-1" /> Risk Agent
      </Badge>
    </>
  );

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb />

      <div className="flex">
        <AgentSidebar />

        <main className="flex-1 px-4 md:px-8 py-8 min-w-0">
          <SavedTenantRecords module="risk" />
          <BupaGroupReportPanel section="risk" />
          {isLoading ? (
            <div className="space-y-8" data-testid="loading-risk">
              <div className="flex items-center gap-3 mb-2">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="space-y-2">
                  <Skeleton className="h-7 w-64" />
                  <Skeleton className="h-4 w-48" />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <Card key={i}>
                    <CardContent className="p-4 space-y-3">
                      <Skeleton className="h-3 w-20" />
                      <Skeleton className="h-7 w-24" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ) : error ? (
            <Alert variant="destructive" data-testid="error-risk">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load Risk data</AlertTitle>
              <AlertDescription className="flex items-center justify-between">
                <span>{error instanceof Error ? error.message : 'An unexpected error occurred.'}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.location.reload()}
                  className="ml-4 shrink-0"
                >
                  <RefreshCw className="h-4 w-4 mr-1" /> Retry
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <DashboardShell
              title="Risk Intelligence Center"
              subtitle={`Enterprise risk register, three-lines-of-defence, emerging signals, and the policy library across ${companyName}.`}
              titleSlot={titleSlot}
              actions={<ViewModeToggle viewMode={viewMode} setViewMode={setViewMode} />}
              hero={
                <GenerativeWidget
                  id={`risk-hero-${dataMode}`}
                  endpoint="/api/agent/widget"
                  prompt={heroPrompt}
                  context={{
                    mode: dataMode.toLowerCase(),
                    agent: 'risk',
                    companyName,
                    kpis: {
                      categoryCount,
                      totalRisks,
                      highSeverity,
                      mediumSeverity,
                      lowSeverity,
                      emergingRisks,
                      climateCats,
                    },
                  }}
                  initialTitle="Composing risk severity distribution…"
                  testId="generative-widget-risk-hero"
                />
              }
              sidecar={
                <PendingInterventionsSidecar
                  agent="Risk"
                  onNavigateToProject={(id) => navigate(projectDetailPath(id))}
                />
              }
              testId="dashboard-risk"
            >
              <HitlAccordion agent="Risk" onNavigateToProject={(id) => navigate(projectDetailPath(id))} />
              <AiopsLinkedActionBanner />
              <ActionItemsPanel title="Risk Items Needing Attention" agentFilter="Risk" />

              <FitTextGroup>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4" data-testid="risk-kpi-strip">
                  <Card data-testid="metric-risk-categories">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-gray-500">Risk Categories</p>
                          <FitText className="font-bold text-gray-900" maxFontSize={24}>{categoryCount}</FitText>
                        </div>
                        <Shield className="h-8 w-8 text-gray-200 flex-shrink-0 ml-2" />
                      </div>
                      <p className="text-xs text-gray-500 mt-2">enterprise risk domains</p>
                    </CardContent>
                  </Card>
                  <Card data-testid="metric-risk-high">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-gray-500">High Severity</p>
                          <FitText className="font-bold text-red-600" maxFontSize={24} data-testid="text-risk-high-count">
                            {highSeverity}
                          </FitText>
                        </div>
                        <AlertTriangle className="h-8 w-8 text-red-200 flex-shrink-0 ml-2" />
                      </div>
                      <p className="text-xs text-gray-500 mt-2">of {totalRisks} sub-risks</p>
                    </CardContent>
                  </Card>
                  <Card data-testid="metric-risk-emerging">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-gray-500">Emerging Risks</p>
                          <FitText className="font-bold text-amber-600" maxFontSize={24}>{emergingRisks}</FitText>
                        </div>
                        <AlertCircle className="h-8 w-8 text-amber-200 flex-shrink-0 ml-2" />
                      </div>
                      <p className="text-xs text-gray-500 mt-2">on the agent's watchlist</p>
                    </CardContent>
                  </Card>
                  <Card data-testid="metric-risk-climate">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-gray-500">Climate Exposures</p>
                          <FitText className="font-bold text-emerald-600" maxFontSize={24}>{climateCats}</FitText>
                        </div>
                        <Brain className="h-8 w-8 text-emerald-200 flex-shrink-0 ml-2" />
                      </div>
                      <p className="text-xs text-gray-500 mt-2">climate-linked categories</p>
                    </CardContent>
                  </Card>
                </div>
              </FitTextGroup>

              <AgentCommentary
                agentName="Risk Agent"
                commentary={
                  highSeverity > 0
                    ? `${highSeverity} of ${totalRisks} tracked sub-risks across ${companyName}'s ${categoryCount} categories are flagged high-severity. Combined with ${emergingRisks} emerging signals on the watchlist, the priority is the high-severity bucket — those entries are where I would propose the next round of mitigations and where Governance Agent will need policy coverage confirmed.`
                    : `No high-severity sub-risks are open across ${companyName}'s ${categoryCount} categories. ${emergingRisks} emerging signals remain on the watchlist; I am tracking those for promotion if their likelihood or impact crosses the threshold.`
                }
                reasoning={`High-severity count is the number of sub-risks tagged \`severity: 'high'\` across all ${categoryCount} categories. Emerging risks come from the \`emergingRisks.keyEmergingRisks\` watchlist; climate exposures from \`climateRiskCategories\`. Tenant-scoped via the active configId.`}
                sources={[
                  { label: 'Enterprise risk register', caption: `${categoryCount} categories · ${totalRisks} sub-risks` },
                  { label: 'Emerging risk watchlist', caption: `${emergingRisks} signals` },
                  { label: 'Governance Agent cross-signal', caption: 'policy coverage overlay' },
                ]}
                confidence={highSeverity > 0 ? 0.83 : 0.76}
                testId="agent-commentary-risk-headline"
              />

              <AgentWidgetCard
                title="Risk Register"
                subtitle="Categories, three-lines-of-defence, emerging risks, climate exposure, AI alerts, and the policy library"
                icon={<Shield className="h-4 w-4" />}
                badges={
                  <Badge variant="outline" className="text-[10px]">
                    {categoryCount} categories
                  </Badge>
                }
                testId="card-risk-register"
              >
                <RiskCenter embedded />
              </AgentWidgetCard>
            </DashboardShell>
          )}
        </main>
      </div>
    </div>
  );
}
