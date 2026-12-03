import { useRef, useState, type Ref } from "react";
import { ChevronDown, ChevronUp, SlidersHorizontal, WalletCards } from "lucide-react";
import { calculateVroValue, conversionActionLabels, type VroInputs } from "@shared/vroAgent";
import { formatCompactCurrency } from "@shared/compactCurrency";
import { formatFiniteFixed, formatFiniteNumber } from "@/lib/formatters";

type ValueResult = ReturnType<typeof calculateVroValue>;

const money = (value: number) => formatCompactCurrency(value, "EUR", "en-IE");
const number = (value: number) => formatFiniteNumber(value, { maximumFractionDigits: 0 }, "—", "en-IE");

function Field({ label, value, min = 0, max, step = 1, suffix, onChange, inputRef }: {
  label: string; value: number; min?: number; max?: number; step?: number; suffix?: string; onChange: (value: number) => void; inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[.11em] text-[#697981]">{label}</span>
      <span className="flex items-center rounded-md border border-[#d5dfde] bg-white focus-within:border-[#147c72] focus-within:ring-2 focus-within:ring-[#147c72]/10">
        <input
          ref={inputRef} type="number" min={min} max={max} step={step} value={value}
          onChange={(event) => {
            const parsed = Number(event.target.value);
            const bounded = Math.max(min, Number.isFinite(parsed) ? parsed : min);
            onChange(max === undefined ? bounded : Math.min(max, bounded));
          }}
          className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm font-medium tabular-nums text-[#183039] outline-none"
          aria-label={label}
        />
        {suffix && <span className="pr-3 text-xs text-[#78878c]">{suffix}</span>}
      </span>
    </label>
  );
}

export function VroValuePanel({ inputs, onChange, actions, onActionChange }: {
  inputs: VroInputs; onChange: (next: VroInputs) => void; actions: boolean[]; onActionChange: (index: number, checked: boolean) => void;
}) {
  const [formulaOpen, setFormulaOpen] = useState(false);
  const investmentRef = useRef<HTMLInputElement>(null);
  const result: ValueResult = calculateVroValue(inputs);
  const update = (key: keyof VroInputs, value: number) => onChange({ ...inputs, [key]: value });

  const levers = [
    { label: "Self-service resolution", sub: "Contained contacts × cost per contact", value: result.selfService, color: "bg-[#147c72]" },
    { label: "Agent assist", sub: "Remaining work × handling-time reduction", value: result.agentAssist, color: "bg-[#4e8790]" },
    { label: "After-call automation", sub: "Residual handling pool × ACW reduction", value: result.afterCall, color: "bg-[#8b9d6e]" },
    { label: "Quality & insight", sub: "Residual handling pool × failure-demand avoided", value: result.quality, color: "bg-[#c79554]" },
  ];

  return (
    <section className="overflow-hidden rounded-xl border border-[#dce5e2] bg-[#fbfcf8] shadow-[0_10px_30px_rgba(28,54,55,.045)]" aria-labelledby="value-title">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e4ebe7] px-5 py-5 sm:px-7">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-[#668078]">
            <WalletCards className="h-3.5 w-3.5" /> Value realization model
          </div>
          <h2 id="value-title" className="font-[family-name:var(--font-display)] text-[22px] font-semibold tracking-[-.035em] text-[#183039]">Capacity to cash</h2>
          <p className="mt-1 max-w-xl text-sm leading-5 text-[#687a7d]">Edit operating assumptions. Value recalculates immediately; realization depends on the actions below.</p>
        </div>
        <div className="rounded-md border border-[#dbe7e1] bg-[#eef5f0] px-3 py-2 text-xs font-medium text-[#3e6557]">
          Annualized · EUR
        </div>
      </header>

      <div className="grid gap-0 xl:grid-cols-[minmax(0,1.08fr)_minmax(320px,.92fr)]">
        <div className="border-b border-[#e4ebe7] px-5 py-6 sm:px-7 xl:border-b-0 xl:border-r">
          <div className="mb-5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.13em] text-[#6d807e]">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Operating assumptions
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Field label="Annual policy volume" value={inputs.volume} max={1_000_000_000} step={1000} onChange={(v) => update("volume", Math.floor(v))} />
            <Field label="Baseline cost / contact" value={inputs.baselineCost} max={100_000} step={0.1} suffix="EUR" onChange={(v) => update("baselineCost", v)} />
            <Field label="Adoption" value={inputs.adoptionPct ?? 100} max={100} suffix="%" onChange={(v) => update("adoptionPct", v)} />
            <Field label="Expected benefit rate" value={inputs.expectedBenefitPct ?? 100} max={100} suffix="%" onChange={(v) => update("expectedBenefitPct", v)} />
            <Field label="Containment target" value={inputs.containmentPct} max={100} suffix="%" onChange={(v) => update("containmentPct", v)} />
            <Field label="Handling / AHT reduction" value={inputs.ahtCutPct} max={100} suffix="%" onChange={(v) => update("ahtCutPct", v)} />
            <Field label="After-call reduction" value={inputs.afterCallReductionPct} max={100} suffix="%" onChange={(v) => update("afterCallReductionPct", v)} />
            <Field label="Quality avoidance" value={inputs.qualityAvoidancePct} max={100} suffix="%" onChange={(v) => update("qualityAvoidancePct", v)} />
            <Field label="AI run cost / contained contact" value={inputs.aiRunCost} max={100_000} step={0.1} suffix="EUR" onChange={(v) => update("aiRunCost", v)} />
            <Field label="Annual operating cost" value={inputs.annualOperatingCost ?? 0} max={1_000_000_000_000} step={1000} suffix="EUR" onChange={(v) => update("annualOperatingCost", v)} />
            <Field label="Implementation investment" value={inputs.implementationCost} max={1_000_000_000_000} step={10000} suffix="EUR" inputRef={investmentRef} onChange={(v) => update("implementationCost", v)} />
          </div>
          <div className="mt-5 rounded-lg bg-[#f0f4ef] px-4 py-3">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="cash-conversion" className="text-sm font-semibold text-[#273f42]">Cash conversion</label>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#147c72]">{inputs.cashConversionPct}%</span>
            </div>
            <input
              id="cash-conversion" type="range" min={0} max={100} value={inputs.cashConversionPct}
              onChange={(event) => update("cashConversionPct", Number(event.target.value))}
              className="mt-3 h-1.5 w-full cursor-pointer accent-[#147c72]"
            />
            <div className="mt-1 flex justify-between text-[10px] text-[#81908c]"><span>0% · capacity only</span><span>100% · fully realized</span></div>
          </div>
          <div className="mt-5">
            <h3 className="text-[11px] font-bold uppercase tracking-[.13em] text-[#6d807e]">Conversion actions</h3>
            <p className="mt-1 text-xs text-[#7a8987]">Operational commitments required to convert released capacity into cash.</p>
            <div className="mt-3 space-y-2">
              {conversionActionLabels.map((label, index) => (
                <label key={label} className="flex cursor-pointer items-center gap-3 rounded-md border border-[#e2e9e5] bg-white px-3 py-2.5 text-sm text-[#33484a] transition-colors hover:border-[#9ebbb0]">
                  <input type="checkbox" checked={actions[index] ?? false} onChange={(event) => onActionChange(index, event.target.checked)} className="h-4 w-4 accent-[#147c72]" />
                  {label}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 py-6 sm:px-7">
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold uppercase tracking-[.13em] text-[#6d807e]">Four value levers</div>
            <span className="font-mono text-[11px] text-[#83918d]">{number(result.containedVolume)} contacts contained</span>
          </div>
          <div className="mt-4 space-y-4">
            {levers.map((lever) => (
              <div key={lever.label}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${lever.color}`} />
                    <div><div className="text-sm font-semibold text-[#294044]">{lever.label}</div><div className="mt-0.5 text-[11px] leading-4 text-[#84918e]">{lever.sub}</div></div>
                  </div>
                  <span className="shrink-0 font-mono text-sm tabular-nums text-[#30494a]">{money(lever.value)}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 border-t border-dashed border-[#d6e0dc] pt-4">
            <div className="flex justify-between text-sm text-[#617371]"><span>Gross capacity created</span><span className="font-mono tabular-nums">{money(result.grossCapacity)}</span></div>
            <div className="mt-2 flex justify-between text-sm text-[#617371]"><span>Less · annual operating cost</span><span className="font-mono tabular-nums">− {money(result.annualOperatingCost)}</span></div>
            <div className="mt-2 flex justify-between text-sm text-[#617371]"><span>Less · AI run costs</span><span className="font-mono tabular-nums">− {money(result.aiRunCosts)}</span></div>
            <div className="mt-2 flex justify-between border-t border-[#e2e9e5] pt-3 text-sm font-semibold text-[#294044]"><span>Net capacity created</span><span className="font-mono tabular-nums">{money(result.netCapacity)}</span></div>
          </div>

          <div className="mt-5 rounded-lg bg-[#173a40] px-4 py-4 text-[#eff6ed]">
            <div className="flex items-center justify-between gap-3">
              <div><div className="text-[10px] font-bold uppercase tracking-[.14em] text-[#a8c6b8]">Annual cash value</div><div className="mt-1 text-xs text-[#c0d2ca]">Net capacity × {inputs.cashConversionPct}% cash conversion</div></div>
              <div className="text-right font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-.035em] tabular-nums">{money(result.annualCashValue)}</div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3">
              <div><div className="text-[10px] uppercase tracking-[.12em] text-[#a8c6b8]">Payback</div>{inputs.implementationCost <= 0 ? <button type="button" onClick={() => investmentRef.current?.focus()} className="mt-1 text-left text-sm font-semibold underline decoration-white/35 underline-offset-2 hover:text-white">Enter investment</button> : result.paybackMonths === null ? <div className="mt-1 text-sm font-semibold">No payback</div> : <div className="mt-1 text-sm font-semibold">{formatFiniteFixed(result.paybackMonths, 1)} months</div>}</div>
              <div><div className="text-[10px] uppercase tracking-[.12em] text-[#a8c6b8]">Year-one net</div>{inputs.implementationCost <= 0 ? <button type="button" onClick={() => investmentRef.current?.focus()} className="mt-1 text-left text-sm font-semibold underline decoration-white/35 underline-offset-2 hover:text-white">Enter investment</button> : <div className="mt-1 text-sm font-semibold tabular-nums">{money(result.yearOneNetValue)}</div>}</div>
            </div>
          </div>
          <button type="button" onClick={() => setFormulaOpen((open) => !open)} aria-expanded={formulaOpen} className="mt-4 flex w-full items-center justify-between rounded-md px-1 py-2 text-left text-xs font-semibold text-[#59716e] hover:text-[#147c72]">
            <span>How the value is calculated</span>{formulaOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {formulaOpen && (
            <div className="space-y-2 rounded-md border border-[#e1e9e4] bg-white p-3 text-[11px] leading-5 text-[#637673]">
              <p><strong className="text-[#344d4d]">Self-service:</strong> annual volume × containment × baseline cost.</p>
              <p><strong className="text-[#344d4d]">Agent assist:</strong> non-contained volume × baseline cost × AHT reduction.</p>
              <p><strong className="text-[#344d4d]">After-call & quality:</strong> sequential percentages of the residual human-handling cost pool.</p>
              <p><strong className="text-[#344d4d]">Net capacity:</strong> four levers less contained-volume AI run costs. Annual cash value applies the conversion slider; payback is implementation investment ÷ monthly cash value.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
