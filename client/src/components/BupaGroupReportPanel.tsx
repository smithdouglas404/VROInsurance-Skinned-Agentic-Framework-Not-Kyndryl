import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BUPA_GROUP_ID, type BupaReportSegment, type bupaGroupGovernance, type bupaGroupRisks } from "@shared/bupaGroupReport";

interface ReportProfile {
  configId: string; period: string; source: string; documentUrl: string;
  segments: BupaReportSegment[]; governance: typeof bupaGroupGovernance; risks: typeof bupaGroupRisks;
  targets: Array<{ name: string; value: string; year: number }>;
}

/** Report content within the existing AXA-style screens, not another dashboard design. */
export function BupaGroupReportPanel({ section }: { section: "segments" | "governance" | "risk" }) {
  const company = useCompanyConfig();
  const query = useQuery<ReportProfile>({
    queryKey: ["/api/bupa-group/report", company.id],
    enabled: company.id === BUPA_GROUP_ID,
    queryFn: async () => {
      const response = await tenantFetch("/api/bupa-group/report");
      if (!response.ok) throw new Error("Bupa Group annual-report details could not be loaded.");
      const data = await response.json();
      if (data.configId !== company.id) throw new Error("Report belongs to another company.");
      return data;
    },
  });
  if (company.id !== BUPA_GROUP_ID) return null;
  if (query.isLoading) return <p role="status" className="p-4 text-sm">Loading annual-report details…</p>;
  if (query.error) return <p role="alert" className="p-4 text-sm text-red-700">{query.error.message}</p>;
  const data = query.data;
  if (!data) return null;
  const group = data.segments.find(s => s.parent === null);
  const millionPounds = (amount: number | undefined) => amount === undefined ? "—" : `£${amount.toLocaleString("en-GB")}M`;
  return <Card className="mb-6 border-sky-100" data-testid={`bupa-report-${section}`}>
    <CardHeader className="pb-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle className="text-lg">{section === "segments" ? "Bupa Group · Reported Business Performance" : section === "governance" ? "Board, Committees and Assurance" : "Principal Risks and Mitigations"}</CardTitle>
        <div className="flex items-center gap-3 text-xs">
          <Badge variant="outline">{data.period}</Badge>
          <a className="text-sky-700 underline" target="_blank" rel="noreferrer" href={data.documentUrl}>Annual report</a>
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      {section === "segments" && <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[["Revenue", millionPounds(group?.revenue)], ["Underlying profit", millionPounds(group?.profit)],
            ["Customers worldwide", `${group?.metrics.find(m => m.key === "customers")?.current}M`],
            ["Solvency II ratio", `${group?.metrics.find(m => m.key === "solvency")?.current}%`]].map(([label, value]) =>
            <div key={label} className="rounded-lg bg-sky-50 p-4"><p className="text-xs text-slate-600">{label}</p><p className="mt-1 text-2xl font-semibold text-sky-900">{value}</p></div>)}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="bupa-reported-segments">
            <thead className="border-b text-xs text-slate-500"><tr><th className="py-2 pr-3">Market unit</th><th className="pr-3">Revenue</th><th className="pr-3">Underlying profit</th><th>Customers</th></tr></thead>
            <tbody>{data.segments.filter(s => s.parent === "bupa-group").map(s => <tr key={s.key} className="border-b last:border-0">
              <td className="py-3 pr-3"><Link className="font-medium text-sky-700 hover:underline" href={`/segment/${BUPA_GROUP_ID}-${s.key}?tenant=${BUPA_GROUP_ID}&fromTab=segments`}>{s.name}</Link></td>
              <td className="pr-3">{millionPounds(s.revenue)}</td>
              <td className="pr-3">{millionPounds(s.profit)}</td>
              <td>{s.metrics.find(m => m.key === "customers")?.current}M</td>
            </tr>)}</tbody>
          </table>
        </div>
        <details className="rounded-lg border p-3 text-sm" data-testid="bupa-financial-reconciliation">
          <summary className="cursor-pointer font-medium">Financial reconciliation and 2027 strategic targets</summary>
          <p className="mt-3">Revenue: £18,088M market units + £10M Other businesses + £56M adjustment = £18,154M.</p>
          <p className="mt-2">Underlying profit: £1,250M market units + £84M Other businesses − £140M Group functions − £74M borrowing − £111M Group investment fund = £1,009M.</p>
          <p className="mt-2 text-xs text-slate-600">FY2024 comparisons use actual exchange rates. Underlying profit is a non-GAAP measure. Associates’ customers include 100% of associate customers under the report’s definition.</p>
          {data.targets.map(t => <p className="mt-2" key={t.name}>{t.name}: {t.value} by {t.year}</p>)}
        </details>
      </>}
      {section === "governance" && <>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[["Board members", data.governance.boardSize], ["Independent non-executives", data.governance.independentDirectors], ["Chair", data.governance.chair], ["External auditor", data.governance.externalAuditor]].map(([name, value]) =>
            <div key={String(name)}><dt className="text-xs text-slate-500">{name}</dt><dd className="mt-1 font-semibold">{value}</dd></div>)}
        </dl>
        <p className="text-sm text-slate-600">{data.governance.riskFramework}</p>
        <div className="grid gap-3 md:grid-cols-2">{data.governance.committees.map(c => <div key={c.name} className="rounded-lg border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{c.name}</h3><Badge variant="outline" className="text-[10px]">{c.status}</Badge></div>
          <p className="mt-2 text-sm text-slate-600">{c.remit}</p>
        </div>)}</div>
        <p className="text-sm"><strong>Audit opinion:</strong> {data.governance.auditOpinion}</p>
      </>}
      {section === "risk" && <div className="grid gap-3 md:grid-cols-2">{data.risks.map(r => <details key={r.key} className="rounded-lg border p-3" data-testid={`bupa-principal-risk-${r.key}`}>
        <summary className="cursor-pointer text-sm font-semibold">{r.name}{["new", "worsening"].includes(r.trend) && <Badge variant="outline" className="ml-2 text-[10px]">{r.trend === "new" ? "New in 2025" : "Outlook deteriorated"}</Badge>}</summary>
        <p className="mt-3 text-sm text-slate-600">{r.description}</p><p className="mt-2 text-sm"><strong>Mitigation:</strong> {r.mitigation}</p>
        <p className="mt-2 text-xs text-slate-500">Annual report p. {r.page}</p>
      </details>)}</div>}
    </CardContent>
  </Card>;
}
