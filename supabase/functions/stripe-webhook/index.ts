// Webhook Stripe: verifica la firma, poi aggiorna gli ordini.
// Il fulfillment vero (stock, sconto, carrello, movimenti) è nella funzione SQL fulfill_order, transazionale e idempotente.
import { env, serviceClient } from "../_shared/http.ts";
import { cryptoProvider, stripeClient, type Stripe } from "../_shared/stripe-client.ts";

const ok = (body: Record<string, unknown> = { received: true }) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

type Db = ReturnType<typeof serviceClient>;

async function orderIdForSession(db: Db, session: Stripe.Checkout.Session): Promise<string | null> {
  if (session.metadata?.orderId) return session.metadata.orderId;
  const { data } = await db.from("orders").select("id").eq("stripe_session_id", session.id).maybeSingle();
  return data?.id ?? null;
}

async function fulfill(db: Db, session: Stripe.Checkout.Session) {
  const orderId = await orderIdForSession(db, session);
  if (!orderId) { console.warn("sessione senza ordine", session.id); return; }
  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
  const { data, error } = await db.rpc("fulfill_order", {
    p_order_id: orderId,
    p_payment_intent: paymentIntent,
    p_amount_paid_cents: session.amount_total,
    p_email: session.customer_details?.email ?? null,
    p_livemode: session.livemode,
  });
  if (error) throw error;
  console.log("ordine", orderId, "→", data);
}

async function setStatusIfPending(db: Db, session: Stripe.Checkout.Session, status: "expired" | "failed") {
  const orderId = await orderIdForSession(db, session);
  if (!orderId) return;
  const { error } = await db.from("orders").update({ status }).eq("id", orderId).eq("status", "pending");
  if (error) throw error;
}

async function refunded(db: Db, charge: Stripe.Charge) {
  const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  if (!pi) return;
  let { data: order } = await db.from("orders").select("id").eq("stripe_payment_intent", pi).maybeSingle();
  if (!order && charge.metadata?.orderId) order = { id: charge.metadata.orderId };
  if (!order) { console.warn("rimborso senza ordine", pi); return; }
  const { error } = await db.rpc("apply_refund", { p_order_id: order.id, p_refunded_cents: charge.amount_refunded });
  if (error) throw error;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("metodo non consentito", { status: 405 });
  const signature = req.headers.get("stripe-signature");
  const body = await req.text();
  if (!signature) return new Response("firma mancante", { status: 400 });

  let event: Stripe.Event;
  try {
    event = await stripeClient().webhooks.constructEventAsync(body, signature, env("STRIPE_WEBHOOK_SECRET"), undefined, cryptoProvider);
  } catch (e) {
    console.error("firma webhook non valida", e instanceof Error ? e.message : e);
    return new Response("firma non valida", { status: 400 });
  }

  const db = serviceClient();
  const { data: seen } = await db.from("stripe_events").select("event_id").eq("event_id", event.id).maybeSingle();
  if (seen) return ok({ received: true, duplicate: true });

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object;
        // Con metodi asincroni (es. bonifico SEPA) il pagamento arriva dopo: lo gestisce async_payment_succeeded.
        if (s.payment_status === "paid" || s.payment_status === "no_payment_required") await fulfill(db, s);
        break;
      }
      case "checkout.session.async_payment_succeeded":
        await fulfill(db, event.data.object);
        break;
      case "checkout.session.async_payment_failed":
        await setStatusIfPending(db, event.data.object, "failed");
        break;
      case "checkout.session.expired":
        await setStatusIfPending(db, event.data.object, "expired");
        break;
      case "charge.refunded":
        await refunded(db, event.data.object);
        break;
      default:
        console.log("evento ignorato", event.type);
    }
  } catch (e) {
    // 500 → Stripe riprova; tutte le operazioni sono idempotenti.
    console.error("errore webhook", event.type, event.id, e);
    return new Response("errore elaborazione", { status: 500 });
  }

  await db.from("stripe_events").insert({ event_id: event.id, type: event.type });
  return ok();
});
