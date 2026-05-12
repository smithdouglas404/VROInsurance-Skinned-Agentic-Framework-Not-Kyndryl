import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useSearch } from "wouter";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { usePageContext } from "@/contexts/PageContext";
import { ArrowLeft, Shield, AlertTriangle, TrendingUp, CreditCard, Droplets, Settings, Eye, Users, FileText, Plus, Trash2, ExternalLink, Code2, BookOpen, Link2 } from "lucide-react";
import { DrillDownDrawer } from '@/components/DrillDownDrawer';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAIAlerts, useRiskData } from "@/hooks/useCompanyData";
import { useCompanyConfig } from "@/lib/company-config-context";
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ScatterChart, Scatter, ZAxis, Cell } from "recharts";

interface RiskCenterProps {
  /**
   * When true, RiskCenter renders only the tabs + drill-down drawer, omitting
   * its own outer chrome (min-h-screen wrapper, RouteBreadcrumb, slate header
   * and the headline 3-lines-of-defence + risk radar overview). Use this when
   * embedding inside an agent-first DashboardShell that already provides hero
   * + governance overview widgets.
   */
  embedded?: boolean;
}

export default function RiskCenter({ embedded = false }: RiskCenterProps = {}) {
  const [currentPath, navigate] = useLocation();
  const isGovernanceRoute = currentPath.startsWith('/dashboard/governance');
  const searchString = useSearch();
  const { setPageContext } = usePageContext();
  const [selectedEntity, setSelectedEntity] = useState<{type: string; id: string} | null>(null);
  const [highlightedCategory, setHighlightedCategory] = useState<string | null>(null);
  const categoryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const handleDrillDown = (type: string, id: string) => setSelectedEntity({ type, id });
  const { data: aiAlerts = [] } = useAIAlerts() as { data: any[] };
  const { data: riskData = { categories: [], threeLines: [], overview: { largestExposures: [], cro: '' }, emergingRisks: { keyEmergingRisks: [], description: '' }, climateRiskCategories: [] } } = useRiskData() as { data: any };
  const { companyName } = useCompanyConfig();

  useEffect(() => {
    const params = new URLSearchParams(searchString);
    const highlight = params.get('highlight');
    if (highlight) {
      setHighlightedCategory(highlight);
      setTimeout(() => {
        const el = categoryRefs.current[highlight];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 300);
      const timer = setTimeout(() => setHighlightedCategory(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [searchString]);

  useEffect(() => {
    if (embedded) return;
    setPageContext({
      pageType: 'tool',
      entityId: isGovernanceRoute ? 'governance-and-risk' : 'risk-center',
      entityName: isGovernanceRoute ? 'Governance and Risk' : 'Risk Command Center',
      breadcrumb: ['Dashboard', isGovernanceRoute ? 'Governance and Risk' : 'Risk Center']
    });
  }, [setPageContext, isGovernanceRoute, embedded]);

  const riskAlerts = aiAlerts.filter(a => 
    a.title.toLowerCase().includes("risk") || 
    a.title.toLowerCase().includes("credit") || 
    a.title.toLowerCase().includes("longevity")
  );

  const categoryIcons: Record<string, React.ReactNode> = {
    "insurance": <Shield className="h-6 w-6" />,
    "market": <TrendingUp className="h-6 w-6" />,
    "credit": <CreditCard className="h-6 w-6" />,
    "liquidity": <Droplets className="h-6 w-6" />,
    "non-financial": <Settings className="h-6 w-6" />
  };

  const radarData = (riskData.categories as any[]).map((cat: any) => ({
    subject: cat.name.replace(" Risk", ""),
    severity: cat.subRisks.filter((r: any) => r.severity === "high").length * 30 + 
              cat.subRisks.filter((r: any) => r.severity === "medium").length * 20 +
              cat.subRisks.filter((r: any) => r.severity === "low").length * 10,
    fullMark: 100
  }));

  const emergingRisksData = (riskData.emergingRisks.keyEmergingRisks as any[]).map((risk: any) => ({
    name: risk.name,
    impact: risk.impact === "high" ? 90 : risk.impact === "medium" ? 60 : 30,
    probability: risk.probability === "high" ? 90 : risk.probability === "medium" ? 60 : 30,
    horizon: risk.horizon
  }));

  const headerSection = embedded ? null : (
    <>
      <RouteBreadcrumb />
      <header className="bg-gradient-to-r from-slate-800 to-slate-600 text-white shadow-lg">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-4">
            <Link href="/dashboard">
              <Button
                variant="ghost"
                size="icon"
                className="text-white hover:bg-slate-700"
                onClick={() => navigate('/dashboard')}
                data-testid="button-back"
                aria-label="Go back to dashboard"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <Shield className="h-8 w-8" />
                <h1 className="text-2xl font-bold" data-testid="text-page-title">Risk Command Center</h1>
              </div>
              <p className="text-slate-300 mt-1">{companyName} Risk Management Supplement | CRO: {riskData.overview.cro}</p>
            </div>
            <div className="text-right">
              <p className="text-slate-300 text-sm">Largest Exposures</p>
              <div className="flex gap-2 mt-1">
                {riskData.overview.largestExposures.map((exp: any, i: number) => (
                  <Badge key={i} className="bg-red-500">{exp}</Badge>
                ))}
              </div>
            </div>
          </div>
        </div>
      </header>
    </>
  );

  const overviewSection = embedded ? null : (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
      <Card className="lg:col-span-2 cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('governance', 'risk-governance-framework')} data-testid="card-risk-governance-framework">
            <CardHeader>
              <CardTitle>Enterprise Risk Governance Framework</CardTitle>
              <CardDescription>Risk governance model</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4">
                {(companyName?.toLowerCase().includes('burns')
                  ? [
                      { line: 1, name: 'Global Practices', role: 'Project risk ownership within engineering practices', accountable: 'Managing day-to-day delivery, schedule, safety and quality risks across Power, Oil-Gas-Chemicals, Water, Transportation, Construction and Federal practices' },
                      { line: 2, name: 'Enterprise Risk & Compliance', role: 'Independent oversight of enterprise risks and regulatory compliance', accountable: 'OSHA, FAR/DFARS, environmental permitting, ATO, SOC 2 and ESOP fiduciary oversight across the portfolio' },
                      { line: 3, name: 'Internal Audit', role: 'Independent assurance and validation', accountable: 'Effectiveness of risk management framework, internal controls, and ESOP plan compliance' },
                    ]
                  : riskData.threeLines).map((line: any) => (
                  <div 
                    key={line.line} 
                    className={`p-4 rounded-lg cursor-pointer hover:ring-2 hover:ring-blue-300 transition-all ${line.line === 1 ? "bg-blue-50 border-blue-200" : line.line === 2 ? "bg-amber-50 border-amber-200" : "bg-green-50 border-green-200"} border`}
                    onClick={(e) => { e.stopPropagation(); handleDrillDown('defence-line', `line-${line.line}`); }}
                    data-testid={`card-defence-line-${line.line}`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold ${line.line === 1 ? "bg-blue-600" : line.line === 2 ? "bg-amber-600" : "bg-green-600"}`}>
                        {line.line}
                      </span>
                      <span className="font-semibold">{line.name}</span>
                    </div>
                    <p className="text-sm text-gray-600">{line.role}</p>
                    <p className="text-xs text-gray-500 mt-2 italic">{line.accountable}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('risk-profile', 'radar-overview')} data-testid="card-risk-profile-radar">
            <CardHeader>
              <CardTitle>Risk Profile Radar</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <RadarChart data={radarData}>
                  <PolarGrid />
                  <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Radar name="Risk Severity" dataKey="severity" stroke="var(--color-brand-accent)" fill="var(--color-brand-accent)" fillOpacity={0.4} />
                </RadarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
    </div>
  );

  const tabsSection = (
    <Tabs defaultValue={new URLSearchParams(searchString).get('tab') || 'categories'} className="space-y-6">
          <TabsList className="bg-white shadow-sm">
            <TabsTrigger value="categories" data-testid="tab-categories">Risk Categories</TabsTrigger>
            <TabsTrigger value="emerging" data-testid="tab-emerging">Emerging Risks</TabsTrigger>
            <TabsTrigger value="climate" data-testid="tab-climate-risk">Climate Risk</TabsTrigger>
            <TabsTrigger value="alerts" data-testid="tab-risk-alerts">AI Risk Alerts ({riskAlerts.length})</TabsTrigger>
            <TabsTrigger value="policies" data-testid="tab-policies">Policy Library</TabsTrigger>
          </TabsList>

          <TabsContent value="categories" className="space-y-6">
            <div className="grid grid-cols-1 gap-6">
              {riskData.categories.map((category: any) => {
                // Category id may be a UUID-prefixed slug like "<configId>-rc-market".
                // Extract the short kind so the icon map ('market', 'credit', etc.) resolves.
                const iconKey = (category.id || '').split('-rc-').pop() || category.id;
                const cleanCompanyName = (companyName || '').trim();
                const stripCompanySuffix = (s: string) => {
                  if (!s) return s;
                  if (cleanCompanyName) {
                    const suffix = ` - ${cleanCompanyName}`;
                    if (s.endsWith(suffix)) return s.slice(0, -suffix.length);
                  }
                  // Also strip a generic " - <Anything PLC/Inc/Ltd/Group/Holdings>" tail
                  return s.replace(/\s+-\s+[^-]+(?:\s+(?:PLC|Inc\.?|Ltd\.?|Group|Holdings|Corporation|Corp\.?|SA|SE|AG|NV))\s*$/i, '');
                };
                return (
                <Card 
                  key={category.id}
                  ref={(el: HTMLDivElement | null) => { categoryRefs.current[category.id] = el; }}
                  className={`border-l-4 cursor-pointer hover:shadow-md transition-all duration-500 ${highlightedCategory === category.id ? 'ring-2 ring-blue-400 shadow-lg' : ''}`}
                  style={{ borderLeftColor: category.color }}
                  onClick={() => handleDrillDown('risk-category', category.id)}
                  data-testid={`card-risk-category-${category.id}`}
                >
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg shrink-0" style={{ backgroundColor: `${category.color}20`, color: category.color }}>
                        {categoryIcons[iconKey] || <Shield className="h-6 w-6" />}
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="truncate">{category.name}</CardTitle>
                        <CardDescription className="truncate">{category.subtitle}</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className={`grid grid-cols-1 ${category.subRisks.length > 1 ? 'md:grid-cols-2' : ''} gap-4`}>
                      {category.subRisks.map((risk: any, i: number) => {
                        const displayName = stripCompanySuffix(risk.name) || risk.name;
                        return (
                        <div 
                          key={i} 
                          className={`p-4 rounded-lg border cursor-pointer hover:ring-2 hover:ring-blue-300 transition-all min-w-0 ${risk.severity === "high" ? "border-red-200 bg-red-50" : risk.severity === "medium" ? "border-amber-200 bg-amber-50" : "border-green-200 bg-green-50"}`}
                          onClick={(e) => { e.stopPropagation(); handleDrillDown('sub-risk', `${category.id}-${i}`); }}
                          data-testid={`card-sub-risk-${category.id}-${i}`}
                        >
                          <div className="flex flex-col gap-2 mb-2">
                            <span className="font-medium text-sm leading-snug break-words" title={risk.name}>{displayName}</span>
                            <div className="flex flex-wrap gap-1">
                              <Badge variant={risk.severity === "high" ? "destructive" : risk.severity === "medium" ? "secondary" : "default"} className="text-xs whitespace-nowrap">
                                {risk.severity}
                              </Badge>
                              <Badge variant="outline" className={`text-xs whitespace-nowrap ${risk.trend === "worsening" ? "text-red-600" : risk.trend === "improving" ? "text-green-600" : risk.trend === "volatile" ? "text-amber-600" : ""}`}>
                                {risk.trend}
                              </Badge>
                            </div>
                          </div>
                          <p className="text-xs text-gray-600 leading-relaxed">{risk.description}</p>
                        </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent value="emerging" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('emerging-risk', 'radar-analysis')} data-testid="card-emerging-risk-radar">
                <CardHeader>
                  <CardTitle>Emerging Risk Radar</CardTitle>
                  <CardDescription>Impact vs Probability Analysis</CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                      <CartesianGrid />
                      <XAxis type="number" dataKey="probability" name="Probability" domain={[0, 100]} label={{ value: 'Probability', position: 'bottom' }} />
                      <YAxis type="number" dataKey="impact" name="Impact" domain={[0, 100]} label={{ value: 'Impact', angle: -90, position: 'left' }} />
                      <ZAxis range={[100, 400]} />
                      <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => {
                        if (payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-white p-2 border rounded shadow">
                              <p className="font-medium">{data.name}</p>
                              <p className="text-sm">Impact: {data.impact}%</p>
                              <p className="text-sm">Probability: {data.probability}%</p>
                              <p className="text-sm text-gray-500">Horizon: {data.horizon}</p>
                            </div>
                          );
                        }
                        return null;
                      }} />
                      <Scatter name="Emerging Risks" data={emergingRisksData} fill="var(--color-brand-accent)">
                        {emergingRisksData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.impact > 70 && entry.probability > 70 ? "#ef4444" : entry.impact > 50 || entry.probability > 50 ? "var(--color-semantic-warning-amber)" : "#22c55e"} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('emerging-risk', 'key-risks-list')} data-testid="card-key-emerging-risks">
                <CardHeader>
                  <CardTitle>Key Emerging Risks</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {riskData.emergingRisks.keyEmergingRisks.map((risk: any, i: number) => (
                      <div 
                        key={i} 
                        className={`p-4 rounded-lg border cursor-pointer hover:ring-2 hover:ring-blue-300 transition-all ${risk.impact === "high" && risk.probability === "high" ? "border-red-300 bg-red-50" : risk.impact === "high" || risk.probability === "high" ? "border-amber-300 bg-amber-50" : "border-gray-200"}`}
                        onClick={(e) => { e.stopPropagation(); handleDrillDown('emerging-risk', `emerging-${i}`); }}
                        data-testid={`card-emerging-risk-${i}`}
                      >
                        <div className="flex justify-between items-start">
                          <span className="font-medium">{risk.name}</span>
                          <div className="flex gap-1">
                            <Badge variant={risk.impact === "high" ? "destructive" : "secondary"}>
                              Impact: {risk.impact}
                            </Badge>
                            <Badge variant={risk.probability === "high" ? "destructive" : "outline"}>
                              Prob: {risk.probability}
                            </Badge>
                          </div>
                        </div>
                        <p className="text-sm text-gray-500 mt-1">Horizon: {risk.horizon}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="climate" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {riskData.climateRiskCategories.map((cat: any, i: number) => (
                <Card 
                  key={i} 
                  className={`border-t-4 cursor-pointer hover:shadow-md transition-shadow ${cat.type === "Transition Risk" ? "border-t-blue-500" : cat.type === "Physical Risk" ? "border-t-amber-500" : "border-t-purple-500"}`}
                  onClick={() => handleDrillDown('climate-risk', `climate-${i}`)}
                  data-testid={`card-climate-risk-${i}`}
                >
                  <CardHeader>
                    <CardTitle className="text-lg">{cat.type}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-gray-600 mb-4">{cat.description}</p>
                    <div className="space-y-2">
                      {cat.examples.map((ex: any, j: number) => (
                        <div 
                          key={j} 
                          className="flex items-center gap-2 cursor-pointer hover:bg-gray-100 p-1 rounded transition-colors"
                          onClick={(e) => { e.stopPropagation(); handleDrillDown('climate-example', `climate-${i}-example-${j}`); }}
                          data-testid={`card-climate-example-${i}-${j}`}
                        >
                          <AlertTriangle className={`h-4 w-4 ${cat.type === "Transition Risk" ? "text-blue-500" : cat.type === "Physical Risk" ? "text-amber-500" : "text-purple-500"}`} />
                          <span className="text-sm">{ex}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('climate-statement', 'climate-overview')} data-testid="card-climate-statement">
              <CardHeader>
                <CardTitle>Climate Risk Statement</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-gray-700 italic">
                    "The deterioration of the health of ecosystems on which we and all other species depend is the biggest challenge our generation faces. The potential physical impacts resulting from the changing climate, along with the necessary mitigating actions, have wide-ranging impacts."
                  </p>
                  <p className="text-sm text-gray-500 mt-2">— {companyName} Risk Management Supplement</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="alerts" className="space-y-4">
            {riskAlerts.length === 0 ? (
              <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => handleDrillDown('alerts', 'no-alerts')} data-testid="card-no-alerts">
                <CardContent className="py-12 text-center">
                  <Shield className="h-12 w-12 text-green-500 mx-auto mb-4" />
                  <p className="text-gray-500">No active risk alerts</p>
                </CardContent>
              </Card>
            ) : (
              riskAlerts.map(alert => (
                <Card 
                  key={alert.id} 
                  className={`border-l-4 cursor-pointer hover:shadow-md transition-shadow ${alert.severity === "critical" ? "border-l-red-500" : alert.severity === "warning" ? "border-l-amber-500" : "border-l-blue-500"}`}
                  onClick={() => handleDrillDown('risk-alert', alert.id)}
                  data-testid={`card-risk-alert-${alert.id}`}
                >
                  <CardContent className="py-4">
                    <div className="flex items-start gap-4">
                      <div className={`p-2 rounded-full ${alert.severity === "critical" ? "bg-red-100" : "bg-amber-100"}`}>
                        <AlertTriangle className={`h-5 w-5 ${alert.severity === "critical" ? "text-red-600" : "text-amber-600"}`} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold">{alert.title}</h3>
                          <Badge variant="outline">{alert.type}</Badge>
                          <Badge variant={alert.severity === "critical" ? "destructive" : "secondary"}>{alert.severity}</Badge>
                        </div>
                        <p className="text-gray-700">{alert.description}</p>
                        <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
                          <span>Target: {alert.targetPersona}</span>
                          <span>Confidence: {alert.confidence}%</span>
                        </div>
                        <div 
                          className="p-3 bg-gray-50 rounded-lg mt-3 cursor-pointer hover:bg-gray-100 transition-colors"
                          onClick={(e) => { e.stopPropagation(); handleDrillDown('recommendation', `rec-${alert.id}`); }}
                          data-testid={`card-recommendation-${alert.id}`}
                        >
                          <p className="text-sm font-medium">Recommendation:</p>
                          <p className="text-sm text-gray-700">{alert.recommendation}</p>
                        </div>
                        <div className="flex gap-2 mt-3">
                          {alert.actions.map((action: any, i: number) => (
                            <Button 
                              key={i} 
                              size="sm" 
                              variant={action.type === "primary" ? "default" : "outline"}
                              onClick={(e) => { e.stopPropagation(); handleDrillDown('action', `${alert.id}-action-${i}`); }}
                              data-testid={`button-alert-action-${alert.id}-${i}`}
                            >
                              {action.label}
                            </Button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="policies" className="space-y-4">
            <PolicyLibraryTab />
          </TabsContent>
    </Tabs>
  );

  if (embedded) {
    return (
      <>
        {tabsSection}
        <DrillDownDrawer
          isOpen={selectedEntity !== null}
          onClose={() => setSelectedEntity(null)}
          entityType={selectedEntity?.type || ''}
          entityId={selectedEntity?.id || ''}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F6F6]">
      {headerSection}
      <main className="container mx-auto px-4 py-6">
        {overviewSection}
        {tabsSection}
      </main>

      <DrillDownDrawer
        isOpen={selectedEntity !== null}
        onClose={() => setSelectedEntity(null)}
        entityType={selectedEntity?.type || ''}
        entityId={selectedEntity?.id || ''}
      />
    </div>
  );
}

function PolicyLibraryTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: policies = [], isLoading } = useQuery<any[]>({ queryKey: ['/api/policies'] });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', kind: 'policy', description: '', url: '', sourceText: '', provider: '' });

  const createMut = useMutation({
    mutationFn: async (payload: any) => {
      return await apiRequest('POST', '/api/policies', payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['/api/policies'] });
      setOpen(false);
      setForm({ name: '', kind: 'policy', description: '', url: '', sourceText: '', provider: '' });
      toast({ title: 'Policy added', description: 'Linked to Governance Agent knowledge base.' });
    },
    onError: (err: any) => toast({ title: 'Failed to add policy', description: err?.message || 'Unknown error', variant: 'destructive' }),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => await apiRequest('DELETE', `/api/policies/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['/api/policies'] });
      toast({ title: 'Policy removed' });
    },
  });

  const kindMeta: Record<string, { label: string; icon: any; color: string }> = {
    'policy': { label: 'Internal Policy', icon: BookOpen, color: 'bg-blue-100 text-blue-700 border-blue-200' },
    'sop': { label: 'SOP', icon: FileText, color: 'bg-amber-100 text-amber-700 border-amber-200' },
    'policy-as-code': { label: 'Policy-as-Code', icon: Code2, color: 'bg-purple-100 text-purple-700 border-purple-200' },
  };

  const grouped = (policies || []).reduce<Record<string, any[]>>((acc, p) => {
    const k = p.kind || 'policy';
    (acc[k] ||= []).push(p);
    return acc;
  }, {});

  const handleSubmit = () => {
    if (!form.name.trim()) {
      toast({ title: 'Name required', variant: 'destructive' });
      return;
    }
    if (form.kind !== 'policy-as-code' && !form.url.trim() && !form.sourceText.trim()) {
      toast({ title: 'Provide a URL or content', description: 'SOPs/policies need a link or pasted text.', variant: 'destructive' });
      return;
    }
    createMut.mutate({
      name: form.name.trim(),
      kind: form.kind,
      description: form.description.trim() || undefined,
      url: form.url.trim() || undefined,
      sourceText: form.sourceText.trim() || undefined,
      provider: form.provider.trim() || undefined,
      attachedAgents: ['Governance Agent'],
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-purple-600" />
                Governance Agent Knowledge Base
              </CardTitle>
              <CardDescription>
                Upload or link Policies, SOPs, and Policy-as-Code artifacts. The Governance Agent uses these as authoritative grounding for compliance reviews and risk decisions.
              </CardDescription>
            </div>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button data-testid="button-add-policy"><Plus className="h-4 w-4 mr-2" />Add Policy / SOP</Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[560px]">
                <DialogHeader>
                  <DialogTitle>Add to Knowledge Base</DialogTitle>
                  <DialogDescription>Link an external policy URL, paste content, or define a Policy-as-Code rule.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3 py-2">
                  <div>
                    <Label>Type</Label>
                    <Select value={form.kind} onValueChange={(v) => setForm(f => ({ ...f, kind: v }))}>
                      <SelectTrigger data-testid="select-policy-kind"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="policy">Internal Policy</SelectItem>
                        <SelectItem value="sop">Standard Operating Procedure (SOP)</SelectItem>
                        <SelectItem value="policy-as-code">Policy-as-Code (OPA / Rego / YAML)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Name</Label>
                    <Input data-testid="input-policy-name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Solvency II Capital Adequacy Policy" />
                  </div>
                  <div>
                    <Label>Description (optional)</Label>
                    <Input data-testid="input-policy-description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Short summary for the agent" />
                  </div>
                  <div>
                    <Label>Owner / Provider (optional)</Label>
                    <Input data-testid="input-policy-provider" value={form.provider} onChange={e => setForm(f => ({ ...f, provider: e.target.value }))} placeholder="e.g. Risk Office, EIOPA, Internal Audit" />
                  </div>
                  {form.kind !== 'policy-as-code' && (
                    <div>
                      <Label>Link URL <span className="text-xs text-muted-foreground">(SharePoint, Confluence, GitHub, public URL)</span></Label>
                      <Input data-testid="input-policy-url" value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))} placeholder="https://..." />
                    </div>
                  )}
                  <div>
                    <Label>{form.kind === 'policy-as-code' ? 'Policy Code (YAML / Rego)' : 'Or paste content (optional if URL provided)'}</Label>
                    <Textarea data-testid="textarea-policy-content" rows={6} value={form.sourceText} onChange={e => setForm(f => ({ ...f, sourceText: e.target.value }))} placeholder={form.kind === 'policy-as-code' ? 'package governance\ndefault allow = false\n...' : 'Paste policy text here...'} className="font-mono text-xs" />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button onClick={handleSubmit} disabled={createMut.isPending} data-testid="button-submit-policy">
                    {createMut.isPending ? 'Adding...' : 'Add to Knowledge Base'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
      </Card>

      {isLoading ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">Loading policies...</CardContent></Card>
      ) : (policies?.length ?? 0) === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <BookOpen className="h-12 w-12 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-muted-foreground mb-1">No policies in the knowledge base yet</p>
            <p className="text-xs text-muted-foreground">Add a SOP, link an external policy, or define a Policy-as-Code rule to ground the Governance Agent.</p>
          </CardContent>
        </Card>
      ) : (
        Object.entries(grouped).map(([kind, items]) => {
          const meta = kindMeta[kind] || kindMeta['policy'];
          const Icon = meta.icon;
          return (
            <Card key={kind} data-testid={`card-policy-group-${kind}`}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Icon className="h-4 w-4" />
                  {meta.label} <Badge variant="secondary">{items.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="divide-y">
                  {items.map((p: any) => (
                    <div key={p.id} className="py-3 flex items-start justify-between gap-3" data-testid={`row-policy-${p.id}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium" data-testid={`text-policy-name-${p.id}`}>{p.name}</span>
                          <span className={`text-[10px] px-2 py-0.5 rounded border ${meta.color}`}>{meta.label}</span>
                          {p.provider && <Badge variant="outline" className="text-[10px]">{p.provider}</Badge>}
                          {(p.attachedAgents || []).map((a: string) => (
                            <Badge key={a} className="bg-purple-100 text-purple-700 border-purple-200 text-[10px]" variant="outline">{a}</Badge>
                          ))}
                        </div>
                        {p.description && <p className="text-xs text-muted-foreground mt-1">{p.description}</p>}
                        {p.url && (
                          <a href={p.url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1 mt-1" data-testid={`link-policy-${p.id}`}>
                            <Link2 className="h-3 w-3" />{p.url.length > 70 ? p.url.slice(0, 70) + '…' : p.url}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteMut.mutate(p.id)}
                        data-testid={`button-delete-policy-${p.id}`}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
