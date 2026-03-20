import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { setActiveCurrencyConfig } from "./utils";

interface CurrencyConfig {
  currency: string;
  locale: string;
  symbol: string;
}

export interface CurrencyContextValue extends CurrencyConfig {
  lt: (text: string) => string;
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

function getSymbol(code: string): string {
  return CURRENCY_SYMBOLS[code.toUpperCase()] || code;
}

function getInitialConfig(): CurrencyConfig {
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('activeCurrency') : null;
    if (stored) {
      const locale = localStorage.getItem('activeLocale') || 'en-US';
      return { currency: stored, locale, symbol: getSymbol(stored) };
    }
  } catch {}
  return { currency: "USD", locale: "en-US", symbol: "$" };
}

const CurrencyContext = createContext<CurrencyConfig>(getInitialConfig());

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<CurrencyConfig>(getInitialConfig);

  const { data: activeConfig } = useQuery({
    queryKey: ["/api/white-label/active"],
    queryFn: async () => {
      const res = await fetch("/api/white-label/active");
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: 30000,
  });

  useEffect(() => {
    if (!activeConfig) return;
    const currency = activeConfig.currency || config.currency;
    const locale = activeConfig.locale || config.locale;
    const newConfig: CurrencyConfig = {
      currency,
      locale,
      symbol: getSymbol(currency),
    };
    setConfig(newConfig);
    setActiveCurrencyConfig(currency, locale);
  }, [activeConfig?.currency, activeConfig?.locale]);

  return (
    <CurrencyContext.Provider value={config}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyContextValue {
  const config = useContext(CurrencyContext);
  const lt = useCallback((text: string) => text.replace(/€/g, config.symbol), [config.symbol]);
  return { ...config, lt };
}

export { getSymbol as getCurrencySymbol };
