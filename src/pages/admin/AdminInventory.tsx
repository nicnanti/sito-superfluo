import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useShopSettings } from "@/hooks/useShopSettings";
import { stockLabel } from "@/lib/discount";
import { Card, fmtDate, inputCls } from "./admin-ui";

type VariantRow = { id: string; size: string; sku: string | null; stock: number; position: number; products: { id: string; title: string; status: string; position: number } | null };
type Movement = { id: string; variant_id: string | null; product_title: string | null; size: string | null; quantity_change: number; stock_after: number | null; reason: string; note: string | null; created_at: string; orders: { order_number: number } | null };
const REASON: Record<string, string> = { sale: "vendita", refund: "rimborso", manual: "modifica manuale" };

export default function AdminInventory() {
  const { low_stock_threshold: low } = useShopSettings();
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [orphans, setOrphans] = useState<{ path: string; size_bytes: number }[] | null>(null);
  const [cleaning, setCleaning] = useState(false);

  const load = useCallback(async () => {
    const [{ data: v }, { data: m }] = await Promise.all([
      supabase.from("product_variants").select("id, size, sku, stock, position, products(id, title, status, position)"),
      supabase.from("inventory_movements").select("id, variant_id, product_title, size, quantity_change, stock_after, reason, note, created_at, orders(order_number)")
        .order("created_at", { ascending: false }).limit(300),
    ]);
    setVariants(((v as unknown as VariantRow[]) ?? []).sort((a, b) => (a.products?.position ?? 0) - (b.products?.position ?? 0) || a.position - b.position));
    setMovements((m as unknown as Movement[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return variants.filter((v) => v.products && v.products.status !== "archived"
      && (!needle || v.products.title.toLowerCase().includes(needle) || (v.sku ?? "").toLowerCase().includes(needle))
      && (!onlyLow || v.stock <= low));
  }, [variants, q, onlyLow, low]);

  const saveStock = async (v: VariantRow) => {
    const raw = edits[v.id];
    if (raw === undefined) return;
    const n = parseInt(raw, 10);
    if (!Number.isInteger(n) || n < 0) { setError("lo stock deve essere un numero intero da 0 in su"); return; }
    if (n === v.stock) { setEdits(({ [v.id]: _, ...rest }) => rest); return; }
    setSaving(v.id); setError("");
    const { error } = await supabase.rpc("admin_set_stock", { p_variant_id: v.id, p_stock: n, p_note: "inventario" });
    setSaving(null);
    if (error) { setError(error.message); return; }
    setEdits(({ [v.id]: _, ...rest }) => rest);
    load();
  };

  const findOrphans = async () => {
    setError("");
    const { data, error } = await supabase.rpc("admin_orphan_image_paths");
    if (error) { setError(error.message); return; }
    setOrphans((data as { path: string; size_bytes: number }[]) ?? []);
  };
  const cleanOrphans = async () => {
    if (!orphans?.length) return;
    setCleaning(true);
    for (let i = 0; i < orphans.length; i += 100) {
      const { error } = await supabase.storage.from("product-images").remove(orphans.slice(i, i + 100).map((o) => o.path));
      if (error) { setError(error.message); break; }
    }
    setCleaning(false);
    findOrphans();
  };

  const history = historyFor ? movements.filter((m) => m.variant_id === historyFor) : movements;
  const historyLabel = historyFor ? variants.find((v) => v.id === historyFor) : null;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h2 className="text-xl text-foreground">inventario</h2>
        <div className="flex flex-wrap gap-2 items-center">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="cerca prodotto o sku" className={cn(inputCls, "flex-1 min-w-[180px]")} aria-label="cerca nell'inventario" />
          <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} />solo scorte basse (≤ {low})</label>
        </div>
        {error && <p className="text-sm text-accent">{error}</p>}
        <Card className="overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead className="text-xs text-foreground/50 text-left"><tr className="border-b border-foreground/10"><th className="p-3">prodotto</th><th className="p-3">taglia</th><th className="p-3">sku</th><th className="p-3 w-36">disponibili</th><th className="p-3" /></tr></thead>
            <tbody>
              {rows.map((v) => {
                const label = stockLabel(v.stock, low);
                const editing = edits[v.id] !== undefined;
                return (
                  <tr key={v.id} className="border-b border-foreground/5">
                    <td className="p-3">{v.products?.title}{v.products?.status === "draft" && <span className="text-xs text-foreground/40"> · bozza</span>}</td>
                    <td className="p-3">{v.size}</td>
                    <td className="p-3 text-foreground/60">{v.sku ?? "—"}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <input type="number" min={0} value={editing ? edits[v.id] : v.stock} aria-label={`stock ${v.products?.title} ${v.size}`}
                          onChange={(e) => setEdits((s) => ({ ...s, [v.id]: e.target.value }))}
                          onKeyDown={(e) => { if (e.key === "Enter") saveStock(v); if (e.key === "Escape") setEdits(({ [v.id]: _, ...rest }) => rest); }}
                          onBlur={() => saveStock(v)}
                          className={cn(inputCls, "w-20 py-1", editing ? "border-accent" : "")} />
                        {saving === v.id && <Loader2 size={14} className="animate-spin" />}
                        {label && <span className={`text-[11px] ${label === "sold out" ? "text-accent" : "text-amber-700"}`}>{label === "sold out" ? "esaurito" : "scorte basse"}</span>}
                      </div>
                    </td>
                    <td className="p-3 text-right"><button onClick={() => setHistoryFor(v.id)} className="text-xs text-foreground/50 hover:text-foreground">storico</button></td>
                  </tr>
                );
              })}
              {!rows.length && <tr><td colSpan={5} className="p-6 text-foreground/50">nessuna variante</td></tr>}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg">storico movimenti{historyLabel && ` · ${historyLabel.products?.title} ${historyLabel.size}`}</h3>
          {historyFor && <button onClick={() => setHistoryFor(null)} className="text-xs text-foreground/50">mostra tutti</button>}
        </div>
        <Card className="overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead className="text-xs text-foreground/50 text-left"><tr className="border-b border-foreground/10"><th className="p-3">quando</th><th className="p-3">prodotto</th><th className="p-3">motivo</th><th className="p-3 text-right">variazione</th><th className="p-3 text-right">dopo</th></tr></thead>
            <tbody>
              {history.map((m) => (
                <tr key={m.id} className="border-b border-foreground/5">
                  <td className="p-3 text-foreground/60 whitespace-nowrap">{fmtDate(m.created_at)}</td>
                  <td className="p-3">{m.product_title} {m.size}</td>
                  <td className="p-3">{REASON[m.reason] ?? m.reason}{m.orders && ` · ordine #${m.orders.order_number}`}{m.note && <span className="text-foreground/40"> · {m.note}</span>}</td>
                  <td className={`p-3 text-right tabular-nums ${m.quantity_change < 0 ? "text-accent" : ""}`}>{m.quantity_change > 0 ? "+" : ""}{m.quantity_change}</td>
                  <td className="p-3 text-right tabular-nums">{m.stock_after ?? "—"}</td>
                </tr>
              ))}
              {!history.length && <tr><td colSpan={5} className="p-6 text-foreground/50">nessun movimento</td></tr>}
            </tbody>
          </table>
        </Card>
      </div>

      <Card className="p-5 space-y-2">
        <h3 className="text-base">foto orfane</h3>
        <p className="text-xs text-foreground/50">file caricati ma non usati da nessun prodotto (più vecchi di un'ora), ad esempio foto caricate in un prodotto mai salvato.</p>
        <div className="flex flex-wrap gap-2 items-center">
          <button onClick={findOrphans} className="text-sm border border-foreground/30 px-3 py-1.5 hover:border-foreground">cerca foto orfane</button>
          {orphans && (orphans.length ? (
            <button onClick={cleanOrphans} disabled={cleaning} className="text-sm border border-accent text-accent px-3 py-1.5 disabled:opacity-50 flex items-center gap-2">
              {cleaning && <Loader2 size={14} className="animate-spin" />}elimina {orphans.length} file ({(orphans.reduce((s, o) => s + o.size_bytes, 0) / 1024 / 1024).toFixed(1)}MB)
            </button>
          ) : <span className="text-sm text-foreground/60">nessuna foto orfana</span>)}
        </div>
      </Card>
    </div>
  );
}
