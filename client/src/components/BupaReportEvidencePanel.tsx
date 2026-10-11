import { ExternalLink, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BUPA_GROUP_CONFIG_ID,
  BUPA_GROUP_ANNUAL_REPORT_2025 as report,
} from "@shared/bupaGroupAnnualReport2025";

interface BupaReportEvidencePanelProps {
  companyId: string;
  view: "executive" | "segment";
  segmentName?: string;
}

export function BupaReportEvidencePanel({
  companyId,
  view,
  segmentName,
}: BupaReportEvidencePanelProps) {
  if (companyId !== BUPA_GROUP_CONFIG_ID) return null;

  return (
    <Card className="border-sky-200 bg-gradient-to-br from-white to-sky-50/70" data-testid="bupa-report-evidence">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <FileText className="h-4 w-4 text-sky-800" />
          <CardTitle className="text-base">
            {view === "executive" ? "Bupa Group · FY2025" : "Bupa Group reported results"}
          </CardTitle>
          <Badge variant="outline" className="border-sky-300 bg-white text-sky-900">
            Parent company
          </Badge>
        </div>
        <CardDescription>
          {view === "segment" && segmentName ? `${segmentName} is shown within Bupa Group’s reported market-unit structure. ` : ""}
          {report.disclosure}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {report.groupPerformance.map((metric) => (
            <div key={metric.label} className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs font-medium text-slate-500">{metric.label}</p>
              <p className="mt-1 text-lg font-semibold text-slate-900">{metric.value}</p>
              <p className="mt-1 text-xs text-slate-600">{metric.detail}</p>
              <p className="mt-2 text-[11px] text-slate-500">{metric.scope} · p. {metric.page}</p>
            </div>
          ))}
        </div>

        <section className="space-y-3">
          <div>
            <h3 className="font-semibold text-slate-900">Three reportable market units</h3>
            <p className="mt-1 text-xs text-slate-500">FY2025 revenue and customers: report p. 2; underlying profit: report p. 15. Growth rates retain the report’s CER/AER basis.</p>
          </div>
          <div className="grid gap-3 xl:grid-cols-3">
            {report.reportableMarketUnits.map((unit) => {
              const isSelected = view === "segment" && segmentName === unit.name;
              return (
                <article
                  key={unit.id}
                  className={`rounded-lg border bg-white p-4 ${isSelected ? "border-sky-500 ring-2 ring-sky-100" : "border-slate-200"}`}
                  data-testid={`bupa-market-unit-${unit.id}`}
                >
                  <h4 className="font-semibold text-slate-900">{unit.name}</h4>
                  <p className="mt-1 min-h-10 text-xs text-slate-600">{unit.markets}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Revenue</dt>
                      <dd className="font-semibold">{unit.revenue}</dd>
                      <dd className="text-xs text-slate-600">{unit.revenueGrowth}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Underlying profit</dt>
                      <dd className="font-semibold">{unit.underlyingProfit}</dd>
                      <dd className="text-xs text-slate-600">{unit.profitGrowth}</dd>
                    </div>
                    <div className="col-span-2 border-t border-slate-100 pt-2">
                      <dt className="text-xs text-slate-500">Customers</dt>
                      <dd className="font-medium">{unit.customers}</dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
            <p className="font-medium text-slate-900">
              {report.otherBusinesses.name}: revenue {report.otherBusinesses.revenue}; underlying profit {report.otherBusinesses.underlyingProfit}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {report.otherBusinesses.scope} {report.otherBusinesses.associates} · report pp. {report.otherBusinesses.page}
            </p>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="font-semibold text-slate-900">About Bupa Group</h3>
          <ul className="mt-2 grid gap-2 text-sm text-slate-700 md:grid-cols-3">
            {report.parentCompanyFacts.map((fact) => <li key={fact}>{fact}</li>)}
          </ul>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">{report.strategy.title}: FY2025 progress</h3>
            <p className="mt-1 text-xs text-slate-500">{report.strategy.scope} · report pp. {report.strategy.page}</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {report.strategy.ambitions.map((ambition, index) => (
                <li key={ambition}>
                  <span className="font-medium">{ambition}.</span> {report.strategy.progress[index]}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-600">
              Strategic focus: {report.strategy.strategicFocus.join(" ")}
            </p>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">{report.combinedMarketUnit.name}</h3>
            <p className="mt-1 text-xs text-slate-500">
              {report.combinedMarketUnit.scope} · report pp. {report.combinedMarketUnit.page}
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
              {report.combinedMarketUnit.metrics.map((metric) => <li key={metric}>{metric}</li>)}
            </ul>
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Bupa Global (qualitative disclosure)
              </p>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
                {report.standaloneBupaGlobal.facts.map((fact) => <li key={fact}>{fact}</li>)}
              </ul>
              <p className="mt-2 text-xs text-slate-600">{report.standaloneBupaGlobal.limitation}</p>
            </div>
          </section>
        </div>

        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="font-semibold text-slate-900">Reported Group activities</h3>
          <p className="mt-1 text-xs text-slate-500">Annual-report outcomes and operations; these are not a project register.</p>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {report.reportedActivities.map((activity) => (
              <li key={activity.title} className="rounded-md bg-slate-50 p-3 text-sm text-slate-700">
                <span className="font-medium text-slate-900">{activity.title}.</span> {activity.detail}
                <span className="mt-1 block text-xs text-slate-500">{activity.scope} · report p. {activity.page}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">Sustainability and climate</h3>
            <p className="mt-1 text-xs text-slate-500">
              {report.sustainability.scope} · report pp. {report.sustainability.pages}
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
              {report.sustainability.progress.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <p className="mt-3 text-xs text-slate-600">
              Targets: {report.sustainability.targets.join(" ")}
            </p>
            <p className="mt-2 text-xs text-slate-500">{report.sustainability.disclosureNote}</p>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">Reported Group risks to monitor</h3>
            <p className="mt-1 text-xs text-slate-500">
              Bupa Group principal and emerging risks · report pp. {report.groupRisks.pages}
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
              {report.groupRisks.concerns.map((item) => <li key={item}>{item}</li>)}
            </ul>
            <p className="mt-3 text-xs text-slate-600">
              Reported responses: {report.groupRisks.responses.join(" ")}
            </p>
          </section>
        </div>

        <a
          href={report.source.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 text-sm font-medium text-sky-800 underline-offset-4 hover:underline"
        >
          <ExternalLink className="h-4 w-4" />
          Open {report.source.title}
        </a>
      </CardContent>
    </Card>
  );
}
