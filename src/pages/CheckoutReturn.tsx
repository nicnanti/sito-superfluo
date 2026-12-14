import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import TopBar from "@/components/TopBar";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import { useCartStore } from "@/stores/cartStore";

type OrderState = { order_number: number; status: string; total_cents: number; email: string };
type View = "loading" | "paid" | "processing" | "failed" | "missing";

const POLL_MS = 2000;
const MAX_POLLS = 20; // ~40 secondi, poi "in elaborazione"
const euro = (c: number) => `€ ${(c / 100).toFixed(2).replace(".", ",")}`;

function viewFor(status: string | undefined): View {
  if (!status) return "missing";
  if (["paid", "needs_attention", "refunded", "partially_refunded"].includes(status)) return "paid";
  if (["expired", "failed", "canceled"].includes(status)) return "failed";
  return "processing";
}

export default function CheckoutReturn() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const { user, loading } = useAuth();
  const clearCart = useCartStore((s) => s.clearCart);
  const [order, setOrder] = useState<OrderState | null>(null);
  const [view, setView] = useState<View>("loading");

  useEffect(() => {
    if (loading) return;
    if (!sessionId || !user) { setView("missing"); return; }
    let polls = 0;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const check = async () => {
      const { data } = await supabase.from("orders")
        .select("order_number, status, total_cents, email")
        .eq("stripe_session_id", sessionId).maybeSingle();
      if (stopped) return;
      polls++;
      const v = viewFor(data?.status);
      setOrder(data);
      if (v === "paid") { setView("paid"); clearCart(); return; }
      if (v === "failed") { setView("failed"); return; }
      // pending: il webhook non è ancora arrivato (o il pagamento è asincrono)
      setView(polls >= MAX_POLLS ? "processing" : "loading");
      if (polls < MAX_POLLS) timer = setTimeout(check, POLL_MS);
    };
    check();
    return () => { stopped = true; clearTimeout(timer); };
  }, [sessionId, user, loading, clearCart]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar />
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center max-w-md mx-auto">
        {view === "loading" && (
          <>
            <Loader2 className="animate-spin text-foreground/50" size={22} />
            <p className="text-sm text-foreground/60">stiamo confermando il pagamento…</p>
          </>
        )}
        {view === "paid" && order && (
          <>
            <h1 className="text-2xl text-foreground tracking-tight">grazie, ordine #{order.order_number} confermato</h1>
            <p className="text-sm text-foreground/60">
              hai pagato {euro(order.total_cents)}. la ricevuta arriva a {order.email}. trovi l'ordine nel tuo account.
            </p>
          </>
        )}
        {view === "processing" && (
          <>
            <h1 className="text-2xl text-foreground tracking-tight">pagamento in elaborazione</h1>
            <p className="text-sm text-foreground/60">
              {order ? `l'ordine #${order.order_number} è registrato` : "l'ordine è registrato"}: appena la banca conferma il pagamento lo vedi nel tuo account. non serve ripagare.
            </p>
          </>
        )}
        {view === "failed" && (
          <>
            <h1 className="text-2xl text-foreground tracking-tight">pagamento non riuscito</h1>
            <p className="text-sm text-foreground/60">nessun addebito è stato fatto. puoi riprovare dal carrello.</p>
            <Link to="/checkout" className="text-sm text-accent hover:underline">riprova il checkout</Link>
          </>
        )}
        {view === "missing" && (
          <h1 className="text-2xl text-foreground tracking-tight">{!user && !loading ? "accedi per vedere il tuo ordine" : "nessun ordine trovato"}</h1>
        )}
        <div className="flex gap-6 text-sm mt-2">
          <Link to="/account" className="text-accent hover:underline">il mio account</Link>
          <Link to="/" className="text-foreground/60 hover:underline">torna alla mappa</Link>
        </div>
      </div>
    </div>
  );
}
