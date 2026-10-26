import { useMemo, useState } from "react";
import { AlertTriangle, TrendingUp } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MondayVroTemporalFact } from "@shared/schema";
import { formatCompactCurrency } from "@shared/compactCurrency";

function dateValue(value: unknown): number {
  const timestamp = Date.parse(String(value));
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function formatValue(value: number): string {
  return formatCompactCurrency(value, "EUR", "en-IE");
}

function formatDate(value: number): string {
  return new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", year: "numeric" }).format(value);
}

export function MondayValueHistory({ updates }: { updates: MondayVroTemporalFact[] }) {
  const [selectedItemId, setSelectedItemId] = useState("");
  const values = useMemo(() => updates
    .filter(fact => fact.targetField === "modeledValue" && typeof fact.value === "number")
    .sort((a, b) => dateValue(a.recordedAt) - dateValue(b.recordedAt)), [updates]);
  const notes = useMemo(() => updates
    .filter(fact => fact.targetField === "evaluationNotes" && typeof fact.value === "string" && fact.value.trim())
    .sort((a, b) => dateValue(b.recordedAt) - dateValue(a.recordedAt)), [updates]);
  const items = useMemo(() => {
    const byId = new Map<string, { id: string; name: string }>();
    for (const fact of [...values].reverse()) {
      if (!byId.has(fact.itemId)) byId.set(fact.itemId, { id: fact.itemId, name: fact.itemName });
    }
    return [...byId.values()];
  }, [values]);
  const effectiveItemId = items.some(item => item.id === selectedItemId) ? selectedItemId : items[0]?.id || "";
  const series = values
    .filter(fact => fact.itemId === effectiveItemId)
    .map(fact => ({
      timestamp: dateValue(fact.recordedAt),
      value: fact.value as number,
      recordedAt: String(fact.recordedAt),
      sourceEvent: fact.sourceEventId,
    }));
  const latestNote = notes[0];
  const noteText = typeof latestNote?.value === "string" ? latestNote.value : "";
  const reviewFlag = /\bcritical\b|requires formal finance\/actuarial sign-off/i.test(noteText);
  const formatTick = (timestamp: number) => timestamp ? new Intl.DateTimeFormat("en-IE", { month: "short", day: "numeric" }).format(timestamp) : "";

  return (
    <section className="rounded-lg border bg-white p-4" data-testid="monday-value-history">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <TrendingUp className="h-4 w-4 text-[#1F74AD]" />
            Modeled value history
          </h2>
          <p className="mt-1 text-xs text-slate-500">Monday source updates · planning values, not Finance-validated realized value</p>
        </div>
        {items.length > 1 && (
          <label className="text-xs text-slate-600">
            Case
            <select
              className="ml-2 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
              value={effectiveItemId}
              onChange={event => setSelectedItemId(event.target.value)}
              aria-label="Select Monday item for modeled value history"
            >
              {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        )}
      </div>

      {reviewFlag && (
        <div role="status" className="mb-3 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div><strong>Review requested</strong><p className="mt-0.5 whitespace-pre-wrap">{noteText}</p><small>Advisory only. This does not approve a case or change Finance values.</small></div>
        </div>
      )}

      {series.length ? (
        <div className="h-56 w-full" role="img" aria-label={`Modeled value history for ${items.find(item => item.id === effectiveItemId)?.name || "selected Monday item"}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ top: 8, right: 12, bottom: 4, left: 12 }}>
              <CartesianGrid stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="timestamp"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={formatTick}
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
              />
              <YAxis
                type="number"
                domain={["auto", "auto"]}
                tickFormatter={value => formatValue(Number(value))}
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
                width={78}
              />
              <Tooltip
                labelFormatter={value => formatDate(Number(value))}
                formatter={value => [formatValue(Number(value)), "Modeled value"]}
                contentStyle={{ borderRadius: 8, borderColor: "#cbd5e1", fontSize: 12 }}
              />
              <Line
                type="linear"
                dataKey="value"
                name="Modeled value"
                stroke="#1F74AD"
                strokeWidth={2}
                dot={series.length < 10}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex h-28 items-center justify-center rounded-md border border-dashed border-slate-200 text-sm text-slate-500">
          No mapped Monday value history is available yet.
        </div>
      )}

      {latestNote && !reviewFlag && (
        <p className="mt-3 border-t pt-3 text-sm text-slate-700">
          <strong className="font-medium text-slate-900">Latest evaluation note:</strong>{" "}
          {noteText}
        </p>
      )}
    </section>
  );
}
