import { useState, useEffect } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, AlertTriangle, Trash2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface AiCostSettings {
  id: string;
  dqAgentAutoRun: boolean;
  deepResearchCacheTtlHours: number;
  externalForcesCacheTtlHours: number;
  companySearchCacheTtlHours: number;
  researchJobMaxAttempts: number;
  deepResearchMaxOutputTokens: number;
  updatedAt: string;
}

export default function AdminAICostSettingsPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<AiCostSettings>({
    queryKey: ["/api/admin/ai-cost-settings"],
  });
  const [form, setForm] = useState<Partial<AiCostSettings>>({});
  useEffect(() => { if (data) setForm(data); }, [data]);

  const save = useMutation({
    mutationFn: async (patch: Partial<AiCostSettings>) => {
      const res = await apiRequest("PUT", "/api/admin/ai-cost-settings", patch);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Settings saved", description: "AI cost controls updated." });
      qc.invalidateQueries({ queryKey: ["/api/admin/ai-cost-settings"] });
    },
    onError: (e: any) => toast({ title: "Save failed", description: e?.message ?? "Unknown error", variant: "destructive" }),
  });

  const clearCache = useMutation({
    mutationFn: async (prefix: string) => {
      const res = await apiRequest("POST", "/api/admin/ai-cost-settings/clear-cache", { prefix });
      return res.json();
    },
    onSuccess: (r: any) => toast({ title: "Cache cleared", description: `Removed ${r?.cleared ?? 0} entries from ${r?.prefix ?? "all"}.` }),
    onError: (e: any) => toast({ title: "Clear failed", description: e?.message ?? "Unknown error", variant: "destructive" }),
  });

  if (isLoading || !data) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  const setNum = (k: keyof AiCostSettings) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseInt(e.target.value, 10);
    if (!Number.isNaN(v)) setForm(f => ({ ...f, [k]: v }));
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-3 mb-4">
          <Link href="/settings"><Button variant="ghost" size="sm" data-testid="link-back"><ArrowLeft className="w-4 h-4 mr-1" />Back</Button></Link>
          <h1 className="text-2xl font-semibold">AI Cost Controls</h1>
        </div>

        <Card className="border-amber-300/50 bg-amber-50/50 dark:bg-amber-950/20">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              <CardTitle className="text-base">Why these knobs exist</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>Each white-label apply can fire <strong>~10 Perplexity calls</strong>. The Data Quality Agent can add <strong>100+ more</strong>. External Forces fires once per project view. These settings let you cap spend without changing code.</p>
            <p>All values below take effect immediately — no restart needed.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Background AI work</CardTitle>
            <CardDescription>Stop expensive background jobs from running automatically.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between border rounded-md p-4">
              <div>
                <div className="font-medium">Data Quality Agent auto-run</div>
                <div className="text-sm text-muted-foreground">When ON, the DQ agent runs after every white-label apply and calls Perplexity to backfill missing fields (very expensive). When OFF, run it manually only.</div>
              </div>
              <Switch
                data-testid="switch-dq-auto"
                checked={!!form.dqAgentAutoRun}
                onCheckedChange={(v) => setForm(f => ({ ...f, dqAgentAutoRun: v }))}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="attempts">Research job retry attempts</Label>
                <Input id="attempts" data-testid="input-attempts" type="number" min={1} max={5} value={form.researchJobMaxAttempts ?? 1} onChange={setNum("researchJobMaxAttempts")} />
                <p className="text-xs text-muted-foreground mt-1">A failed research job re-runs all 10 Perplexity calls per attempt. Keep at 1 unless you know what you're doing.</p>
              </div>
              <div>
                <Label htmlFor="maxtok">Deep research max output tokens</Label>
                <Input id="maxtok" data-testid="input-maxtok" type="number" min={512} max={16384} value={form.deepResearchMaxOutputTokens ?? 4096} onChange={setNum("deepResearchMaxOutputTokens")} />
                <p className="text-xs text-muted-foreground mt-1">Lower = cheaper. 4096 is a safe default; raise only if responses get truncated.</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cache TTL (hours)</CardTitle>
            <CardDescription>How long to reuse a Perplexity answer before paying for a fresh one. 168 = 1 week.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="deep-ttl">White-label deep research</Label>
              <Input id="deep-ttl" data-testid="input-deep-ttl" type="number" min={0} max={8760} value={form.deepResearchCacheTtlHours ?? 168} onChange={setNum("deepResearchCacheTtlHours")} />
              <p className="text-xs text-muted-foreground mt-1">Re-applying the same company within this window costs $0.</p>
            </div>
            <div>
              <Label htmlFor="forces-ttl">External Forces (per project)</Label>
              <Input id="forces-ttl" data-testid="input-forces-ttl" type="number" min={0} max={8760} value={form.externalForcesCacheTtlHours ?? 168} onChange={setNum("externalForcesCacheTtlHours")} />
              <p className="text-xs text-muted-foreground mt-1">Default: weekly. News doesn't change hourly.</p>
            </div>
            <div>
              <Label htmlFor="search-ttl">Company search</Label>
              <Input id="search-ttl" data-testid="input-search-ttl" type="number" min={0} max={8760} value={form.companySearchCacheTtlHours ?? 168} onChange={setNum("companySearchCacheTtlHours")} />
              <p className="text-xs text-muted-foreground mt-1">Identical search queries return cached matches.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cache maintenance</CardTitle>
            <CardDescription>Force a refresh by clearing cached AI responses.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" data-testid="button-clear-deep" onClick={() => clearCache.mutate("deep_research:")}><Trash2 className="w-4 h-4 mr-1" />Clear deep research</Button>
            <Button variant="outline" size="sm" data-testid="button-clear-search" onClick={() => clearCache.mutate("company_search:")}><Trash2 className="w-4 h-4 mr-1" />Clear company search</Button>
            <Button variant="outline" size="sm" data-testid="button-clear-all" onClick={() => clearCache.mutate("")}><Trash2 className="w-4 h-4 mr-1" />Clear all</Button>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-2 sticky bottom-4 bg-background/95 backdrop-blur p-2 rounded-md border">
          <div className="flex-1 text-xs text-muted-foreground self-center">Last updated: {new Date(data.updatedAt).toLocaleString()}</div>
          <Button variant="outline" onClick={() => setForm(data)} data-testid="button-reset">Reset</Button>
          <Button onClick={() => save.mutate(form)} disabled={save.isPending} data-testid="button-save">
            {save.isPending ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Save className="w-4 h-4 mr-1" />}
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}
