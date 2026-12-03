export type ReportedMetricInput = string | number | null | undefined;

export interface ParsedReportedMetricValue {
  numericValue: number | null;
  /** Value normalized to the base unit (for example, 967 B => 967e9). */
  absoluteValue: number | null;
  magnitude: "K" | "M" | "B" | "T" | null;
  currencyCode: string | null;
  unit: string;
  isCurrency: boolean;
  isPercentage: boolean;
  passthrough: string | null;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$", EUR: "€", GBP: "£", JPY: "¥", CNY: "¥", INR: "₹",
  KRW: "₩", BRL: "R$", CAD: "CA$", AUD: "A$", SGD: "S$",
  HKD: "HK$", TWD: "NT$", NZD: "NZ$", MXN: "MX$", PEN: "S/",
  CHF: "CHF", AED: "AED", SAR: "SAR", ZAR: "R",
};

const CURRENCY_CODES = Object.keys(CURRENCY_SYMBOLS);
const MAGNITUDE_PATTERN = "trillion|trillions|tn|t|billion|billions|bn|b|million|millions|mn|mm|m|thousand|thousands|k";
const NUMBER_PATTERN = /[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g;
const QUALIFIED_PATTERN = /\b(?:more\s+than|less\s+than|at\s+least|at\s+most|nearly|approximately|about|around|over|under|top)(?=\s|\d)/i;
const UNAVAILABLE_METRIC_TEXT = /(?:^|[^a-z])(?:unknown|nan|[+-]?infinity|undefined|null|n\/a|na|not available|not reported|not found|not recorded|awaiting entry|tbd|to be determined)(?:[^a-z]|$)|^\s*[—–]\s*$/i;

/** True for numeric values that must not be displayed or treated as a measurement. */
export function isUnavailableMetricValue(value: unknown): boolean {
  if (typeof value === "number") return !Number.isFinite(value);
  return typeof value === "string" && UNAVAILABLE_METRIC_TEXT.test(value.trim());
}

/** Keep invalid placeholders out of displayed fields without changing stored data. */
export function normalizeUnavailableMetricValue<T extends string | number | null | undefined>(value: T): T | null {
  return isUnavailableMetricValue(value) ? null : value;
}

const DISPLAY_VALUE_FIELDS = new Set([
  "currentvalue", "baselinevalue", "targetvalue", "value", "value2023", "value2024", "target2025",
  "current", "target", "progress", "actual", "actualvalue", "threshold", "amount", "employees",
  "ceo", "cfo", "cro", "climatedirector", "owner", "mitigation", "trend", "status", "color",
  "source", "datasource", "reportingperiod", "sourceperiod", "unit", "mscirating",
  "sustainalyticsrating", "assetsundermanagementunit", "adjustedoperatingprofitunit",
  "proprietaryassetsunit", "roi", "roe", "combinedratio", "score", "rating", "industry",
  "scopelabel", "metrics", "vrometrics", "actualpi", "keyresults",
]);

/** Normalize known placeholder fields in API payloads without changing persisted records. */
export function sanitizeUnavailableDisplayFields<T>(input: T): T {
  if (Array.isArray(input)) return input.map((entry) => sanitizeUnavailableDisplayFields(entry)) as T;
  if (!input || typeof input !== "object" || input instanceof Date) return input;
  return Object.fromEntries(Object.entries(input as Record<string, unknown>).map(([key, value]) => {
    const normalizedKey = key.replace(/[_-]/g, "").toLowerCase();
    if (DISPLAY_VALUE_FIELDS.has(normalizedKey)) {
      if (value && typeof value === "object") {
        return [key, sanitizeUnavailableDisplayFields(value)];
      }
      if ((normalizedKey === "metrics" || normalizedKey === "vrometrics" || normalizedKey === "keyresults") &&
          typeof value === "string") {
        try {
          return [key, JSON.stringify(sanitizeUnavailableDisplayFields(JSON.parse(value)))];
        } catch {
          // A plain text metric remains available for display.
        }
      }
      return [key, normalizeUnavailableMetricValue(value as string | number | null | undefined)];
    }
    return [key, sanitizeUnavailableDisplayFields(value)];
  })) as T;
}

/** Whether a value can contribute visible information to a metric card. */
export function hasReportedMetricValue(
  value: ReportedMetricInput,
  unit: string | null | undefined = null,
): boolean {
  if (value == null || (typeof value === "string" && !value.trim()) ||
      isUnavailableMetricValue(value) || isUnavailableMetricValue(unit)) return false;
  const parsed = parseReportedMetricValue(value, unit);
  return parsed.absoluteValue !== null || parsed.passthrough !== "—";
}

function parseMagnitude(text: string): ParsedReportedMetricValue["magnitude"] {
  const match = text.match(new RegExp(`(?:^|[\\s\\d.,$€£¥₹₩/+-])(${MAGNITUDE_PATTERN})(?=$|\\s|[A-Z]{3}\\b)`, "i"));
  if (!match) return null;
  const token = match[1].toLowerCase();
  if (token === "t" || token === "tn" || token.startsWith("trillion")) return "T";
  if (token === "b" || token === "bn" || token.startsWith("billion")) return "B";
  if (token === "k" || token.startsWith("thousand")) return "K";
  return "M";
}

function magnitudeFactor(magnitude: ParsedReportedMetricValue["magnitude"]): number {
  return magnitude === "T" ? 1e12 : magnitude === "B" ? 1e9 : magnitude === "M" ? 1e6 : magnitude === "K" ? 1e3 : 1;
}

function detectCurrency(valueText: string, unitText: string): string | null {
  const combined = `${valueText} ${unitText}`;
  for (const code of CURRENCY_CODES) {
    if (new RegExp(`\\b${code}\\b`, "i").test(combined)) return code;
  }
  // A supplied currency code is authoritative. Symbols are used only when no
  // code is present (the common "$967B" case).
  if (/CA\$/.test(combined)) return "CAD";
  if (/A\$/.test(combined)) return "AUD";
  if (/S\$/.test(combined)) return "SGD";
  if (/HK\$/.test(combined)) return "HKD";
  if (/NT\$/.test(combined)) return "TWD";
  if (/NZ\$/.test(combined)) return "NZD";
  if (/MX\$/.test(combined)) return "MXN";
  if (/R\$/.test(combined)) return "BRL";
  if (/S\//.test(combined)) return "PEN";
  if (combined.includes("€")) return "EUR";
  if (combined.includes("£")) return "GBP";
  if (combined.includes("₹")) return "INR";
  if (combined.includes("₩")) return "KRW";
  if (combined.includes("¥")) return "JPY";
  if (combined.includes("$")) return "USD";
  return null;
}

function semanticUnit(text: string): string {
  let result = text;
  for (const code of CURRENCY_CODES) {
    result = result.replace(new RegExp(`\\b${code}\\b`, "gi"), " ");
  }
  result = result
    .replace(/CA\$|A\$|S\$|HK\$|NT\$|NZ\$|MX\$|R\$|S\/|[$€£¥₹₩]/g, " ")
    .replace(new RegExp(`\\b(?:${MAGNITUDE_PATTERN})\\b`, "gi"), " ")
    .replace(/\b(?:percent|percentage)\b|%/gi, " ")
    .replace(/[-–—,:;()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return result;
}

function qualifiedPassthrough(valueText: string, unitText: string): string {
  const relevantUnit = semanticUnit(unitText);
  const escapedUnit = relevantUnit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!relevantUnit || new RegExp(`\\b${escapedUnit}\\b`, "i").test(valueText)) return valueText;
  // "Top 10" is a band, not an exact ordinal; appending "rank" makes it look exact.
  if (/^\s*top\b/i.test(valueText) && relevantUnit.toLowerCase() === "rank") return valueText;
  return `${valueText} ${relevantUnit}`;
}

export function parseReportedMetricValue(
  value: ReportedMetricInput,
  unit: string | null | undefined = null,
): ParsedReportedMetricValue {
  const unitText = (unit || "").trim();
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) {
    return {
      numericValue: null, absoluteValue: null, magnitude: null,
      currencyCode: null, unit: semanticUnit(unitText), isCurrency: false,
      isPercentage: false, passthrough: "—",
    };
  }

  if (isUnavailableMetricValue(value) || isUnavailableMetricValue(unitText)) {
    return {
      numericValue: null, absoluteValue: null, magnitude: null,
      currencyCode: null, unit: "", isCurrency: false,
      isPercentage: false, passthrough: "—",
    };
  }

  const valueText = String(value).trim();
  const numberMatches = [...valueText.matchAll(NUMBER_PATTERN)];
  const numberMatch = numberMatches[0] || null;
  if (!numberMatch) {
    const normalized = valueText.toLowerCase();
    const passthrough = normalized === "not found" || normalized === "n/a" ? "—" : valueText;
    return {
      numericValue: null, absoluteValue: null, magnitude: null,
      currencyCode: detectCurrency(valueText, unitText), unit: semanticUnit(unitText),
      isCurrency: false, isPercentage: false, passthrough,
    };
  }

  // Ranges, qualifications, and compound observations are not point values.
  // Preserve their wording and return no chart value rather than silently
  // charting the first number found in the sentence.
  if (numberMatches.length !== 1 || QUALIFIED_PATTERN.test(valueText)) {
    return {
      numericValue: null, absoluteValue: null, magnitude: null,
      currencyCode: detectCurrency(valueText, unitText), unit: semanticUnit(unitText),
      isCurrency: false, isPercentage: false,
      passthrough: qualifiedPassthrough(valueText, unitText),
    };
  }

  let numericValue = Number(numberMatch[0].replace(/,/g, ""));
  if (/^\s*\(.*\)\s*$/.test(valueText)) numericValue = -Math.abs(numericValue);
  if (!Number.isFinite(numericValue)) {
    return {
      numericValue: null, absoluteValue: null, magnitude: null,
      currencyCode: null, unit: "", isCurrency: false,
      isPercentage: false, passthrough: "—",
    };
  }
  const explicitMagnitude = parseMagnitude(valueText);
  const unitMagnitude = parseMagnitude(unitText);
  // A magnitude attached to the value has already described its scale and must
  // not be multiplied by a conflicting magnitude in the unit a second time.
  const magnitude = explicitMagnitude || unitMagnitude;
  const currencyCode = detectCurrency(valueText, unitText);
  const isPercentage = valueText.includes("%") || unitText.includes("%")
    || /\b(?:percent|percentage)\b/i.test(`${valueText} ${unitText}`);
  const valueUnit = semanticUnit(
    `${valueText.slice(0, numberMatch.index)} ${valueText.slice((numberMatch.index || 0) + numberMatch[0].length)}`,
  );
  const suppliedUnit = semanticUnit(unitText);
  const absoluteValue = numericValue * magnitudeFactor(magnitude);
  if (!Number.isFinite(absoluteValue)) {
    return {
      numericValue: null, absoluteValue: null, magnitude: null,
      currencyCode: null, unit: "", isCurrency: false,
      isPercentage: false, passthrough: "—",
    };
  }

  return {
    numericValue,
    absoluteValue,
    magnitude,
    currencyCode,
    unit: suppliedUnit || valueUnit,
    isCurrency: currencyCode !== null,
    isPercentage,
    passthrough: null,
  };
}

function formatNumber(value: number, maximumFractionDigits = 2): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits,
    minimumFractionDigits: 0,
  }).format(value);
}

function compactParts(value: number): { value: number; suffix: string } {
  const absolute = Math.abs(value);
  if (absolute >= 1e12) return { value: value / 1e12, suffix: "T" };
  if (absolute >= 1e9) return { value: value / 1e9, suffix: "B" };
  if (absolute >= 1e6) return { value: value / 1e6, suffix: "M" };
  if (absolute >= 1e3) return { value: value / 1e3, suffix: "K" };
  return { value, suffix: "" };
}

export function formatReportedMetricValue(
  value: ReportedMetricInput,
  unit: string | null | undefined = null,
): string {
  const parsed = parseReportedMetricValue(value, unit);
  if (parsed.passthrough !== null) return parsed.passthrough;
  if (parsed.absoluteValue === null) return "—";

  if (parsed.isPercentage) {
    return `${formatNumber(parsed.numericValue || 0)}%${parsed.unit ? ` ${parsed.unit}` : ""}`;
  }

  if (/^\s*#\s*[-+]?\d/.test(String(value)) && parsed.unit.toLowerCase() === "rank") {
    return `#${formatNumber(parsed.numericValue || 0)}`;
  }

  if (new RegExp(`${NUMBER_PATTERN.source}\\s*x\\b`, "i").test(String(value))) {
    const unitSuffix = parsed.unit.toLowerCase() === "multiple" ? "" : parsed.unit;
    return `${formatNumber(parsed.numericValue || 0)}x${unitSuffix ? ` ${unitSuffix}` : ""}`;
  }

  if (parsed.isCurrency) {
    const compact = compactParts(parsed.absoluteValue);
    const symbol = CURRENCY_SYMBOLS[parsed.currencyCode || ""] || parsed.currencyCode || "";
    const spacer = /[A-Za-z]$/.test(symbol) ? " " : "";
    return `${symbol}${spacer}${formatNumber(compact.value)}${compact.suffix}${parsed.unit ? ` ${parsed.unit}` : ""}`;
  }

  if (parsed.magnitude) {
    const compact = compactParts(parsed.absoluteValue);
    return `${formatNumber(compact.value)}${compact.suffix}${parsed.unit ? ` ${parsed.unit}` : ""}`;
  }

  return `${formatNumber(parsed.numericValue || 0)}${parsed.unit ? ` ${parsed.unit}` : ""}`;
}

/** Numeric base-unit representation used for charts and KPI comparisons. */
export function reportedMetricNumericValue(
  value: ReportedMetricInput,
  unit: string | null | undefined = null,
): number | null {
  return parseReportedMetricValue(value, unit).absoluteValue;
}

/** Finite displayed scalar without converting its reported magnitude to base units. */
export function reportedMetricScalarValue(
  value: ReportedMetricInput,
  unit: string | null | undefined = null,
): number | null {
  return parseReportedMetricValue(value, unit).numericValue;
}