import { getActiveCurrencyConfig } from "./utils";

function getSymbol(): string {
  const { currency } = getActiveCurrencyConfig();
  const symbols: Record<string, string> = {
    USD: "$", EUR: "\u20AC", GBP: "\u00A3", JPY: "\u00A5", CNY: "\u00A5",
    CHF: "CHF", CAD: "CA$", AUD: "A$", INR: "\u20B9", KRW: "\u20A9",
    BRL: "R$", MXN: "MX$", SEK: "kr", NOK: "kr", DKK: "kr",
    PLN: "z\u0142", CZK: "K\u010D", HUF: "Ft", TRY: "\u20BA", ZAR: "R",
    SGD: "S$", HKD: "HK$", TWD: "NT$", THB: "\u0E3F", IDR: "Rp",
    MYR: "RM", PHP: "\u20B1", VND: "\u20AB", AED: "AED", SAR: "SAR",
    ILS: "\u20AA", RUB: "\u20BD", NZD: "NZ$",
  };
  return symbols[currency.toUpperCase()] || currency;
}

export function formatMoney(valueInMillions: number | null | undefined): string {
  if (valueInMillions === null || valueInMillions === undefined) {
    return "N/A";
  }
  if (valueInMillions === 0) {
    const sym = getSymbol();
    return `${sym}0`;
  }
  const sym = getSymbol();
  if (Math.abs(valueInMillions) >= 1000) {
    return `${sym}${(valueInMillions / 1000).toFixed(1)}B`;
  }
  if (Math.abs(valueInMillions) >= 1) {
    return `${sym}${valueInMillions.toFixed(1)}M`;
  }
  if (Math.abs(valueInMillions) >= 0.001) {
    return `${sym}${(valueInMillions * 1000).toFixed(0)}K`;
  }
  return `${sym}0`;
}

export function formatFinancial(valueInMillions: number | null | undefined, pendingLabel: string = "Data Pending"): string {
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

export function formatValueInMillions(valueInMillions: number): string {
  const sym = getSymbol();
  if (valueInMillions >= 1000) {
    return `${sym}${(valueInMillions / 1000).toFixed(1)}B`;
  }
  if (valueInMillions >= 100) {
    return `${sym}${valueInMillions.toFixed(0)}M`;
  }
  if (valueInMillions >= 1) {
    return `${sym}${valueInMillions.toFixed(1)}M`;
  }
  if (valueInMillions >= 0.001) {
    return `${sym}${(valueInMillions * 1000).toFixed(0)}K`;
  }
  return `${sym}${valueInMillions.toFixed(2)}M`;
}

export function formatLargeNumber(value: number, unit: string = ''): string {
  if (value >= 1000000000) {
    return `${(value / 1000000000).toFixed(1)}B${unit}`;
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

export function formatValueWithUnit(value: number, unit: string): string {
  const sym = getSymbol();
  const lcUnit = unit.toLowerCase();

  if (lcUnit === '€m' || lcUnit === '$m' || lcUnit === 'gbp m' || lcUnit.endsWith('m') && (unit.startsWith('€') || unit.startsWith('$') || unit.startsWith('£'))) {
    return `${sym}${value}M`;
  }
  if (lcUnit === '€bn' || lcUnit === '€b' || lcUnit === '$bn' || lcUnit === '$b' || lcUnit === '£bn' || lcUnit === '£b') {
    return `${sym}${value}B`;
  }
  if (lcUnit === '€k' || lcUnit === '$k' || lcUnit === '£k') {
    return `${sym}${value}K`;
  }
  if (unit.startsWith('€') || unit.startsWith('$') || unit.startsWith('£')) {
    return `${sym}${value}${unit.slice(1).toUpperCase()}`;
  }
  const needsSpace = unit && !unit.startsWith('%') && !unit.startsWith('x');
  return `${value}${needsSpace ? ' ' : ''}${unit}`;
}
