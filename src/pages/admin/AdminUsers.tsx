import { Fragment, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, euro, fmtDate } from "./admin-ui";

type Row = {
  user_id: string; email: string; signup_at: string; last_sign_in_at: string | null; nickname: string | null;
  first_name: string | null; last_name: string | null; phone: string | null; city: string | null; address_line: string | null; postal_code: string | null;
  best_score: number | null; votes_count: number; login_count: number; visit_count: number;
  last_visit_at: string | null; discount_won_at: string | null; discount_used_at: string | null;
  cart: { title: string; size: string; quantity: number; updated_at: string; price_cents: number }[]; orders_count: number;
  total_spent_cents: number; last_order_at: string | null;
};
type Visit = { path: string; created_at: string };
type Login = { created_at: string };

export default function AdminUsers() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ visits: Visit[]; logins: Login[] } | null>(null);
  const [anon, setAnon] = useState<{ visitors: number; views: number }>({ visitors: 0, views: 0 });

  useEffect(() => {
    supabase.rpc("admin_overview").then(({ data, error }) => {
      if (error) setError(error.message); else setRows((data as unknown as Row[]) ?? []);
    });
    const since = new Date(Date.now() - 30 * 86400_000).toISOString();
    supabase.from("site_visits").select("visitor_id").gte("created_at", since).limit(10000).then(({ data }) => {
      setAnon({ views: data?.length ?? 0, visitors: new Set((data ?? []).map((d) => d.visitor_id)).size });
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    setDetail(null);
    Promise.all([
      supabase.from("site_visits").select("path, created_at").eq("user_id", open).order("created_at", { ascending: false }).limit(50),
      supabase.from("login_events").select("created_at").eq("user_id", open).order("created_at", { ascending: false }).limit(20),
    ]).then(([v, l]) => setDetail({ visits: (v.data as Visit[]) ?? [], logins: (l.data as Login[]) ?? [] }));
  }, [open]);

  const filtered = useMemo(() => rows.filter((r) => `${r.email} ${r.nickname} ${r.first_name} ${r.last_name}`.toLowerCase().includes(q.toLowerCase())), [rows, q]);

  const exportCsv = () => {
    const cols = ["email", "nickname", "first_name", "last_name", "phone", "city", "signup_at", "last_sign_in_at", "last_visit_at", "visit_count", "login_count", "best_score", "votes_count", "orders_count", "total_spent_cents", "last_order_at", "discount_won_at", "discount_used_at"] as const;
    const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(","))].join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "utenti-superfluo.csv"; a.click();
  };

  if (error) return <p className="text-sm text-accent">{error}</p>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="registrati" value={rows.length} />
        <Stat label="visitatori (30 gg)" value={anon.visitors} />
        <Stat label="pagine viste (30 gg)" value={anon.views} />
        <Stat label="clienti che hanno comprato" value={rows.filter((r) => r.orders_count > 0).length} />
      </div>
      <div className="flex gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="cerca per email o nome" className="flex-1 bg-background border border-foreground/20 px-3 py-2 text-sm outline-none focus:border-accent" />
        <button onClick={exportCsv} className="border border-foreground/30 px-4 text-sm hover:border-foreground">esporta csv</button>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs text-foreground/50 text-left">
            <tr className="border-b border-foreground/10">
              <th className="p-3">utente</th><th className="p-3">iscritto</th><th className="p-3">ultimo accesso</th><th className="p-3">ultima visita</th><th className="p-3">carrello</th><th className="p-3">sconto</th><th className="p-3">ordini</th><th className="p-3 text-right">speso</th><th className="p-3">ultimo ordine</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <Fragment key={r.user_id}>
                <tr onClick={() => setOpen(open === r.user_id ? null : r.user_id)} className="border-b border-foreground/5 hover:bg-muted/50 cursor-pointer">
                  <td className="p-3"><div>{r.email}</div><div className="text-xs text-foreground/50">{r.nickname ?? "—"}</div></td>
                  <td className="p-3 whitespace-nowrap">{fmtDate(r.signup_at)}</td>
                  <td className="p-3 whitespace-nowrap">{fmtDate(r.last_sign_in_at)}</td>
                  <td className="p-3 whitespace-nowrap">{fmtDate(r.last_visit_at)}</td>
                  <td className="p-3">{r.cart.length ? `${r.cart.reduce((s, c) => s + c.quantity, 0)} pz` : "—"}</td>
                  <td className="p-3">{r.discount_won_at ? (r.discount_used_at ? "usato" : <span className="text-accent">da usare</span>) : "—"}</td>
                  <td className="p-3">{r.orders_count}</td>
                  <td className="p-3 text-right whitespace-nowrap">{euro(r.total_spent_cents)}</td>
                  <td className="p-3 whitespace-nowrap">{fmtDate(r.last_order_at)}</td>
                </tr>
                {open === r.user_id && (
                  <tr className="bg-muted/30"><td colSpan={9} className="p-4">
                    <div className="grid md:grid-cols-3 gap-6 text-xs">
                      <div className="space-y-1">
                        <p className="text-foreground/50 uppercase tracking-wider mb-2">dati</p>
                        <p>nome: {[r.first_name, r.last_name].filter(Boolean).join(" ") || "—"}</p>
                        <p>telefono: {r.phone ?? "—"}</p>
                        <p>indirizzo: {[r.address_line, r.postal_code, r.city].filter(Boolean).join(", ") || "—"}</p>
                        <p>record dino: {r.best_score ?? "—"} · idee votate: {r.votes_count}</p>
                        <p>accessi: {r.login_count} · pagine viste: {r.visit_count}</p>
                        <p>sconto vinto: {fmtDate(r.discount_won_at)} · usato: {fmtDate(r.discount_used_at)}</p>
                      </div>
                      <div>
                        <p className="text-foreground/50 uppercase tracking-wider mb-2">carrello</p>
                        {r.cart.length ? r.cart.map((c, i) => <p key={i}>{c.title} ({c.size}) ×{c.quantity} · {euro(c.price_cents * c.quantity)} · {fmtDate(c.updated_at)}</p>) : <p>vuoto</p>}
                        <p className="text-foreground/50 uppercase tracking-wider mt-4 mb-2">accessi</p>
                        {detail?.logins.length ? detail.logins.map((l, i) => <p key={i}>{fmtDate(l.created_at)}</p>) : <p>{detail ? "nessuno registrato" : "…"}</p>}
                      </div>
                      <div>
                        <p className="text-foreground/50 uppercase tracking-wider mb-2">ultime pagine visitate</p>
                        <div className="max-h-48 overflow-y-auto">
                          {detail?.visits.length ? detail.visits.map((v, i) => <p key={i}>{fmtDate(v.created_at)} · {v.path}</p>) : <p>{detail ? "nessuna" : "…"}</p>}
                        </div>
                      </div>
                    </div>
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: number }) => (
  <Card className="p-4"><p className="text-xs text-foreground/50">{label}</p><p className="text-2xl text-foreground">{value}</p></Card>
);
