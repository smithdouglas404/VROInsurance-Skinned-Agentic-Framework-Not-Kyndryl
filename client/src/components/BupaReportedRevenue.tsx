import type { BupaReportSegment } from "@shared/bupaGroupReport";
import { bupaRevenueHeadline, formatBupaReportedMoney } from "@shared/bupaGroupRevenue";
import { formatFiniteNumber } from "@/lib/formatters";

export function BupaReportedRevenue({segment,compact=false}:{segment?:BupaReportSegment;compact?:boolean}) {
  const revenue=bupaRevenueHeadline(segment);
  if(!revenue) return null;
  return <div className="min-w-0 mb-2" data-testid={`reported-revenue-${segment!.key}`}>
    <p className={`${compact?"text-[10px]":"text-xs"} text-slate-500`}>{revenue.label} · FY2025</p>
    <p className={`${compact?"text-lg":"text-2xl"} font-bold text-sky-800`} title={`GBP ${formatFiniteNumber(revenue.current, {}, "—", "en-GB")} million`}>
      {formatBupaReportedMoney(revenue.current)}
    </p>
    {revenue.prior!==undefined&&<p className="text-[10px] text-slate-500">FY2024: {formatBupaReportedMoney(revenue.prior)}</p>}
  </div>;
}
