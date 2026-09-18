import { getActiveCurrencyConfig } from "./utils";
import { formatReportedMetricValue } from "@shared/reportedMetricValue";

function getSymbol(): string {
  const { currency } = getActiveCurrencyConfig();
  const symbols: Record<string, string> = {
    USD: "$", EUR: "\u20AC", GBP: "\u00A3", JPY: "\u00A5", CNY: "\u00A5",
    CHF: "CHF", CAD: "CA$", AUD: "A$", INR: "\u20B9", KRW: "\u20A9",
    BRL: "R$", MXN: "MX$", SEK: "kr", NOK: "kr", DKK: "kr",
    PLN: "z\u0142", CZK: "K\u010D", HUF: "Ft", TRY: "\u20BA", ZAR: "R",
    SGD: "S$", HKD: "HK$", TWD: "NT$", THB: "\u0E3F", IDR: "Rp",
    MYR: "RM", PHP: "\u20B1", VND: "\u20AB", AED: "AED", SAR: "SAR",
    ILS: "\u20AA", RUB: "\u20BD", NZD: "NZ$", PEN: "S/ ", COP: "COL$",
    CLP: "CLP$", ARS: "AR$", PYG: "\u20B2", UYU: "$U", BOB: "Bs",
  };
  return symbols[currency.toUpperCase()] || currency;
}

function fmtPrefix(sym: string, value: string): string {
  const needsSpace = sym.length > 1 && /[A-Za-z]$/.test(sym);
  return needsSpace ? `${sym} ${value}` : `${sym}${value}`;
}

function formatMoneyWithSymbol(valueInMillions: number | null | undefined, sym: string): string {
  if (valueInMillions === null || valueInMillions === undefined) {
    return "N/A";
  }
  if (valueInMillions === 0) {
    return fmtPrefix(sym, "0");
  }
  // Promote 999.5+ to B (otherwise toFixed(1) would print "1000.0M").
  if (Math.abs(valueInMillions) >= 999.95) {
    return fmtPrefix(sym, `${(valueInMillions / 1000).toFixed(2)}B`);
  }
  if (Math.abs(valueInMillions) >= 1) {
    return fmtPrefix(sym, `${valueInMillions.toFixed(1)}M`);
  }
  if (Math.abs(valueInMillions) >= 0.001) {
    return fmtPrefix(sym, `${(valueInMillions * 1000).toFixed(0)}K`);
  }
  return fmtPrefix(sym, "0");
}

export function formatMoney(valueInMillions: number | null | undefined): string {
  return formatMoneyWithSymbol(valueInMillions, getSymbol());
}

export function formatFinancial(valueInMillions: number | null | undefined, pendingLabel: string = "—"): string {
  if (valueInMillions === null || valueInMillions === undefined || valueInMillions === 0) {
    return pendingLabel;
  }
  return formatMoney(valueInMillions);
}

export function formatPercent(value: number | null | undefined, pendingLabel: string = "—"): string {
  if (value === null || value === undefined) {
    return pendingLabel;
  }
  return `${value >= 0 ? "+" : ""}${value}%`;
}

export function hasFinancialData(value: number | null | undefined): boolean {
  return value !== null && value !== undefined && value !== 0;
}

export function formatValueInMillions(valueInMillions: number | null | undefined): string {
  if (valueInMillions == null || !Number.isFinite(valueInMillions)) return "Not recorded";
  const sym = getSymbol();
  // Handle the rounding crossover: 999.5 would render as "1000M". Promote to B early.
  if (valueInMillions >= 999.5) {
    return fmtPrefix(sym, `${(valueInMillions / 1000).toFixed(2)}B`);
  }
  if (valueInMillions >= 100) {
    return fmtPrefix(sym, `${valueInMillions.toFixed(0)}M`);
  }
  if (valueInMillions >= 1) {
    return fmtPrefix(sym, `${valueInMillions.toFixed(1)}M`);
  }
  if (valueInMillions >= 0.001) {
    return fmtPrefix(sym, `${(valueInMillions * 1000).toFixed(0)}K`);
  }
  return fmtPrefix(sym, `${valueInMillions.toFixed(2)}M`);
}

export function formatLargeNumber(value: number, unit: string = ''): string {
  if (value >= 1000000000) {
    return `${(value / 1000000000).toFixed(2)}B${unit}`;
  }
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M${unit}`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1)}K${unit}`;
  }
  return `${value}${unit}`;
}

export function formatPercentSimple(value: number, decimals: number = 1): string {
  return `${value.toFixed(decimals)}%`;
}

export function formatCurrency(value: number, currency?: string): string {
  const { currency: activeCurrency, locale } = getActiveCurrencyConfig();
  const currencyCode = currency || activeCurrency;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    const sym = currency || getSymbol();
    return `${sym}${value.toLocaleString()}`;
  }
}

export function formatDisplayValue(value: number, isInMillions: boolean = true): string {
  if (isInMillions) {
    return formatValueInMillions(value);
  }
  return formatLargeNumber(value);
}

/**
 * Extracts a compact ROI label (e.g. "28.7% IRR") from a substantive ROI string
 * like "€126m NPV · 28.7% IRR · 2.7-yr payback (NBV margin uplift)".
 * Falls back to the raw string when no IRR is present, or "—" when blank.
 */
export function formatRoiCompact(roi: string | null | undefined, fallback: string = "—"): string {
  if (!roi || !roi.trim()) return fallback;
  const irrMatch = roi.match(/(\d+(?:\.\d+)?)\s*%\s*IRR/i);
  if (irrMatch) return `${irrMatch[1]}% IRR`;
  const pctMatch = roi.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) return `${pctMatch[1]}%`;
  return roi.length > 28 ? roi.slice(0, 25) + "…" : roi;
}

/**
 * Returns a non-empty ROI string for display, falling back to "—" when blank.
 */
export function formatRoi(roi: string | null | undefined, fallback: string = "—"): string {
  return roi && roi.trim() ? roi : fallback;
}

export function formatValueWithUnit(value: number | null | undefined, unit: string): string {
  if (value == null || !Number.isFinite(value)) return "Not recorded";
  if (!unit) return `${value} (unit not recorded)`;
  // Reported-metric units commonly put an ISO currency code after the scale
  // ("B USD", "million GBP"). Unlike legacy symbol-only project budget units,
  // these are authoritative and must not inherit the active tenant currency.
  if (/\b(?:USD|EUR|GBP|JPY|CNY|CHF|CAD|AUD|INR|KRW|BRL|MXN|SGD|HKD|PEN)\b/i.test(unit)) {
    return formatReportedMetricValue(value, unit);
  }
  const sym = getSymbol();
  const lcUnit = unit.toLowerCase();

  const currencyPrefixes = ['€', '$', '£', '¥', '₹', 'S/', 'R$'];
  const hasCurrencyPrefix = currencyPrefixes.some(p => unit.startsWith(p));
  if (hasCurrencyPrefix || lcUnit === 'gbp m') {
    const prefixLen = currencyPrefixes.find(p => unit.startsWith(p))?.length || 1;
    const suffix = hasCurrencyPrefix ? unit.slice(prefixLen).toLowerCase().trim() : unit.slice(4).toLowerCase().trim();
    // Currency-with-magnitude: retain the recorded symbol while values auto-promote
    // (e.g. 1405.89999...M -> €1.41B, 10058M -> €10.06B) and floating point
    // precision artifacts never reach the UI.
    const recordedSymbol = hasCurrencyPrefix ? unit.slice(0, prefixLen) : "GBP";
    if (suffix === 'm') return formatMoneyWithSymbol(value, recordedSymbol);
    if (suffix === 'bn' || suffix === 'b') return formatMoneyWithSymbol(value * 1000, recordedSymbol);
    if (suffix === 'k') return formatMoneyWithSymbol(value / 1000, recordedSymbol);
    return fmtPrefix(recordedSymbol, `${Number(value.toFixed(2))}${suffix.toUpperCase()}`);
  }
  const needsSpace = unit && !unit.startsWith('%') && !unit.startsWith('x');
  return `${value}${needsSpace ? ' ' : ''}${unit}`;
}
