// Crea l'ordine e la Stripe Checkout Session embedded.
// Il server ricalcola tutto dal database (prezzi, sconto, spedizione, disponibilità): il browser manda solo l'indirizzo.
import { z } from "npm:zod@3";
import { corsHeaders, env, json, requireUser, serviceClient } from "../_shared/http.ts";
import { isLiveKey, stripeClient, type Stripe } from "../_shared/stripe-client.ts";
import { discountedUnit, orderTotals, type ShippingSettings } from "../_shared/pricing.ts";

const Body = z.object({
  first_name: z.string().trim().min(1).max(80),
  last_name: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(40).optional().default(""),
  address_line: z.string().trim().min(3).max(200),
  city: z.string().trim().min(1).max(80),
  postal_code: z.string().trim().min(3).max(12),
  province: z.string().trim().max(40).optional().default(""),
  country: z.string().trim().toUpperCase().length(2).default("IT"),
  notes: z.string().trim().max(500).optional().default(""),
});

type CartRow = {
  quantity: number;
  product_variants: {
    id: string; size: string; stock: number;
    products: { id: string; title: string; price_cents: number; status: string } | null;
  } | null;
};

/** Origine di ritorno: quella della richiesta solo se è SITE_URL o in ALLOWED_RETURN_ORIGINS (es. preview Vercel), mai arbitraria. */
function returnOrigin(req: Request): string {
  const site = env("SITE_URL").replace(/\/$/, "");
  const allowed = new Set([site, ...(Deno.env.get("ALLOWED_RETURN_ORIGINS") ?? "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean)]);
  const origin = req.headers.get("origin")?.replace(/\/$/, "");
  return origin && allowed.has(origin) ? origin : site;
}

const SESSION_TTL_SECONDS = 30 * 60 + 60; // Stripe accetta da 30 minuti in su: un minuto di margine

async function stripeCustomerFor(stripe: Stripe, db: ReturnType<typeof serviceClient>, userId: string, email: string | undefined) {
  const livemode = isLiveKey();
  const { data: existing } = await db.from("stripe_customers").select("customer_id").eq("user_id", userId).eq("livemode", livemode).maybeSingle();
  if (existing) {
    try {
      const c = await stripe.customers.retrieve(existing.customer_id);
      if (!("deleted" in c && c.deleted)) return existing.customer_id;
    } catch { /* cliente rimosso da Stripe: lo ricreo */ }
  }
  const created = await stripe.customers.create({ email, metadata: { userId } }, { idempotencyKey: `customer-${userId}-${livemode}` });
  await db.from("stripe_customers").upsert({ user_id: userId, livemode, customer_id: created.id });
  return created.id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "metodo non consentito" }, 405);
  const db = serviceClient();
  let orderId: string | null = null;
  try {
    const auth = await requireUser(req, db);
    if (!auth) return json({ error: "devi fare l'accesso" }, 401);
    const { user } = auth;

    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: "controlla i dati di spedizione", fields: parsed.error.flatten().fieldErrors }, 400);
    const b = parsed.data;

    // Carrello e prezzi dal database
    const { data: cart, error: cartError } = await db
      .from("cart_items")
      .select("quantity, product_variants(id, size, stock, products(id, title, price_cents, status))")
      .eq("user_id", user.id)
      .returns<CartRow[]>();
    if (cartError) throw cartError;
    const lines = (cart ?? []).flatMap((c) => {
      const v = c.product_variants, p = v?.products;
      return v && p && p.status === "active" && c.quantity > 0 ? [{ quantity: c.quantity, variant: v, product: p }] : [];
    });
    if (!lines.length) return json({ error: "il carrello è vuoto" }, 400);
    for (const l of lines) {
      if (l.variant.stock < l.quantity) {
        return json({ error: l.variant.stock > 0
          ? `${l.product.title} (${l.variant.size}): ne restano solo ${l.variant.stock}`
          : `${l.product.title} (${l.variant.size}) è esaurita` }, 409);
      }
    }

    const [{ data: discount }, { data: settings }] = await Promise.all([
      db.from("discounts").select("percent, used_at").eq("user_id", user.id).maybeSingle(),
      db.from("settings").select("shipping_flat_cents, free_shipping_threshold_cents").eq("id", 1).single<ShippingSettings>(),
    ]);
    const percent = discount && !discount.used_at ? discount.percent : 0;
    const totals = orderTotals(lines.map((l) => ({ unitCents: l.product.price_cents, quantity: l.quantity })), percent, settings);
    if (totals.total - totals.shipping < 50) return json({ error: "importo troppo basso" }, 400);

    const stripe = stripeClient();

    // Un solo checkout aperto per utente: chiudo le sessioni precedenti ancora in attesa.
    const { data: stale } = await db.from("orders").select("id, stripe_session_id")
      .eq("user_id", user.id).eq("status", "pending").not("stripe_session_id", "is", null);
    for (const o of stale ?? []) {
      try { await stripe.checkout.sessions.expire(o.stripe_session_id!); } catch { /* già scaduta o completata */ }
      await db.from("orders").update({ status: "canceled" }).eq("id", o.id).eq("status", "pending");
    }

    // Ordine pending + righe
    const { data: order, error: orderError } = await db.from("orders").insert({
      user_id: user.id, email: user.email ?? "", first_name: b.first_name, last_name: b.last_name, phone: b.phone,
      address_line: b.address_line, city: b.city, postal_code: b.postal_code, province: b.province, country: b.country,
      notes: b.notes, subtotal_cents: totals.subtotal, discount_cents: totals.discount, shipping_cents: totals.shipping,
      total_cents: totals.total, status: "pending", livemode: isLiveKey(),
    }).select("id, order_number").single();
    if (orderError || !order) throw orderError ?? new Error("ordine non creato");
    orderId = order.id;
    const { error: itemsError } = await db.from("order_items").insert(lines.map((l) => ({
      order_id: order.id, variant_id: l.variant.id, product_id: l.product.id, title: l.product.title, size: l.variant.size,
      quantity: l.quantity, unit_cents: discountedUnit(l.product.price_cents, percent),
    })));
    if (itemsError) throw itemsError;

    // Il profilo ricorda l'indirizzo per il prossimo checkout
    await db.from("profiles").update({
      first_name: b.first_name, last_name: b.last_name, phone: b.phone || null, address_line: b.address_line,
      city: b.city, postal_code: b.postal_code, province: b.province || null, country: b.country,
    }).eq("user_id", user.id);

    const customer = await stripeCustomerFor(stripe, db, user.id, user.email);
    const metadata = { orderId: order.id, userId: user.id, orderNumber: String(order.order_number) };
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      ui_mode: "embedded_page",
      locale: "it",
      customer,
      return_url: `${returnOrigin(req)}/checkout/return?session_id={CHECKOUT_SESSION_ID}`,
      expires_at: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
      // Prezzi IVA inclusa, nessun calcolo automatico delle tasse; il catalogo vive nel nostro database.
      line_items: lines.map((l) => ({
        quantity: l.quantity,
        price_data: {
          currency: "eur",
          unit_amount: discountedUnit(l.product.price_cents, percent),
          product_data: { name: `${l.product.title} — taglia ${l.variant.size}`, metadata: { productId: l.product.id, variantId: l.variant.id } },
        },
      })),
      shipping_options: [{
        shipping_rate_data: {
          type: "fixed_amount",
          display_name: totals.shipping === 0 ? "spedizione gratuita" : "spedizione standard",
          fixed_amount: { amount: totals.shipping, currency: "eur" },
        },
      }],
      metadata,
      payment_intent_data: { metadata, description: `superfluo #${order.order_number}` },
    }, { idempotencyKey: `checkout-${order.id}` });

    // Controllo di coerenza: Stripe deve incassare esattamente il totale calcolato qui.
    if (session.amount_total !== totals.total) {
      await stripe.checkout.sessions.expire(session.id).catch(() => {});
      throw new Error(`totale incoerente: stripe ${session.amount_total} vs server ${totals.total}`);
    }

    await db.from("orders").update({ stripe_session_id: session.id }).eq("id", order.id);
    return json({ clientSecret: session.client_secret, orderId: order.id, orderNumber: order.order_number });
  } catch (e) {
    console.error("create-checkout", e);
    if (orderId) await db.from("orders").update({ status: "failed", attention_reason: "errore creazione checkout" }).eq("id", orderId).eq("status", "pending");
    return json({ error: "non è stato possibile avviare il pagamento, riprova" }, 500);
  }
});
