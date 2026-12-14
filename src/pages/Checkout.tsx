import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { Loader2 } from "lucide-react";
import TopBar from "@/components/TopBar";
import { TestModeBanner } from "@/components/TestModeBanner";
import { useAuth } from "@/context/AuthContext";
import { useCartStore } from "@/stores/cartStore";
import { useDiscount } from "@/hooks/useDiscount";
import { orderTotals } from "@/lib/discount";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { useShopSettings } from "@/hooks/useShopSettings";
import { supabase } from "@/integrations/supabase/client";

type Form = { first_name: string; last_name: string; phone: string; address_line: string; city: string; postal_code: string; province: string; country: string; notes: string };
const euro = (c: number) => `€ ${(c / 100).toFixed(2).replace(".", ",")}`;
const inputCls = "w-full bg-transparent border border-foreground/30 px-3 py-2 text-sm text-foreground outline-none focus:border-accent";

export default function Checkout() {
  const { user, loading } = useAuth();
  const items = useCartStore((s) => s.items);
  const isSyncing = useCartStore((s) => s.isSyncing);
  const { activePercent } = useDiscount();
  const settings = useShopSettings();
  const [form, setForm] = useState<Form>({ first_name: "", last_name: "", phone: "", address_line: "", city: "", postal_code: "", province: "", country: "IT", notes: "" });
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("first_name,last_name,phone,address_line,city,postal_code,province,country").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => {
        if (data) setForm((f) => ({ ...f, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v)) }));
      });
  }, [user]);

  const totals = useMemo(() => orderTotals(items.map((i) => ({ unitCents: Math.round(parseFloat(i.price.amount) * 100), quantity: i.quantity })), activePercent, settings), [items, activePercent, settings]);

  if (loading) return <div className="min-h-screen bg-background" />;
  if (!user) return <Navigate to="/login?next=/checkout" replace />;

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      if (!isStripeConfigured) throw new Error("pagamenti non ancora attivi");
      const { data, error } = await supabase.functions.invoke<{ clientSecret: string }>("create-checkout", { body: form });
      if (error || !data?.clientSecret) {
        let msg = "non è stato possibile avviare il pagamento";
        try {
          const ctx = (error as { context?: Response } | null)?.context;
          const b = ctx ? await ctx.json() : null;
          if (typeof b?.error === "string") msg = b.error;
        } catch { /* risposta non json */ }
        throw new Error(msg);
      }
      setClientSecret(data.clientSecret);
    } catch (err) {
      setError(err instanceof Error ? err.message : "errore");
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-background">
      <TestModeBanner />
      <TopBar />
      <div className="max-w-5xl mx-auto px-6 pt-24 pb-16 grid md:grid-cols-[1fr_320px] gap-10">
        <div>
          <h1 className="text-2xl text-foreground tracking-tight mb-8">checkout</h1>
          {clientSecret ? (
            <div id="checkout">
              <EmbeddedCheckoutProvider stripe={getStripe()} options={{ clientSecret }}>
                <EmbeddedCheckout />
              </EmbeddedCheckoutProvider>
            </div>
          ) : items.length === 0 && !isSyncing ? (
            <p className="text-sm text-foreground/60">il carrello è vuoto. <Link to="/shop" className="text-accent hover:underline">vai allo shop</Link></p>
          ) : (
            <form onSubmit={submit} className="grid grid-cols-2 gap-4">
              <p className="col-span-2 text-[10px] tracking-widest uppercase text-foreground/50">dati di spedizione · {user.email}</p>
              {totals.shipping > 0 && settings.free_shipping_threshold_cents !== null && (
                <p className="col-span-2 text-xs text-foreground/50">spedizione gratis sopra {euro(settings.free_shipping_threshold_cents)}</p>
              )}
              <Field label="nome"><input required maxLength={80} value={form.first_name} onChange={set("first_name")} className={inputCls} /></Field>
              <Field label="cognome"><input required maxLength={80} value={form.last_name} onChange={set("last_name")} className={inputCls} /></Field>
              <Field label="indirizzo" wide><input required maxLength={200} value={form.address_line} onChange={set("address_line")} className={inputCls} placeholder="via e numero civico" /></Field>
              <Field label="città"><input required maxLength={80} value={form.city} onChange={set("city")} className={inputCls} /></Field>
              <Field label="cap"><input required maxLength={12} value={form.postal_code} onChange={set("postal_code")} className={inputCls} /></Field>
              <Field label="provincia"><input maxLength={40} value={form.province} onChange={set("province")} className={inputCls} /></Field>
              <Field label="paese"><input required maxLength={2} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase() })} className={inputCls} /></Field>
              <Field label="telefono" wide><input type="tel" maxLength={40} value={form.phone} onChange={set("phone")} className={inputCls} /></Field>
              <Field label="note per la consegna" wide><textarea maxLength={500} value={form.notes} onChange={set("notes")} className={inputCls} rows={2} /></Field>
              {error && <p className="col-span-2 text-xs text-accent">{error}</p>}
              <button type="submit" disabled={busy || isSyncing} className="col-span-2 py-3 text-sm tracking-wider uppercase bg-foreground text-background hover:bg-foreground/90 disabled:opacity-50 flex items-center justify-center gap-2">
                {busy && <Loader2 size={14} className="animate-spin" />} procedi al pagamento
              </button>
            </form>
          )}
        </div>
        <aside className="border border-foreground/10 p-5 h-fit text-sm">
          <p className="text-[10px] tracking-widest uppercase text-foreground/50 mb-4">riepilogo</p>
          <ul className="space-y-3 mb-4">
            {items.map((i) => (
              <li key={i.variantId} className="flex justify-between gap-3">
                <span>{i.product.title} <span className="text-foreground/50">· {i.variantTitle} × {i.quantity}</span></span>
                <span>{euro(Math.round(parseFloat(i.price.amount) * 100) * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-foreground/10 pt-3 space-y-1">
            <div className="flex justify-between"><span>subtotale</span><span>{euro(totals.subtotal)}</span></div>
            {activePercent > 0 && <div className="flex justify-between text-accent"><span>sconto camicazze -{activePercent}%</span><span>− {euro(totals.discount)}</span></div>}
            <div className="flex justify-between"><span>spedizione</span><span>{totals.shipping === 0 ? "gratis" : euro(totals.shipping)}</span></div>
            <div className="flex justify-between pt-2 uppercase"><span>totale</span><span>{euro(totals.total)}</span></div>
          </div>
        </aside>
      </div>
    </div>
  );
}

const Field = ({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) => (
  <label className={wide ? "col-span-2" : "col-span-2 sm:col-span-1"}>
    <span className="block text-[10px] tracking-widest uppercase text-foreground/50 mb-1">{label}</span>
    {children}
  </label>
);
