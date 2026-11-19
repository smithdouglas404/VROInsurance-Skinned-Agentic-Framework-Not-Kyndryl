import { ArrowLeft, CalendarDays, Clock3, ExternalLink, HandHeart, Info, Leaf, Landmark, Waves } from "lucide-react";
import type { ReportedSustainability, ReportedSustainabilityMetric } from "@shared/sustainabilityReport";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface ReportedSustainabilityViewProps {
  report: ReportedSustainability;
}

const HIGHLIGHT_IDS = ["giving", "ocean", "responsible-assets", "volunteer-hours"];

const categoryStyles: Record<ReportedSustainabilityMetric["category"], {
  accent: string;
  badge: string;
  icon: typeof Leaf;
}> = {
  Environment: {
    accent: "border-t-emerald-600",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
    icon: Waves,
  },
  "Responsible Investment": {
    accent: "border-t-teal-700",
    badge: "bg-teal-50 text-teal-800 border-teal-200",
    icon: Landmark,
  },
  Community: {
    accent: "border-t-green-600",
    badge: "bg-green-50 text-green-800 border-green-200",
    icon: HandHeart,
  },
};

function MetricCard({ metric, highlighted = false }: {
  metric: ReportedSustainabilityMetric;
  highlighted?: boolean;
}) {
  const style = categoryStyles[metric.category];
  const Icon = style.icon;

  return (
    <Card
      className={`flex h-full flex-col border-t-4 ${style.accent} shadow-sm ${highlighted ? "md:min-h-[290px]" : ""}`}
      data-testid={`reported-metric-${metric.id}`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="rounded-lg bg-green-50 p-2">
            <Icon className="h-5 w-5 text-green-700" aria-hidden="true" />
          </div>
          <Badge variant="outline" className={`${style.badge} whitespace-normal text-right`}>
            {metric.category}
          </Badge>
        </div>
        <CardTitle className="pt-2 text-base leading-snug">{metric.name}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        <p className={`${highlighted ? "text-2xl" : "text-xl"} font-bold leading-tight text-green-800 break-words`}>
          {metric.displayValue}
        </p>
        <dl className="mt-4 space-y-2 text-xs text-gray-600">
          <div className="flex items-start gap-2">
            <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden="true" />
            <div>
              <dt className="inline font-semibold text-gray-700">Reporting period: </dt>
              <dd className="inline">{metric.period}</dd>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Landmark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden="true" />
            <div>
              <dt className="inline font-semibold text-gray-700">Scope: </dt>
              <dd className="inline">{metric.scope}</dd>
            </div>
          </div>
        </dl>
        <div className="mt-auto pt-4">
          <a
            href={metric.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-green-700 hover:text-green-900 hover:underline"
          >
            Official source
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <Accordion type="single" collapsible className="mt-1">
            <AccordionItem value="quote" className="border-b-0">
              <AccordionTrigger className="py-2 text-xs text-gray-600 hover:text-gray-900">
                View supporting quote
              </AccordionTrigger>
              <AccordionContent className="pb-0">
                <blockquote className="border-l-2 border-green-300 pl-3 text-xs italic leading-relaxed text-gray-600">
                  “{metric.sourceQuote}”
                </blockquote>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </CardContent>
    </Card>
  );
}

export function ReportedSustainabilityView({ report }: ReportedSustainabilityViewProps) {
  const byId = new Map(report.metrics.map(metric => [metric.id, metric]));
  const highlighted = (report.companyName==="Bupa Group"
    ? ["bupa-scope12-reduction","bupa-group-renewable","bupa-community"]
    : HIGHLIGHT_IDS)
    .map(id => byId.get(id))
    .filter((metric): metric is ReportedSustainabilityMetric => Boolean(metric));
  const highlightedIds = new Set(highlighted.map(metric => metric.id));
  const remaining = report.metrics.filter(metric => !highlightedIds.has(metric.id));
  const categories: ReportedSustainabilityMetric["category"][] = [
    "Environment",
    "Responsible Investment",
    "Community",
  ];

  return (
    <div className="min-h-screen bg-[#F6F6F6]">
      <RouteBreadcrumb />
      <header className="bg-gradient-to-r from-green-800 to-green-600 text-white shadow-lg">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 text-white hover:bg-green-700 hover:text-white"
              onClick={() => window.history.back()}
              data-testid="button-back"
              aria-label="Go back"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-3">
                <Leaf className="h-8 w-8 shrink-0" />
                <h1 className="text-2xl font-bold" data-testid="text-page-title">Sustainability &amp; ESG</h1>
              </div>
              <p className="mt-1 text-green-100">{report.companyName} reported sustainability snapshot</p>
            </div>
            <div className="hidden text-right sm:block">
              <p className="text-sm text-green-100">Reporting basis</p>
              <p className="max-w-xs text-sm font-semibold">{report.reportingBasis}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto space-y-8 px-4 py-6">
        <Card className="border-green-200 bg-green-50/60" data-testid="reported-sustainability-notices">
          <CardContent className="grid gap-4 pt-6 md:grid-cols-3">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
              <div>
                <p className="text-sm font-semibold text-green-950">Reporting basis</p>
                <p className="mt-1 text-sm leading-relaxed text-green-900">{report.reportingBasis}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Landmark className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
              <div>
                <p className="text-sm font-semibold text-green-950">Company-wide scope</p>
                <p className="mt-1 text-sm leading-relaxed text-green-900">{report.scopeNotice}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
              <div>
                <p className="text-sm font-semibold text-green-950">Source freshness</p>
                <p className="mt-1 text-sm leading-relaxed text-green-900">{report.freshnessNotice}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <section aria-labelledby="reported-highlights">
          <div className="mb-4">
            <h2 id="reported-highlights" className="text-xl font-bold text-gray-900">Reported highlights</h2>
            <p className="mt-1 text-sm text-gray-600">Selected figures from reviewed official sources.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {highlighted.map(metric => <MetricCard key={metric.id} metric={metric} highlighted />)}
          </div>
        </section>

        <section aria-labelledby="reported-details" className="space-y-6">
          <div>
            <h2 id="reported-details" className="text-xl font-bold text-gray-900">Additional reported metrics</h2>
            <p className="mt-1 text-sm text-gray-600">Values are shown as disclosed, including cumulative, multi-year, and commitment periods.</p>
          </div>
          {categories.map(category => {
            const metrics = remaining.filter(metric => metric.category === category);
            if (metrics.length === 0) return null;
            const Icon = categoryStyles[category].icon;
            return (
              <div key={category}>
                <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-gray-800">
                  <Icon className="h-5 w-5 text-green-700" aria-hidden="true" />
                  {category}
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {metrics.map(metric => <MetricCard key={metric.id} metric={metric} />)}
                </div>
              </div>
            );
          })}
        </section>

        <Card data-testid="reported-unavailable-metrics">
          <CardHeader>
            <CardTitle className="text-lg">Metrics not available in reviewed sources</CardTitle>
            <CardDescription>These items are not represented as zero and no unsupported targets have been inferred.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3 md:grid-cols-2">
              {report.unavailable.map(metric => (
                <li key={metric} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                  <p className="font-medium text-gray-800">{metric}</p>
                  <p className="mt-1 text-sm text-gray-500">Not disclosed in the reviewed sources.</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}