import { Users, TrendingUp, TrendingDown, MapPin, Calendar, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useCompanyConfig } from "@/lib/company-config-context";

function formatDate(d?: string): string | undefined {
  if (!d) return undefined;
  return d.trim();
}

export function MAActivityPanel() {
  const { groundedFacts } = useCompanyConfig();
  const acquisitions = groundedFacts?.acquisitions ?? [];
  const divestitures = groundedFacts?.divestitures ?? [];

  if (!acquisitions.length && !divestitures.length) {
    return (
      <div className="text-sm text-muted-foreground py-4" data-testid="text-ma-activity-empty">
        No M&amp;A activity captured for this company yet.
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="panel-ma-activity">
      {acquisitions.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-green-600" />
              Recent Acquisitions
            </h3>
            <Badge variant="outline" className="text-xs" data-testid="badge-acquisitions-count">
              {acquisitions.length} {acquisitions.length === 1 ? "deal" : "deals"}
            </Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {acquisitions.map((acq, idx) => {
              const announced = formatDate(acq.announced) ?? formatDate(acq.date);
              const completed = formatDate(acq.completed);
              const isPending = completed && /pending/i.test(completed);
              return (
                <div
                  key={`${acq.name}-${idx}`}
                  className="p-3 rounded-lg border bg-white hover:shadow-sm transition-shadow"
                  style={{ borderLeftColor: "#2E7D32", borderLeftWidth: "4px" }}
                  data-testid={`card-acquisition-${idx}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900" data-testid={`text-acquisition-name-${idx}`}>
                        {acq.name}
                      </p>
                      {acq.location && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3 w-3" />
                          <span data-testid={`text-acquisition-location-${idx}`}>{acq.location}</span>
                        </p>
                      )}
                    </div>
                    {isPending ? (
                      <Badge variant="secondary" className="text-[10px] shrink-0" data-testid={`badge-acquisition-status-${idx}`}>
                        Pending
                      </Badge>
                    ) : completed ? (
                      <Badge className="text-[10px] shrink-0 bg-green-100 text-green-800 hover:bg-green-100" data-testid={`badge-acquisition-status-${idx}`}>
                        Completed
                      </Badge>
                    ) : null}
                  </div>
                  {(announced || completed) && (
                    <div className="flex items-center gap-3 mt-2 text-[11px] text-muted-foreground">
                      {announced && (
                        <span className="flex items-center gap-1" data-testid={`text-acquisition-announced-${idx}`}>
                          <Calendar className="h-3 w-3" />
                          Announced: {announced}
                        </span>
                      )}
                      {completed && (
                        <span data-testid={`text-acquisition-completed-${idx}`}>
                          {isPending ? completed : `Closed: ${completed}`}
                        </span>
                      )}
                    </div>
                  )}
                  {acq.description && (
                    <p className="text-xs text-gray-700 mt-2 leading-relaxed" data-testid={`text-acquisition-description-${idx}`}>
                      {acq.description}
                    </p>
                  )}
                  {acq.rationale && (
                    <div className="mt-2 pt-2 border-t border-gray-100">
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wide font-medium">Strategic rationale</p>
                      <p className="text-xs text-gray-700 mt-0.5 flex items-start gap-1" data-testid={`text-acquisition-rationale-${idx}`}>
                        <ArrowRight className="h-3 w-3 mt-0.5 shrink-0 text-green-600" />
                        <span>{acq.rationale}</span>
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {divestitures.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-red-600" />
              Divestitures
            </h3>
            <Badge variant="outline" className="text-xs" data-testid="badge-divestitures-count">
              {divestitures.length} {divestitures.length === 1 ? "deal" : "deals"}
            </Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {divestitures.map((div, idx) => (
              <div
                key={`${div.name}-${idx}`}
                className="p-3 rounded-lg border bg-white hover:shadow-sm transition-shadow"
                style={{ borderLeftColor: "#C8102E", borderLeftWidth: "4px" }}
                data-testid={`card-divestiture-${idx}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900" data-testid={`text-divestiture-name-${idx}`}>
                      {div.name}
                    </p>
                    {div.date && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5" data-testid={`text-divestiture-date-${idx}`}>
                        <Calendar className="h-3 w-3" />
                        {div.date}
                      </p>
                    )}
                  </div>
                  {div.value && (
                    <Badge className="text-[10px] shrink-0 bg-red-100 text-red-800 hover:bg-red-100" data-testid={`badge-divestiture-value-${idx}`}>
                      {div.value}
                    </Badge>
                  )}
                </div>
                {div.description && (
                  <p className="text-xs text-gray-700 mt-2 leading-relaxed" data-testid={`text-divestiture-description-${idx}`}>
                    {div.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function isFormerExec(title: string): boolean {
  return /former|departed|interim/i.test(title);
}

export function ExtendedLeadershipPanel() {
  const config = useCompanyConfig();
  const additional = config.groundedFacts?.additionalExecutives ?? [];

  type Exec = { title: string; name: string; location?: string; focus?: string; isCore?: boolean };
  const coreExecs: Exec[] = [];
  if (config.ceo) coreExecs.push({ title: "CEO", name: config.ceo, isCore: true });
  if (config.cfo) coreExecs.push({ title: "CFO", name: config.cfo, isCore: true });
  if (config.cro) coreExecs.push({ title: "CRO", name: config.cro, isCore: true });

  const additionalExecs: Exec[] = additional.map((e) => ({
    title: e.title,
    name: e.name,
    location: e.location,
    focus: e.focus,
  }));

  const allExecs = [...coreExecs, ...additionalExecs];

  if (allExecs.length === 0) {
    return (
      <div className="text-sm text-muted-foreground py-4" data-testid="text-leadership-empty">
        No executive details captured for this company yet.
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="panel-extended-leadership">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {coreExecs.length} core {coreExecs.length === 1 ? "executive" : "executives"}
          {additionalExecs.length > 0 && ` + ${additionalExecs.length} extended team ${additionalExecs.length === 1 ? "leader" : "leaders"}`}
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {allExecs.map((exec, idx) => {
          const former = !exec.isCore && isFormerExec(exec.title);
          return (
            <div
              key={`${exec.title}-${exec.name}-${idx}`}
              className={`p-3 rounded-lg border bg-white hover:shadow-sm transition-shadow ${former ? "opacity-70" : ""}`}
              style={{
                borderLeftColor: exec.isCore ? "var(--color-brand-primary)" : "var(--color-util-purple,#7c3aed)",
                borderLeftWidth: "4px",
              }}
              data-testid={`card-executive-${idx}`}
            >
              <div className="flex items-start gap-2">
                <div className="p-1.5 rounded-md bg-gray-50 shrink-0">
                  <Users className="h-3.5 w-3.5 text-gray-500" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground" data-testid={`text-executive-title-${idx}`}>
                      {exec.title}
                    </p>
                    {exec.isCore ? (
                      <Badge variant="outline" className="text-[9px] py-0 h-4">Core</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[9px] py-0 h-4 border-purple-200 text-purple-700">Extended</Badge>
                    )}
                    {former && (
                      <Badge variant="secondary" className="text-[9px] py-0 h-4">Departed</Badge>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-gray-900 mt-0.5" data-testid={`text-executive-name-${idx}`}>
                    {exec.name}
                  </p>
                  {exec.location && (
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-1">
                      <MapPin className="h-3 w-3" />
                      <span data-testid={`text-executive-location-${idx}`}>{exec.location}</span>
                    </p>
                  )}
                  {exec.focus && (
                    <p className="text-[11px] text-gray-700 mt-1 leading-relaxed" data-testid={`text-executive-focus-${idx}`}>
                      {exec.focus}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
