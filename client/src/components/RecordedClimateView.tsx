import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isUnavailableMetricValue } from "@shared/reportedMetricValue";

const label = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase());
const display = (value: unknown): string => value == null ? "Unreported" : isUnavailableMetricValue(value) ? "—" : typeof value === "boolean" ? (value ? "Yes" : "No") : String(value);

/** Generic tenants show recorded disclosures, never an interpolated actuals chart. */
export function RecordedClimateView({ data, companyName }: { data: any; companyName: string }) {
  return <div className="min-h-screen bg-slate-50">
    <RouteBreadcrumb />
    <main className="container mx-auto space-y-6 px-4 py-6">
      <h1 className="text-2xl font-bold">Sustainability &amp; ESG — {companyName}</h1>
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm" data-testid="climate-provenance">{data.provenance.disclosure}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {["headline", "operational", "targets", "workforce", "context"].map(section => <Card key={section}>
          <CardHeader><CardTitle>{label(section)} — unverified recorded values</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {Object.entries(data[section] || {}).filter(([key]) => key !== "source").map(([key, value]) => <div key={key} className="border-b pb-2 text-sm">
              <div className="font-medium">{label(key)}</div>
              {value != null && typeof value === "object"
                ? <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">{Object.entries(value).map(([field, fieldValue]) => <div key={field}><dt className="inline">{label(field)}: </dt><dd className="inline">{display(fieldValue)}</dd></div>)}</dl>
                : <div className="text-muted-foreground">{display(value)}</div>}
            </div>)}
            <p className="text-xs text-muted-foreground">Recorded source label: {display(data[section]?.source)}</p>
          </CardContent>
        </Card>)}
      </div>
      {Array.isArray(data.reviewedReportMetrics) && data.reviewedReportMetrics.length > 0 && <Card data-testid="card-reviewed-report-metrics">
        <CardHeader>
          <CardTitle>Reviewed FY2025 Bupa Group annual-report metrics</CardTitle>
          <CardDescription>Source-matched disclosures. Reported scope and periods are retained; targets are not presented as achieved results.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {data.reviewedReportMetrics.map((metric: any) => <div key={metric.id} className="rounded border p-3 text-sm">
            {metric.category && <p className="text-xs uppercase tracking-wide text-muted-foreground">{metric.category}</p>}
            <h3 className="font-medium">{metric.name}</h3>
            <p>Reported value: {display(metric.value)} {metric.value == null ? "" : metric.unit || ""}</p>
            <p>Reported target: {display(metric.target)} {metric.target == null ? "" : metric.unit || ""}{metric.targetYear == null ? "" : ` by ${metric.targetYear}`}</p>
            {metric.baseYear != null && <p>Baseline year: {display(metric.baseYear)}</p>}
            {metric.progress != null && <p>Recorded progress: {display(metric.progress)}</p>}
            {metric.description && <p className="mt-1 text-muted-foreground">{metric.description}</p>}
            <p className="mt-2 text-xs text-muted-foreground">Source: {display(metric.source)}</p>
          </div>)}
        </CardContent>
      </Card>}
      {Object.entries(data.detail || {}).filter(([, rows]) => Array.isArray(rows) && rows.length > 0).map(([section, rows]) => <Card key={section}>
        <CardHeader><CardTitle>{label(section)} — unverified recorded values</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">{(rows as any[]).map((row, i) => <div key={i} className="rounded border p-3 text-sm">
          <h3 className="font-medium">{row.name}</h3>
          <p>Unverified recorded value: {display(row.value)} {row.value == null ? "" : row.unit}</p>
          <p>Unverified target: {display(row.target)} · Target year: {display(row.targetYear)}</p>
          {row.description && <p>{row.description}</p>}
          <p className="text-xs text-muted-foreground">Recorded source label: {display(row.source)}</p>
        </div>)}</CardContent>
      </Card>)}
    </main>
  </div>;
}