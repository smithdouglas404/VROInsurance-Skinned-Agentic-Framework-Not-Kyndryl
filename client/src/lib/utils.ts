import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$", EUR: "\u20AC", GBP: "\u00A3", JPY: "\u00A5", CNY: "\u00A5",
  CHF: "CHF", CAD: "CA$", AUD: "A$", INR: "\u20B9", KRW: "\u20A9",
  BRL: "R$", MXN: "MX$", SEK: "kr", NOK: "kr", DKK: "kr",
  PLN: "z\u0142", CZK: "K\u010D", HUF: "Ft", TRY: "\u20BA", ZAR: "R",
  SGD: "S$", HKD: "HK$", TWD: "NT$", THB: "\u0E3F", IDR: "Rp",
  MYR: "RM", PHP: "\u20B1", VND: "\u20AB", AED: "AED", SAR: "SAR",
  ILS: "\u20AA", RUB: "\u20BD", NZD: "NZ$", CLP: "CL$", COP: "CO$",
  ARS: "AR$", PEN: "S/ ", EGP: "E\u00A3", NGN: "\u20A6",
};

let _storedCurrency: string | null = null;
try { _storedCurrency = typeof localStorage !== 'undefined' ? localStorage.getItem('activeCurrency') : null; } catch {}
let _activeCurrency = _storedCurrency || "USD";
let _activeLocale = (typeof localStorage !== 'undefined' ? localStorage.getItem('activeLocale') : null) || "en-US";

export function setActiveCurrencyConfig(currency: string, locale: string) {
  _activeCurrency = currency || "USD";
  _activeLocale = locale || "en-US";
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('activeCurrency', _activeCurrency);
      localStorage.setItem('activeLocale', _activeLocale);
    }
  } catch {}
}

export function getActiveCurrencySymbol(): string {
  return CURRENCY_SYMBOLS[_activeCurrency.toUpperCase()] || _activeCurrency;
}

export function localizeText(text: string): string {
  const sym = getActiveCurrencySymbol();
  return text.replace(/€/g, sym);
}

export function localizeUnit(unit: string): string {
  const sym = getActiveCurrencySymbol();
  return unit.replace(/€/g, sym);
}

export function getActiveCurrencyConfig() {
  return { currency: _activeCurrency, locale: _activeLocale };
}

export function formatCurrency(value: number | string | undefined, overrideCurrency?: string, overrideLocale?: string): string {
  if (value === undefined || value === null) return "";
  const num = typeof value === "string" ? parseFloat(value.replace(/[^\d.-]/g, "")) : value;
  if (isNaN(num)) return value.toString();

  const currency = overrideCurrency || _activeCurrency;
  const locale = overrideLocale || _activeLocale;

  const absNum = Math.abs(num);
  if (absNum >= 1000000000) return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1
  }).format(num);

  if (absNum >= 1000000) return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1
  }).format(num);

  if (absNum >= 1000) return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 0
  }).format(num);

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(num);
}
