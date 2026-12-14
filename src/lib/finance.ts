import { supabase } from "@/integrations/supabase/client";

export interface AssetConfig {
  symbol: string;
  displayName: string;
  icon: string;
}

export const ASSETS: AssetConfig[] = [
  { symbol: "TVC:GOLD", displayName: "GOLD", icon: "Au" },
  { symbol: "CRYPTO:DOGEUSD", displayName: "DOGE", icon: "Ð" },
  { symbol: "NASDAQ:AAPL", displayName: "APPLE", icon: "" },
  { symbol: "FX:JPYCHF", displayName: "JPY/CHF", icon: "¥/₣" },
];

export interface FinanceData {
  symbol: string;
  displayName: string;
  price: number;
  change: number;
}

const FALLBACK_DATA: FinanceData[] = [
  { symbol: "TVC:GOLD", displayName: "GOLD", price: 2341.50, change: 1.24 },
  { symbol: "CRYPTO:DOGEUSD", displayName: "DOGE", price: 0.1847, change: -2.31 },
  { symbol: "NASDAQ:AAPL", displayName: "APPLE", price: 178.52, change: 0.87 },
  { symbol: "FX:JPYCHF", displayName: "JPY/CHF", price: 0.00648, change: -0.45 },
];

const CACHE_KEY = "finance_cache";
const CACHE_TTL = 86400 * 1000; // 24h

function getCachedFinance(): FinanceData[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { data, ts } = JSON.parse(raw);
    if (Date.now() - ts > CACHE_TTL) return null;
    return data;
  } catch {
    return null;
  }
}

function setCachedFinance(data: FinanceData[]) {
  localStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() }));
}

export async function fetchFinanceData(): Promise<FinanceData[]> {
  // Le quotazioni arrivano dalla edge function finance-quotes (token Apify lato server, cache 24h condivisa).
  try {
    const { data, error } = await supabase.functions.invoke<{ quotes: { symbol: string; price: number; change: number }[] }>("finance-quotes", { method: "GET" });
    if (error || !data) return FALLBACK_DATA;
    return ASSETS.map((asset) => {
      const q = data.quotes.find((r) => r.symbol === asset.symbol);
      return q
        ? { symbol: asset.symbol, displayName: asset.displayName, price: q.price, change: q.change }
        : FALLBACK_DATA.find((f) => f.symbol === asset.symbol)!;
    });
  } catch (e) {
    console.error("Finance fetch error:", e);
    return FALLBACK_DATA;
  }
}

export function getFinanceSlotIndex(): number {
  const now = new Date();
  const minutesSinceMidnight = now.getHours() * 60 + now.getMinutes();
  return Math.floor(minutesSinceMidnight / 15) % ASSETS.length;
}

export function formatPrice(symbol: string, price: number): string {
  if (symbol === "FX:JPYCHF") return price.toFixed(5);
  if (symbol === "CRYPTO:DOGEUSD") return `$${price.toFixed(4)}`;
  return `$${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// TODO: implementare storico reale salvando i dati giornalieri
export function generateFakeHistory(price: number): { date: string; price: number }[] {
  const days = 7;
  const result: { date: string; price: number }[] = [];
  const now = new Date();
  for (let i = days; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const variation = (Math.random() - 0.45) * price * 0.02;
    const val = i === 0 ? price : price + variation * (i / days);
    result.push({ date: label, price: parseFloat(val.toFixed(4)) });
  }
  return result;
}

export { getCachedFinance, setCachedFinance };
