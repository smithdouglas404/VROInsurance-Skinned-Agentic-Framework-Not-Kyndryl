import { ArrowRight, Leaf } from "lucide-react";
import { Link } from "wouter";
import type { ReportedSustainabilityMetric } from "@shared/sustainabilityReport";

export function CompanySustainabilityStrip({
  companyName,
  metrics,
}: {
  companyName: string;
  metrics: ReportedSustainabilityMetric[];
}) {
  return (
    <section
      id="company-sustainability"
      aria-labelledby="company-sustainability-title"
      className="w-full rounded-xl border border-slate-200 border-t-2 border-t-emerald-600 bg-white p-5 sm:p-6"
      data-testid="card-sustainability"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="company-sustainability-title" className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Leaf className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            {companyName} Sustainability &amp; Community Impact
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Company-wide disclosures—not individual segment results.
          </p>
        </div>
        <Link
          href="/sustainability"
          className="inline-flex shrink-0 items-center gap-1.5 rounded text-sm font-medium text-emerald-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
          data-testid="link-sustainability-disclosures"
        >
          View disclosures &amp; sources <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-3" data-testid="reported-sustainability-summary">
        {metrics.map((metric) => (
          <div key={metric.id} className="min-w-0 border-t border-slate-100 pt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">{metric.category}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">
              {metric.id === "ocean"
                ? metric.displayValue.split(", including ")[0].replace(/ globally$/, "")
                : metric.displayValue}
            </p>
            <p className="mt-1 text-sm text-slate-700">{metric.name}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{metric.period}</p>
          </div>
        ))}
      </div>
    </section>
  );
}