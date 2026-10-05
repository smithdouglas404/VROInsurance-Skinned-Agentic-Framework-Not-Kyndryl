import { useEffect, useState, useCallback, useRef, type JSX } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { tenantFetch } from "@/lib/queryClient";
import { formatExternalForcesUpdate } from "@shared/externalForcesPresentation";
import {
  Globe2,
  Loader2,
  RefreshCw,
  AlertTriangle,
  Shield,
  Cpu,
  Lock,
  Users,
  TrendingUp,
  CloudRain,
  Building2,
  Megaphone,
  Sparkles,
  ExternalLink,
  Clock,
} from "lucide-react";

type Severity = "critical" | "high" | "medium" | "low" | "positive";

interface ExternalForce {
  category: string;
  headline: string;
  summary: string;
  impact: string;
  severity: Severity;
  horizon: string;
  sources: string[];
}

interface ExternalForcesPayload {
  projectId: string;
  generatedAt: string;
  cached: boolean;
  industry: string;
  technology: string;
  region: string;
  summary: string;
  forces: ExternalForce[];
  citations: string[];
  mode: "live" | "saved-research" | "unavailable";
  liveStatus: "ready" | "not-configured" | "authentication-failed" | "temporarily-unavailable" | "quota-exhausted";
  notice?: string;
  stale?: boolean;
  error?: string;
}

const SEV_STYLES: Record<Severity, { wrap: string; badge: string; label: string; bar: string }> = {
  critical: {
    wrap: "border-red-300 bg-red-50/50",
    badge: "bg-red-100 text-red-800 border-red-300",
    label: "Critical",
    bar: "bg-red-500",
  },
  high: {
    wrap: "border-orange-300 bg-orange-50/40",
    badge: "bg-orange-100 text-orange-800 border-orange-300",
    label: "High",
    bar: "bg-orange-500",
  },
  medium: {
    wrap: "border-amber-300 bg-amber-50/40",
    badge: "bg-amber-100 text-amber-800 border-amber-300",
    label: "Medium",
    bar: "bg-amber-500",
  },
  low: {
    wrap: "border-blue-200 bg-blue-50/40",
    badge: "bg-blue-100 text-blue-800 border-blue-300",
    label: "Low",
    bar: "bg-blue-500",
  },
  positive: {
    wrap: "border-emerald-200 bg-emerald-50/40",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-300",
    label: "Tailwind",
    bar: "bg-emerald-500",
  },
};

const CATEGORY_ICON: Record<string, JSX.Element> = {
  Geopolitical: <Globe2 className="h-4 w-4 text-red-600" />,
  Regulatory: <Shield className="h-4 w-4 text-blue-600" />,
  Technology: <Cpu className="h-4 w-4 text-violet-600" />,
  Cybersecurity: <Lock className="h-4 w-4 text-rose-600" />,
  Labor: <Users className="h-4 w-4 text-amber-600" />,
  Macro: <TrendingUp className="h-4 w-4 text-teal-600" />,
  Climate: <CloudRain className="h-4 w-4 text-cyan-600" />,
  Industry: <Building2 className="h-4 w-4 text-indigo-600" />,
  Reputational: <Megaphone className="h-4 w-4 text-fuchsia-600" />,
};

function iconFor(category: string): JSX.Element {
  const key = Object.keys(CATEGORY_ICON).find(k => category.toLowerCase().includes(k.toLowerCase()));
  return key ? CATEGORY_ICON[key] : <Globe2 className="h-4 w-4 text-slate-600" />;
}

function isSafeUrl(u: string): boolean {
  try {
    const parsed = new URL(u);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch { return false; }
}

export function RealWorldForcesPanel({ projectId }: { projectId: string }) {
  const [data, setData] = useState<ExternalForcesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const activeController = useRef<AbortController | null>(null);

  const load = useCallback(async (refresh = false) => {
    const sequence = ++requestSequence.current;
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 35_000);

    setLoading(true);
    setRefreshing(refresh);
    setError(null);
    if (!refresh) setData(null);
    try {
      const url = `/api/projects/${encodeURIComponent(projectId)}/external-forces${refresh ? "?refresh=1" : ""}`;
      const r = await tenantFetch(url, { signal: controller.signal });
      if (!r.ok) {
        const detail = await r.text();
        throw new Error(detail || `Request failed (${r.status})`);
      }
      const json: ExternalForcesPayload = await r.json();
      if (sequence !== requestSequence.current) return;
      setData(json);
      if (json.error) setError(json.error);
    } catch (e: unknown) {
      if (sequence !== requestSequence.current || (controller.signal.aborted && !timedOut)) return;
      setError(timedOut
        ? "The live scan did not respond within 35 seconds. Previously loaded source context is still shown."
        : e instanceof Error ? e.message : "The external-forces request failed.");
    } finally {
      window.clearTimeout(timeout);
      if (sequence === requestSequence.current) {
        setLoading(false);
        setRefreshing(false);
        if (activeController.current === controller) activeController.current = null;
      }
    }
  }, [projectId]);

  useEffect(() => {
    load(false);
    return () => {
      requestSequence.current += 1;
      activeController.current?.abort();
      activeController.current = null;
    };
  }, [load]);

  // Group by category, severity-ordered
  const groups: Record<string, ExternalForce[]> = {};
  if (data?.forces) {
    const sevRank: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, positive: 4 };
    const sorted = [...data.forces].sort((a, b) => sevRank[a.severity] - sevRank[b.severity]);
    for (const f of sorted) {
      const cat = f.category || "Other";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(f);
    }
  }

  const sevCounts = data?.forces.reduce<Record<Severity, number>>((acc, f) => {
    acc[f.severity] = (acc[f.severity] || 0) + 1;
    return acc;
  }, { critical: 0, high: 0, medium: 0, low: 0, positive: 0 }) || { critical: 0, high: 0, medium: 0, low: 0, positive: 0 };

  const mode = data?.mode;
  const isSavedResearch = mode === "saved-research";
  const isUnavailable = mode === "unavailable";
  const liveNotConfigured = data?.liveStatus === "not-configured";
  const liveAuthenticationFailed = data?.liveStatus === "authentication-failed";
  const statusWarning = error || data?.notice || (
    liveAuthenticationFailed
      ? "The live research provider rejected authentication. Repair the research connection before requesting another scan."
      : data?.liveStatus === "not-configured"
      ? "A live news provider has not been configured. Saved source context may still be available."
      : data?.liveStatus === "quota-exhausted"
      ? "Live news scanning is unavailable because the provider quota is exhausted."
      : data?.liveStatus === "temporarily-unavailable"
        ? "Live news scanning is temporarily unavailable."
        : isUnavailable
          ? "Live external-forces coverage is unavailable. This does not mean that no external forces exist."
        : data?.stale
          ? "The source context shown may be out of date."
          : null
  );

  return (
    <Card className="border-purple-200 bg-gradient-to-br from-purple-50/50 to-white" data-testid="real-world-forces-panel">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-lg flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-purple-100">
                <Globe2 className="h-4 w-4 text-purple-700" />
              </div>
              Real-World Forces
              <Badge variant="outline" className="text-xs bg-white">
                <Sparkles className="h-3 w-3 mr-1 text-purple-600" />
                {!mode ? "External forces context" : isSavedResearch ? "Saved source context" : isUnavailable ? "Live scan unavailable" : "Live external forces scan"}
              </Badge>
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              {!mode
                ? "Loading the available external-forces context for this programme."
                : isSavedResearch
                ? "Reported initiative context with proposed planning implications. This is not a live external-forces scan and does not indicate current-events coverage or a known incident."
                : isUnavailable
                  ? "Live external-forces coverage is currently unavailable; no conclusion about current external forces can be drawn."
                  : "Current events that could impact this programme, sourced from live web research across regulators, news, and industry analysts."}
            </p>
            {data && (
              <div className="flex items-center gap-2 mt-2 flex-wrap text-xs">
                <Badge variant="outline" className="bg-white"><Building2 className="h-3 w-3 mr-1" />{data.industry}</Badge>
                <Badge variant="outline" className="bg-white"><Cpu className="h-3 w-3 mr-1" />{data.technology}</Badge>
                <Badge variant="outline" className="bg-white"><Globe2 className="h-3 w-3 mr-1" />{data.region}</Badge>
              </div>
            )}
          </div>
          <div className="flex flex-col items-end gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => load(true)}
              disabled={loading || liveNotConfigured || liveAuthenticationFailed}
              data-testid="button-refresh-forces"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1.5" />}
              {liveAuthenticationFailed ? "Research authentication failed" : liveNotConfigured ? "Live scan not configured" : "Refresh live scan"}
            </Button>
            {data && (
              <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {formatExternalForcesUpdate(data.generatedAt, data.mode, data.cached)}
              </p>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading && !data && (
          <div className="py-12 text-center">
            <Loader2 className="h-8 w-8 mx-auto mb-3 animate-spin text-purple-600" />
            <p className="text-sm text-muted-foreground">
              {refreshing ? "Checking live news sources…" : "Retrieving saved source context…"}
            </p>
          </div>
        )}

        {loading && data && (
          <div className="flex items-center gap-2 rounded-lg border border-purple-200 bg-white px-3 py-2 text-xs text-purple-800">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {refreshing ? "Checking live news sources…" : "Retrieving saved source context…"}
          </div>
        )}

        {statusWarning && !loading && (
          <div className="p-4 rounded-lg border border-amber-200 bg-amber-50">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-amber-900">
                  {liveAuthenticationFailed ? "Research authentication failed" : liveNotConfigured ? "Live scan not configured" : "Live external-forces coverage notice"}
                </p>
                <p className="text-xs text-amber-800 mt-1">{statusWarning}</p>
              </div>
            </div>
          </div>
        )}

        {data && data.forces.length > 0 && (
          <>
            {data.summary && (
              <div className="p-3 rounded-lg bg-white border border-purple-200">
                <p className="text-xs font-semibold text-purple-900 uppercase tracking-wide mb-1">
                  {isSavedResearch ? "Saved initiative context" : "Executive briefing"}
                </p>
                <p className="text-sm text-slate-700 leading-relaxed">{data.summary}</p>
              </div>
            )}

            {!isSavedResearch && <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {(["critical", "high", "medium", "low", "positive"] as Severity[]).map(sev => {
                const s = SEV_STYLES[sev];
                return (
                  <div
                    key={sev}
                    className={`px-3 py-2 rounded-lg border ${s.wrap}`}
                    data-testid={`sev-count-${sev}`}
                  >
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                    <p className="text-xl font-semibold">{sevCounts[sev]}</p>
                  </div>
                );
              })}
            </div>}

            <div className="space-y-4">
              {Object.entries(groups).map(([cat, forces]) => (
                <div key={cat} className="space-y-2">
                  <div className="flex items-center gap-2 sticky top-0">
                    {iconFor(cat)}
                    <h4 className="text-sm font-semibold">{cat}</h4>
                    <Badge variant="outline" className="text-xs">{forces.length}</Badge>
                  </div>
                  <div className="space-y-2">
                    {forces.map((f, idx) => {
                      const s = SEV_STYLES[f.severity];
                      return (
                        <div
                          key={`${cat}-${idx}`}
                          className={`p-3 rounded-lg border ${s.wrap}`}
                          data-testid={`force-${cat.toLowerCase()}-${idx}`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <h5 className="text-sm font-semibold flex-1 leading-snug">{f.headline}</h5>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Badge className={`text-[10px] ${s.badge}`} variant="outline">
                                {isSavedResearch ? "Planning assessment" : s.label}
                              </Badge>
                            </div>
                          </div>
                          {f.summary && (
                            <p className="text-xs text-slate-700 mb-2 leading-relaxed">{f.summary}</p>
                          )}
                          {f.impact && (
                            <div className="p-2 rounded bg-white/70 border border-slate-200 mb-2">
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                {isSavedResearch ? "Proposed programme implication" : "Programme impact"}
                              </p>
                              <p className="text-xs text-slate-800 leading-relaxed">{f.impact}</p>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <Badge variant="outline" className="text-[10px] bg-white">
                              <Clock className="h-2.5 w-2.5 mr-1" />
                              {f.horizon}
                            </Badge>
                            {f.sources.length > 0 && (
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="text-[10px] text-muted-foreground">Sources:</span>
                                {f.sources.map((src, i) => (
                                  <Badge key={i} variant="outline" className="text-[10px] bg-white text-slate-600">
                                    {src}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {data.citations.length > 0 && (
              <div className="pt-3 border-t border-purple-100">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold mb-1.5">Research citations</p>
                <div className="flex flex-wrap gap-1.5">
                  {data.citations.filter(isSafeUrl).slice(0, 12).map((c, i) => {
                    let host = c;
                    try { host = new URL(c).hostname.replace(/^www\./, ""); } catch {}
                    return (
                      <a
                        key={i}
                        href={c}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="inline-flex items-center gap-1 text-[10px] text-purple-700 hover:text-purple-900 underline truncate max-w-[260px]"
                        data-testid={`citation-${i}`}
                      >
                        <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        {host}
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {data && data.forces.length === 0 && !loading && !statusWarning && !isUnavailable && (
          <div className="py-8 text-center">
            <Globe2 className="h-12 w-12 mx-auto mb-3 text-slate-300" />
            <p className="text-sm text-muted-foreground">No material external forces detected for this programme right now.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
