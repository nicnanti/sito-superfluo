import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, euro, fmtDate } from "./admin-ui";

type Row = { email: string; nickname: string | null; cart: { title: string; size: string; quantity: number; updated_at: string; price_cents: number }[] };
type Sort = "recent" | "value" | "age";

const age = (iso: string) => {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600_000);
  if (h < 1) return "meno di un'ora";
  if (h < 24) return `${h} ${h === 1 ? "ora" : "ore"}`;
  const d = Math.floor(h / 24);
  return `${d} ${d === 1 ? "giorno" : "giorni"}`;
};

export default function AdminCarts() {
  const [rows, setRows] = useState<Row[]>([]);
  const [sort, setSort] = useState<Sort>("recent");
  useEffect(() => {
    supabase.rpc("admin_overview").then(({ data }) => setRows(((data as unknown as Row[]) ?? []).filter((r) => r.cart.length)));
  }, []);
  const last = (r: Row) => r.cart.reduce((m, c) => (c.updated_at > m ? c.updated_at : m), "");
  const value = (r: Row) => r.cart.reduce((s, c) => s + c.price_cents * c.quantity, 0);
  const sorted = [...rows].sort((a, b) =>
    sort === "value" ? value(b) - value(a) : sort === "age" ? last(a).localeCompare(last(b)) : last(b).localeCompare(last(a)));
  const total = rows.reduce((s, r) => s + value(r), 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <p className="text-sm text-foreground/60">utenti registrati con articoli nel carrello non ancora acquistati</p>
          <p className="text-sm">{rows.length} carrelli · valore totale {euro(total)}</p>
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="ordina carrelli" className="bg-background border border-foreground/20 px-3 py-2 text-sm">
          <option value="recent">più recenti</option>
          <option value="value">valore più alto</option>
          <option value="age">fermi da più tempo</option>
        </select>
      </div>
      {sorted.length === 0 && <Card className="p-6 text-sm text-foreground/50">nessun carrello fermo</Card>}
      {sorted.map((r) => (
        <Card key={r.email} className="p-4 text-sm">
          <div className="flex flex-wrap justify-between gap-2 mb-2">
            <span className="break-all">{r.email} <span className="text-foreground/50">· {r.nickname ?? ""}</span></span>
            <span className="text-xs text-foreground/50">fermo da {age(last(r))} · {fmtDate(last(r))}</span>
          </div>
          {r.cart.map((c, i) => <p key={i} className="text-xs">{c.title} ({c.size}) ×{c.quantity} · {euro(c.price_cents * c.quantity)}</p>)}
          <p className="text-sm mt-2">valore {euro(value(r))}</p>
        </Card>
      ))}
    </div>
  );
}
