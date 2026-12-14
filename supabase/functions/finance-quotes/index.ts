// Quotazioni della colonna finanza: chiama Apify al massimo una volta ogni 24h
// e serve a tutti la copia in cache. Il token Apify resta un secret (APIFY_TOKEN).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SYMBOLS = ["TVC:GOLD", "CRYPTO:DOGEUSD", "NASDAQ:AAPL", "FX:JPYCHF"];
const TTL_MS = 24 * 3600_000;
type Quote = { symbol: string; price: number; change: number };

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "public, max-age=900" } });

async function fetchFromApify(token: string): Promise<Quote[] | null> {
  const res = await fetch(
    `https://api.apify.com/v2/acts/mscraper~tradingview-stock-scraper/run-sync-get-dataset-items?token=${encodeURIComponent(token)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proxy: { useApifyProxy: true, apifyProxyCountry: "US" }, scrapeNewsHeadlines: false, symbols: SYMBOLS }),
    },
  );
  if (!res.ok) { console.error("apify", res.status); return null; }
  const raw = (await res.json()) as Record<string, unknown>[];
  const quotes = SYMBOLS.flatMap((symbol) => {
    const item = raw.find((r) => r.symbol === symbol || r.ticker === symbol);
    if (!item) return [];
    const price = Number(item.price ?? item.close ?? 0);
    const change = Number(item.change_percent ?? item.changePercent ?? item.change ?? 0);
    return Number.isFinite(price) && price > 0 ? [{ symbol, price, change: Number.isFinite(change) ? change : 0 }] : [];
  });
  return quotes.length ? quotes : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cached } = await db.from("finance_cache").select("data, fetched_at").eq("id", 1).maybeSingle();
  const fresh = cached && Date.now() - new Date(cached.fetched_at).getTime() < TTL_MS;
  if (fresh) return json({ quotes: cached.data, fetched_at: cached.fetched_at });

  const token = Deno.env.get("APIFY_TOKEN");
  const quotes = token ? await fetchFromApify(token).catch(() => null) : null;
  if (quotes) {
    const fetched_at = new Date().toISOString();
    await db.from("finance_cache").upsert({ id: 1, data: quotes, fetched_at });
    return json({ quotes, fetched_at });
  }
  // Apify non disponibile: meglio dati vecchi che niente (il client ha comunque un fallback).
  return json({ quotes: cached?.data ?? [], fetched_at: cached?.fetched_at ?? null });
});
