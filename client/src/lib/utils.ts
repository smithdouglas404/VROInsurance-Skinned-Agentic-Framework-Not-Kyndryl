import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

let _activeCurrency = "EUR";
let _activeLocale = "de-DE";

export function setActiveCurrencyConfig(currency: string, locale: string) {
  _activeCurrency = currency || "EUR";
  _activeLocale = locale || "de-DE";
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
