import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useDiscount } from "@/hooks/useDiscount";

type Order = { id: string; order_number: number; fulfillment_status: string; created_at: string; total_cents: number; discount_cents: number; status: string; order_items: { title: string; size: string; quantity: number }[] };
const STATUS: Record<string, string> = { paid: "pagato", needs_attention: "pagato", pending: "in attesa", refunded: "rimborsato", partially_refunded: "rimborsato in parte" };

export default function AccountShop({ userId }: { userId: string }) {
  const { discount } = useDiscount();
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => {
    supabase.from("orders").select("id, order_number, fulfillment_status, created_at, total_cents, discount_cents, status, order_items(title, size, quantity)")
      .eq("user_id", userId).in("status", ["paid", "needs_attention", "refunded", "partially_refunded"]).order("created_at", { ascending: false })
      .then(({ data }) => setOrders((data as unknown as Order[]) ?? []));
  }, [userId]);
  return (
    <div className="mt-10 space-y-5 text-sm">
      <div className="flex justify-between items-baseline border-b border-foreground/10 pb-2">
        <span className="text-[10px] tracking-widest uppercase text-foreground/50">sconto camicazze</span>
        <span className={discount && !discount.used_at ? "text-accent" : "text-foreground"}>
          {!discount ? "non ancora vinto" : discount.used_at ? "già usato" : `-${discount.percent}% disponibile`}
        </span>
      </div>
      <div>
        <p className="text-[10px] tracking-widest uppercase text-foreground/50 mb-3">i tuoi ordini</p>
        {orders.length === 0 ? <p className="text-foreground/50">nessun ordine</p> : (
          <ul className="space-y-3">
            {orders.map((o) => (
              <li key={o.id} className="border border-foreground/10 p-3">
                <div className="flex justify-between"><span>#{o.order_number} · {new Date(o.created_at).toLocaleDateString("it-IT")}</span><span>€ {(o.total_cents / 100).toFixed(2).replace(".", ",")} · {o.fulfillment_status === "shipped" && !o.status.includes("refunded") ? "spedito" : STATUS[o.status] ?? o.status}</span></div>
                <p className="text-xs text-foreground/50 mt-1">{o.order_items.map((i) => `${i.title} (${i.size}) ×${i.quantity}`).join(", ")}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
