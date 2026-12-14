// Rimborso totale o parziale da admin. Richiede ruolo admin + sblocco password (is_admin_unlocked).
import { z } from "npm:zod@3";
import { corsHeaders, json, requireUser, serviceClient, userClient } from "../_shared/http.ts";
import { stripeClient } from "../_shared/stripe-client.ts";

const Body = z.object({
  orderId: z.string().uuid(),
  amountCents: z.number().int().positive().optional(), // assente = tutto il residuo
  restock: z.boolean().default(false),
  reason: z.enum(["requested_by_customer", "duplicate", "fraudulent"]).optional(),
});

const REFUNDABLE = ["paid", "needs_attention", "partially_refunded"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "metodo non consentito" }, 405);
  const db = serviceClient();
  try {
    const auth = await requireUser(req, db);
    if (!auth) return json({ error: "non autenticato" }, 401);
    const { data: unlocked } = await userClient(auth.token).rpc("is_admin_unlocked");
    if (unlocked !== true) return json({ error: "admin non sbloccato" }, 403);

    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: "richiesta non valida" }, 400);
    const { orderId, amountCents, restock, reason } = parsed.data;

    const { data: order } = await db.from("orders")
      .select("id, order_number, status, stripe_payment_intent, amount_paid_cents, total_cents, refunded_cents")
      .eq("id", orderId).maybeSingle();
    if (!order) return json({ error: "ordine non trovato" }, 404);
    if (!REFUNDABLE.includes(order.status) || !order.stripe_payment_intent) {
      return json({ error: `ordine in stato "${order.status}": non rimborsabile` }, 409);
    }
    const paid = order.amount_paid_cents ?? order.total_cents;
    const remaining = paid - order.refunded_cents;
    const amount = amountCents ?? remaining;
    if (amount <= 0 || amount > remaining) return json({ error: `importo non valido (massimo ${(remaining / 100).toFixed(2)}€)` }, 400);

    const refund = await stripeClient().refunds.create({
      payment_intent: order.stripe_payment_intent,
      amount,
      reason,
      metadata: { orderId: order.id, orderNumber: String(order.order_number), adminId: auth.user.id },
    }, { idempotencyKey: `refund-${order.id}-${order.refunded_cents}-${amount}` });

    // Aggiorno subito; il webhook charge.refunded confermerà (valore assoluto, idempotente).
    const { data: status, error: refundError } = await db.rpc("apply_refund", { p_order_id: order.id, p_refunded_cents: order.refunded_cents + amount });
    if (refundError) throw refundError;

    let restocked = 0;
    if (restock) {
      const { data, error } = await db.rpc("restock_order", { p_order_id: order.id, p_admin: auth.user.id });
      if (error) throw error;
      restocked = data ?? 0;
    }
    return json({ ok: true, refundId: refund.id, refundStatus: refund.status, status, restocked });
  } catch (e) {
    console.error("admin-refund", e);
    const msg = e && typeof e === "object" && "message" in e ? String((e as { message: string }).message) : "errore rimborso";
    return json({ error: msg }, 500);
  }
});
