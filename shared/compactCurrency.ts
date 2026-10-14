/**
 * Format large currency values with compact magnitudes for readable dashboards.
 * Values below one million retain normal currency formatting and grouping.
 */
export function formatCompactCurrency(
  value: number,
  currency = "USD",
  locale = "en-US",
  options: { minimumFractionDigits?: number; maximumFractionDigits?: number } = {},
): string {
  if (!Number.isFinite(value)) return "—";

  const code = /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : "USD";
  const compact = Math.abs(value) >= 1_000_000;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      ...(compact
        ? { notation: "compact" as const, minimumFractionDigits: 0, maximumFractionDigits: 1 }
        : {
          minimumFractionDigits: options.minimumFractionDigits ?? 0,
          maximumFractionDigits: options.maximumFractionDigits ?? 0,
        }),
    }).format(value);
  } catch {
    const number = new Intl.NumberFormat(locale, {
      ...(compact
        ? { notation: "compact" as const, minimumFractionDigits: 0, maximumFractionDigits: 1 }
        : {
          minimumFractionDigits: options.minimumFractionDigits ?? 0,
          maximumFractionDigits: options.maximumFractionDigits ?? 0,
        }),
    }).format(value);
    return `${code} ${number}`;
  }
}
