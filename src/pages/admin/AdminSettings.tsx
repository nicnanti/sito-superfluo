import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { fetchShopSettings, SHOP_SETTINGS_KEY } from "@/hooks/useShopSettings";
import { Card, Label, inputCls } from "./admin-ui";
import { centsToInput, toCents } from "./products/product-form";

type Form = { shipping: string; freeFrom: string; freeEnabled: boolean; low: string; percent: string };

export default function AdminSettings() {
  const qc = useQueryClient();
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetchShopSettings().then((s) => setForm({
      shipping: centsToInput(s.shipping_flat_cents),
      freeFrom: centsToInput(s.free_shipping_threshold_cents ?? 10000),
      freeEnabled: s.free_shipping_threshold_cents !== null,
      low: String(s.low_stock_threshold),
      percent: String(s.camicazze_discount_percent),
    }));
  }, []);

  if (!form) return <p className="text-sm text-foreground/50">caricamento…</p>;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(""); setError("");
    const shipping = toCents(form.shipping);
    const freeFrom = form.freeEnabled ? toCents(form.freeFrom) : null;
    const low = parseInt(form.low, 10);
    const percent = parseInt(form.percent, 10);
    if (shipping === null) return setError("spedizione: inserisci un importo, es. 5,00 (0 = sempre gratis)");
    if (form.freeEnabled && freeFrom === null) return setError("soglia spedizione gratuita non valida");
    if (!Number.isInteger(low) || low < 0) return setError("soglia ultimi pezzi: un numero da 0 in su");
    if (!Number.isInteger(percent) || percent < 0 || percent > 90) return setError("sconto camicazze: un numero da 0 a 90");
    setSaving(true);
    const { error } = await supabase.from("settings").update({
      shipping_flat_cents: shipping, free_shipping_threshold_cents: freeFrom, low_stock_threshold: low, camicazze_discount_percent: percent,
    }).eq("id", 1);
    setSaving(false);
    if (error) return setError(error.message);
    qc.invalidateQueries({ queryKey: SHOP_SETTINGS_KEY });
    setMessage("impostazioni salvate");
  };

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  return (
    <form onSubmit={save} className="space-y-4 max-w-xl">
      <h2 className="text-xl">impostazioni</h2>
      <Card className="p-5 space-y-4">
        <h3 className="text-sm">spedizione</h3>
        <label className="block"><Label>tariffa fissa (€)</Label>
          <input inputMode="decimal" value={form.shipping} onChange={set("shipping")} className={inputCls} aria-label="tariffa di spedizione" />
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.freeEnabled} onChange={set("freeEnabled")} />spedizione gratuita sopra una soglia</label>
        <label className={cn("block", !form.freeEnabled && "opacity-40")}><Label>gratis da (€, sul totale già scontato)</Label>
          <input inputMode="decimal" disabled={!form.freeEnabled} value={form.freeFrom} onChange={set("freeFrom")} className={inputCls} aria-label="soglia spedizione gratuita" />
        </label>
      </Card>
      <Card className="p-5 space-y-4">
        <h3 className="text-sm">magazzino</h3>
        <label className="block"><Label>"ultimi pezzi" quando restano al massimo</Label>
          <input type="number" min={0} value={form.low} onChange={set("low")} className={cn(inputCls, "w-28")} aria-label="soglia ultimi pezzi" />
        </label>
      </Card>
      <Card className="p-5 space-y-4">
        <h3 className="text-sm">sconto camicazze</h3>
        <label className="block"><Label>percentuale (vale per gli sconti vinti da ora in poi)</Label>
          <input type="number" min={0} max={90} value={form.percent} onChange={set("percent")} className={cn(inputCls, "w-28")} aria-label="percentuale sconto camicazze" />
        </label>
      </Card>
      {error && <p className="text-sm text-accent">{error}</p>}
      {message && <p className="text-sm text-foreground/60">{message}</p>}
      <button disabled={saving} className="bg-foreground text-background px-5 py-2 text-sm disabled:opacity-50 flex items-center gap-2">{saving && <Loader2 size={14} className="animate-spin" />}salva impostazioni</button>
    </form>
  );
}
