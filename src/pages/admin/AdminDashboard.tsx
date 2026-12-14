import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Card, euro } from "./admin-ui";

type Day = { day: string; revenue_cents: number; orders: number; visits: number; visitors: number };
type Dashboard = {
  sales_today: number; sales_7: number; sales_30: number;
  orders_today: number; orders_7: number; orders_30: number; aov_30: number;
  to_ship: number; needs_attention: number; abandoned_carts: number; abandoned_value: number;
  visits_today: number; visits_7: number; visits_30: number; visitors_30: number;
  top_products: { title: string; quantity: number; revenue_cents: number }[];
  series: Day[];
};

const ACCENT = "hsl(var(--accent))";
const MUTED = "hsl(var(--foreground) / 0.35)";
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "short" });

export default function AdminDashboard({ goTo }: { goTo: (tab: "ordini" | "carrelli") => void }) {
  const [d, setD] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    supabase.rpc("admin_dashboard").then(({ data, error }) => {
      if (error) setError(error.message); else setD(data as unknown as Dashboard);
    });
  }, []);

  if (error) return <p className="text-sm text-accent">{error}</p>;
  if (!d) return <p className="text-sm text-foreground/50">caricamento…</p>;

  return (
    <div className="space-y-4">
      {(d.to_ship > 0 || d.needs_attention > 0) && (
        <Card className="p-4 flex flex-wrap items-center gap-3 text-sm">
          {d.to_ship > 0 && <span><strong>{d.to_ship}</strong> {d.to_ship === 1 ? "ordine da spedire" : "ordini da spedire"}</span>}
          {d.needs_attention > 0 && <span className="text-accent">⚠ {d.needs_attention} da controllare (stock insufficiente)</span>}
          <button onClick={() => goTo("ordini")} className="ml-auto border border-foreground/30 px-3 py-1 hover:border-foreground">vai agli ordini</button>
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="vendite oggi" value={euro(d.sales_today)} sub={`${d.orders_today} ordini`} />
        <Stat label="vendite 7 giorni" value={euro(d.sales_7)} sub={`${d.orders_7} ordini`} />
        <Stat label="vendite 30 giorni" value={euro(d.sales_30)} sub={`${d.orders_30} ordini`} />
        <Stat label="valore medio ordine" value={euro(d.aov_30)} sub="ultimi 30 giorni" />
        <Stat label="visite oggi" value={String(d.visits_today)} sub={`${d.visits_7} in 7 giorni`} />
        <Stat label="visitatori unici" value={String(d.visitors_30)} sub={`${d.visits_30} pagine viste in 30 gg`} />
        <Stat label="tasso di conversione" value={d.visitors_30 ? `${((d.orders_30 / d.visitors_30) * 100).toFixed(1).replace(".", ",")}%` : "—"} sub="ordini / visitatori, 30 gg" />
        <button onClick={() => goTo("carrelli")} className="text-left">
          <Stat label="carrelli abbandonati" value={String(d.abandoned_carts)} sub={`valore ${euro(d.abandoned_value)}`} />
        </button>
      </div>

      <Card className="p-4">
        <div className="flex justify-between items-baseline mb-3">
          <h3 className="text-sm">incassi giornalieri · ultimi 30 giorni</h3>
          <button onClick={() => setShowTable((s) => !s)} className="text-xs text-foreground/50 hover:text-foreground">{showTable ? "mostra grafico" : "mostra tabella"}</button>
        </div>
        {showTable ? <SeriesTable series={d.series} /> : (
          <div className="h-56" role="img" aria-label={`incassi giornalieri, totale 30 giorni ${euro(d.sales_30)}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.series} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
                <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
                <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fontSize: 10, fill: MUTED }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
                <YAxis tickFormatter={(c: number) => `€${Math.round(c / 100)}`} tick={{ fontSize: 10, fill: MUTED }} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
                <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }} content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as Day;
                  return <div className="bg-background border border-foreground/10 px-3 py-2 text-xs shadow-sm"><p className="text-foreground/60">{dayLabel(p.day)}</p><p>{euro(p.revenue_cents)} · {p.orders} ordini</p></div>;
                }} />
                <Bar dataKey="revenue_cents" fill={ACCENT} radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h3 className="text-sm mb-3">visite giornaliere · ultimi 30 giorni</h3>
          <div className="h-40" role="img" aria-label={`visite giornaliere, ${d.visits_30} in 30 giorni`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.series} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
                <CartesianGrid vertical={false} stroke="hsl(var(--foreground) / 0.08)" />
                <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fontSize: 10, fill: MUTED }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
                <YAxis tick={{ fontSize: 10, fill: MUTED }} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                <Tooltip cursor={{ fill: "hsl(var(--foreground) / 0.05)" }} content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as Day;
                  return <div className="bg-background border border-foreground/10 px-3 py-2 text-xs shadow-sm"><p className="text-foreground/60">{dayLabel(p.day)}</p><p>{p.visits} visite · {p.visitors} visitatori</p></div>;
                }} />
                <Bar dataKey="visits" fill="hsl(var(--foreground) / 0.7)" radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <h3 className="text-sm mb-3">più venduti · ultimi 30 giorni</h3>
          {d.top_products.length === 0 ? <p className="text-sm text-foreground/50">ancora nessuna vendita</p> : (
            <table className="w-full text-sm">
              <tbody>
                {d.top_products.map((p, i) => (
                  <tr key={p.title} className="border-b border-foreground/5 last:border-0">
                    <td className="py-2 w-6 text-foreground/40 tabular-nums">{i + 1}</td>
                    <td className="py-2">{p.title}</td>
                    <td className="py-2 text-right tabular-nums">{p.quantity} pz</td>
                    <td className="py-2 text-right tabular-nums text-foreground/60 pl-3">{euro(p.revenue_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </div>
  );
}

const Stat = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <Card className="p-4 h-full">
    <p className="text-xs text-foreground/50">{label}</p>
    <p className="text-2xl text-foreground tabular-nums mt-1">{value}</p>
    {sub && <p className="text-xs text-foreground/50 mt-1">{sub}</p>}
  </Card>
);

const SeriesTable = ({ series }: { series: Day[] }) => (
  <div className="max-h-56 overflow-y-auto">
    <table className="w-full text-xs">
      <thead className="text-foreground/50 text-left sticky top-0 bg-background"><tr><th className="py-1">giorno</th><th className="py-1 text-right">incasso</th><th className="py-1 text-right">ordini</th><th className="py-1 text-right">visite</th></tr></thead>
      <tbody>
        {[...series].reverse().map((s) => (
          <tr key={s.day} className="border-t border-foreground/5"><td className="py-1">{dayLabel(s.day)}</td><td className="py-1 text-right tabular-nums">{euro(s.revenue_cents)}</td><td className="py-1 text-right tabular-nums">{s.orders}</td><td className="py-1 text-right tabular-nums">{s.visits}</td></tr>
        ))}
      </tbody>
    </table>
  </div>
);
