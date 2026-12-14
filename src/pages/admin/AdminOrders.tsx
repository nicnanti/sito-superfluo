import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { Card, euro, fmtDate, inputCls } from "./admin-ui";

type Order = {
  id: string; order_number: number; created_at: string; paid_at: string | null; email: string;
  first_name: string; last_name: string; phone: string | null;
  address_line: string; city: string; postal_code: string; province: string | null; country: string; notes: string | null;
  subtotal_cents: number; discount_cents: number; shipping_cents: number; total_cents: number;
  amount_paid_cents: number | null; refunded_cents: number; restocked_at: string | null;
  status: string; livemode: boolean | null; attention_reason: string | null;
  fulfillment_status: string; shipped_at: string | null; carrier: string | null; tracking_number: string | null; admin_note: string | null;
  stripe_payment_intent: string | null;
  order_items: { title: string; size: string; quantity: number; unit_cents: number }[];
};

const STATUS: Record<string, string> = {
  paid: "pagato", needs_attention: "pagato · da controllare", pending: "in attesa di pagamento", failed: "non riuscito",
  expired: "scaduto", canceled: "annullato", refunded: "rimborsato", partially_refunded: "rimborsato in parte",
};
const PAID = ["paid", "needs_attention", "partially_refunded", "refunded"];
const FILTERS = {
  tutti: () => true,
  "da spedire": (o: Order) => ["paid", "needs_attention", "partially_refunded"].includes(o.status) && o.fulfillment_status === "unfulfilled",
  spediti: (o: Order) => o.fulfillment_status === "shipped",
  pagati: (o: Order) => PAID.includes(o.status),
  "in attesa": (o: Order) => o.status === "pending",
  "scaduti / falliti": (o: Order) => ["expired", "canceled", "failed"].includes(o.status),
  rimborsati: (o: Order) => o.status === "refunded" || o.status === "partially_refunded",
} satisfies Record<string, (o: Order) => boolean>;
type Filter = keyof typeof FILTERS;
const CARRIERS = ["poste italiane", "brt", "gls", "sda", "dhl", "ups", "inpost"];

export const fullAddress = (o: Order) =>
  `${o.first_name} ${o.last_name}\n${o.address_line}\n${o.postal_code} ${o.city}${o.province ? ` (${o.province})` : ""}\n${o.country}${o.phone ? `\ntel. ${o.phone}` : ""}`;

export default function AdminOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<Filter>("da spedire");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("orders").select("*, order_items(title, size, quantity, unit_cents)").order("created_at", { ascending: false }).limit(1000);
    setOrders((data as unknown as Order[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/^#/, "");
    return orders.filter(FILTERS[filter]).filter((o) => !needle
      || String(o.order_number).includes(needle)
      || `${o.first_name} ${o.last_name}`.toLowerCase().includes(needle)
      || o.email.toLowerCase().includes(needle));
  }, [orders, filter, q]);

  const counts = useMemo(() => Object.fromEntries((Object.keys(FILTERS) as Filter[]).map((f) => [f, orders.filter(FILTERS[f]).length])), [orders]);

  const exportCsv = () => {
    const head = ["numero", "data", "pagato il", "stato", "spedizione", "corriere", "tracking", "email", "nome", "cognome", "telefono", "indirizzo", "cap", "città", "provincia", "paese", "articoli", "subtotale", "sconto", "spedizione €", "totale", "incassato", "rimborsato", "note", "test"];
    const money = (c: number | null) => ((c ?? 0) / 100).toFixed(2).replace(".", ",");
    const rows = list.map((o) => [
      o.order_number, o.created_at, o.paid_at ?? "", STATUS[o.status] ?? o.status, o.fulfillment_status === "shipped" ? "spedito" : "da spedire",
      o.carrier ?? "", o.tracking_number ?? "", o.email, o.first_name, o.last_name, o.phone ?? "", o.address_line, o.postal_code, o.city, o.province ?? "", o.country,
      o.order_items.map((i) => `${i.title} (${i.size}) x${i.quantity}`).join("; "),
      money(o.subtotal_cents), money(o.discount_cents), money(o.shipping_cents), money(o.total_cents), money(o.amount_paid_cents), money(o.refunded_cents),
      o.notes ?? "", o.livemode === false ? "sì" : "",
    ]);
    // ; come separatore e BOM: Excel in italiano lo apre correttamente
    const csv = "﻿" + [head, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `ordini-superfluo-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h2 className="text-xl">ordini</h2>
        <button onClick={exportCsv} className="border border-foreground/30 px-3 py-1.5 text-sm hover:border-foreground">esporta csv ({list.length})</button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={cn("whitespace-nowrap text-sm px-3 py-1.5 border", filter === f ? "bg-foreground text-background border-foreground" : "border-foreground/20 hover:border-foreground")}>
            {f} <span className="opacity-60">{counts[f]}</span>
          </button>
        ))}
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="cerca per numero, nome o email" aria-label="cerca ordini" className={inputCls} />

      {list.length === 0 && <Card className="p-6 text-sm text-foreground/50">nessun ordine</Card>}
      <div className="space-y-2">
        {list.map((o) => <OrderCard key={o.id} o={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} reload={load} />)}
      </div>
    </div>
  );
}

function OrderCard({ o, open, onToggle, reload }: { o: Order; open: boolean; onToggle: () => void; reload: () => void }) {
  const paid = PAID.includes(o.status);
  const shipped = o.fulfillment_status === "shipped";
  const items = o.order_items.reduce((s, i) => s + i.quantity, 0);
  return (
    <Card className="text-sm" >
      <button onClick={onToggle} className="w-full text-left p-4 flex flex-wrap items-center gap-x-4 gap-y-1" aria-expanded={open} data-testid="order-row">
        <span className="font-medium">#{o.order_number}</span>
        <span className="text-foreground/60">{o.first_name} {o.last_name}</span>
        <span className="text-foreground/40 text-xs">{fmtDate(o.created_at)}</span>
        {o.livemode === false && <span className="text-[10px] uppercase tracking-wider text-foreground/40 border border-foreground/20 px-1">test</span>}
        <span className="ml-auto flex items-center gap-3">
          <span className={cn("text-xs", o.status === "needs_attention" ? "text-accent" : paid ? "text-foreground" : "text-foreground/50")}>{STATUS[o.status] ?? o.status}</span>
          {paid && (o.status !== "refunded" || shipped) && <span className={cn("text-xs px-2 py-0.5", shipped ? "bg-foreground/10" : "bg-accent/15 text-accent")}>{shipped ? "spedito" : "da spedire"}</span>}
          <span className="tabular-nums">{euro(o.total_cents)}</span>
          <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
        </span>
        <span className="w-full text-xs text-foreground/50">{items} {items === 1 ? "articolo" : "articoli"} · {o.email}</span>
      </button>
      {open && <OrderDetail o={o} reload={reload} />}
    </Card>
  );
}

function OrderDetail({ o, reload }: { o: Order; reload: () => void }) {
  const [copied, setCopied] = useState(false);
  const [carrier, setCarrier] = useState(o.carrier ?? "");
  const [tracking, setTracking] = useState(o.tracking_number ?? "");
  const [note, setNote] = useState(o.admin_note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refundOpen, setRefundOpen] = useState(false);
  const paid = PAID.includes(o.status);
  const shipped = o.fulfillment_status === "shipped";
  const refundable = ["paid", "needs_attention", "partially_refunded"].includes(o.status) && !!o.stripe_payment_intent;

  const copy = async () => {
    await navigator.clipboard.writeText(fullAddress(o));
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };
  const setFulfillment = async (ship: boolean) => {
    setBusy(true); setError("");
    const { error } = await supabase.rpc("admin_set_fulfillment", { p_order_id: o.id, p_shipped: ship, p_carrier: carrier, p_tracking: tracking });
    setBusy(false);
    if (error) setError(error.message); else reload();
  };
  const saveNote = async () => {
    if (note === (o.admin_note ?? "")) return;
    const { error } = await supabase.from("orders").update({ admin_note: note || null }).eq("id", o.id);
    if (error) setError(error.message); else reload();
  };

  return (
    <div className="border-t border-foreground/10 p-4 grid md:grid-cols-2 gap-6">
      <div className="space-y-4">
        <div>
          <p className="text-xs text-foreground/50 mb-1">articoli</p>
          {o.order_items.map((i, k) => (
            <p key={k} className="flex justify-between gap-3"><span>{i.title} · {i.size} × {i.quantity}</span><span className="tabular-nums">{euro(i.unit_cents * i.quantity)}</span></p>
          ))}
          <div className="border-t border-foreground/10 mt-2 pt-2 text-xs space-y-0.5">
            {o.discount_cents > 0 && <p className="flex justify-between text-accent"><span>sconto camicazze</span><span>−{euro(o.discount_cents)}</span></p>}
            <p className="flex justify-between"><span>spedizione</span><span>{o.shipping_cents ? euro(o.shipping_cents) : "gratis"}</span></p>
            <p className="flex justify-between text-sm"><span>totale</span><span>{euro(o.total_cents)}</span></p>
            {o.amount_paid_cents !== null && <p className="flex justify-between text-foreground/60"><span>incassato su stripe</span><span>{euro(o.amount_paid_cents)}</span></p>}
            {o.refunded_cents > 0 && <p className="flex justify-between text-foreground/60"><span>rimborsato</span><span>−{euro(o.refunded_cents)}</span></p>}
          </div>
        </div>
        {o.attention_reason && <p className="text-xs text-accent">⚠ {o.attention_reason}</p>}
        {o.notes && <div><p className="text-xs text-foreground/50 mb-1">note del cliente</p><p className="whitespace-pre-line">{o.notes}</p></div>}
        <label className="block">
          <span className="text-xs text-foreground/50">nota interna</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={saveNote} rows={2} maxLength={1000} className={inputCls} placeholder="visibile solo in admin" />
        </label>
        <p className="text-xs text-foreground/40">pagato {fmtDate(o.paid_at)}{o.stripe_payment_intent && ` · ${o.stripe_payment_intent}`}</p>
      </div>

      <div className="space-y-4">
        <div>
          <div className="flex justify-between items-center mb-1">
            <p className="text-xs text-foreground/50">spedire a</p>
            <button onClick={copy} className="text-xs flex items-center gap-1 text-foreground/60 hover:text-foreground">{copied ? <Check size={12} /> : <Copy size={12} />}{copied ? "copiato" : "copia indirizzo"}</button>
          </div>
          <p className="whitespace-pre-line">{fullAddress(o)}</p>
          <p className="text-foreground/60 break-all">{o.email}</p>
        </div>

        {paid && o.status !== "refunded" && (
          <div className="space-y-2">
            <p className="text-xs text-foreground/50">spedizione {shipped && `· spedito ${fmtDate(o.shipped_at)}`}</p>
            <div className="grid grid-cols-2 gap-2">
              <input list="carriers" value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="corriere" aria-label="corriere" className={inputCls} />
              <input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="numero di tracking" aria-label="tracking" className={inputCls} />
              <datalist id="carriers">{CARRIERS.map((c) => <option key={c} value={c} />)}</datalist>
            </div>
            <div className="flex flex-wrap gap-2">
              {!shipped
                ? <button disabled={busy} onClick={() => setFulfillment(true)} className="bg-foreground text-background px-4 py-2 text-sm disabled:opacity-50 flex items-center gap-2">{busy && <Loader2 size={14} className="animate-spin" />}segna come spedito</button>
                : <>
                    <button disabled={busy} onClick={() => setFulfillment(true)} className="border border-foreground/30 px-3 py-2 text-sm">aggiorna tracking</button>
                    <button disabled={busy} onClick={() => setFulfillment(false)} className="text-sm text-foreground/50 px-2">rimetti da spedire</button>
                  </>}
            </div>
          </div>
        )}

        {refundable && (
          refundOpen
            ? <RefundForm o={o} onDone={() => { setRefundOpen(false); reload(); }} onCancel={() => setRefundOpen(false)} />
            : <button onClick={() => setRefundOpen(true)} className="text-sm border border-foreground/20 px-3 py-2 hover:border-accent hover:text-accent">rimborsa</button>
        )}
        {error && <p className="text-xs text-accent">{error}</p>}
      </div>
    </div>
  );
}

function RefundForm({ o, onDone, onCancel }: { o: Order; onDone: () => void; onCancel: () => void }) {
  const remaining = (o.amount_paid_cents ?? o.total_cents) - o.refunded_cents;
  const [full, setFull] = useState(true);
  const [amount, setAmount] = useState((remaining / 100).toFixed(2).replace(".", ","));
  const [restock, setRestock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const cents = full ? remaining : Math.round(parseFloat(amount.replace(",", ".")) * 100);
    if (!Number.isFinite(cents) || cents <= 0 || cents > remaining) { setError(`importo tra 0,01 e ${euro(remaining)}`); return; }
    if (!confirm(`rimborsare ${euro(cents)} a ${o.email}? l'operazione su stripe non si annulla.`)) return;
    setBusy(true); setError("");
    const { data, error } = await supabase.functions.invoke("admin-refund", { body: { orderId: o.id, amountCents: cents, restock: restock && !o.restocked_at } });
    setBusy(false);
    if (error || !data?.ok) {
      let msg = "rimborso non riuscito";
      try { const b = await (error as { context?: Response } | null)?.context?.json(); if (b?.error) msg = b.error; } catch { /* */ }
      setError(msg); return;
    }
    onDone();
  };

  return (
    <div className="border border-foreground/15 p-3 space-y-2">
      <p className="text-xs text-foreground/50">rimborso · residuo {euro(remaining)}</p>
      <label className="flex items-center gap-2"><input type="radio" checked={full} onChange={() => setFull(true)} />tutto ({euro(remaining)})</label>
      <label className="flex items-center gap-2"><input type="radio" checked={!full} onChange={() => setFull(false)} />parziale
        <input disabled={full} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="importo rimborso" className={cn(inputCls, "w-28 py-1")} />€
      </label>
      <label className={cn("flex items-center gap-2", o.restocked_at && "opacity-40")}>
        <input type="checkbox" checked={restock && !o.restocked_at} disabled={!!o.restocked_at} onChange={(e) => setRestock(e.target.checked)} />
        rimetti in magazzino tutti gli articoli{o.restocked_at && " (già fatto)"}
      </label>
      {error && <p className="text-xs text-accent">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy} onClick={submit} className="bg-accent text-background px-4 py-2 text-sm disabled:opacity-50 flex items-center gap-2">{busy && <Loader2 size={14} className="animate-spin" />}conferma rimborso</button>
        <button onClick={onCancel} className="text-sm text-foreground/50 px-2">annulla</button>
      </div>
    </div>
  );
}
