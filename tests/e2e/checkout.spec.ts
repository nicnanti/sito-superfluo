// Acquisto reale in modalità test Stripe.
// Prerequisiti (vedi README): supabase start, supabase functions serve --env-file supabase/functions/.env.local,
// stripe listen … --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook, VITE_STRIPE_PUBLISHABLE_KEY=pk_test_… in .env.local
import { expect, test } from "@playwright/test";
import { createHmac } from "node:crypto";
import { localSecret, service, SUPABASE_URL, uniqueEmail, userClient } from "./helpers";

const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";
import { PASSWORD } from "./helpers";

async function confirmationLink(email: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const { messages } = (await res.json()) as { messages: { ID: string }[] };
    if (messages?.length) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json()) as { Text: string; HTML: string };
      const link = (msg.Text + msg.HTML).match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/)?.[0];
      if (link) return link.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("email di conferma non arrivata");
}

/**
 * Completa il pagamento della sessione con un evento webhook firmato (stesso formato e firma di Stripe).
 * Nell'Embedded Checkout in un browser automatizzato Stripe attiva hCaptcha: il captcha non va aggirato,
 * quindi la carta 4242 si prova a mano (README) e qui si verifica tutto il resto con la sessione reale.
 */
async function completeViaSignedWebhook(sessionId: string) {
  const sk = localSecret("STRIPE_SECRET_KEY");
  const whsec = localSecret("STRIPE_WEBHOOK_SECRET");
  const session = await (await fetch(`https://api.stripe.com/v1/checkout/sessions/${sessionId}`, { headers: { Authorization: `Bearer ${sk}` } })).json();
  expect(session.status).toBe("open");
  const event = {
    id: `evt_e2e_${Date.now()}`, object: "event", type: "checkout.session.completed", api_version: "2026-11-18.endive",
    created: Math.floor(Date.now() / 1000), livemode: false,
    data: { object: { ...session, status: "complete", payment_status: "paid", customer_details: { email: session.customer_email ?? null } } },
  };
  const payload = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", whsec).update(`${t}.${payload}`).digest("hex");
  const res = await fetch(`${SUPABASE_URL}/functions/v1/stripe-webhook`, { method: "POST", headers: { "stripe-signature": `t=${t},v1=${v1}`, "content-type": "application/json" }, body: payload });
  expect(res.status).toBe(200);
  // stessa richiesta con firma sbagliata: deve essere rifiutata
  const bad = await fetch(`${SUPABASE_URL}/functions/v1/stripe-webhook`, { method: "POST", headers: { "stripe-signature": `t=${t},v1=${"0".repeat(64)}` }, body: payload });
  expect(bad.status).toBe(400);
  return session;
}

test("3 · registrazione, carrello, checkout Stripe, webhook firmato: ordine pagato, stock scalato, carrello vuoto, sconto usato", async ({ page }) => {
  test.setTimeout(150_000);
  const db = service();

  // prodotto da comprare
  const handle = `checkout-e2e-${Date.now()}`;
  const { data: product } = await db.from("products").insert({ handle, title: "maglietta checkout e2e", status: "active", price_cents: 3000 }).select("id").single();
  const { data: variant } = await db.from("product_variants").insert({ product_id: product!.id, size: "M", stock: 3 }).select("id").single();
  await db.from("product_images").insert({ product_id: product!.id, url: `http://localhost/placeholder.svg`, position: 0 });

  // registrazione dalla UI + conferma email (Mailpit di Supabase locale)
  const email = uniqueEmail("compratore");
  await page.goto("/register");
  await page.locator("input").nth(0).fill(`compratore${Date.now() % 100000}`);
  await page.locator("input[type=email]").fill(email);
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.locator("button[type=submit]").click();
  await expect(page.getByText("controlla la tua email")).toBeVisible();
  await page.goto(await confirmationLink(email));
  await page.goto(`/login?next=${encodeURIComponent(`/product/${handle}`)}`);
  await page.locator("input[type=email]").fill(email);
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.locator("button[type=submit]").click();
  await page.waitForURL(`**/product/${handle}`);

  // ha investito il camicazze: lo sconto è sul suo account
  const userId = (await db.from("profiles").select("user_id").ilike("nickname", "compratore%").order("created_at", { ascending: false }).limit(1).single()).data!.user_id;
  await (await userClient(email)).rpc("claim_camicazze_discount");
  const { data: discount } = await db.from("discounts").select("percent, used_at").eq("user_id", userId).single();
  expect(discount!.used_at).toBeNull();

  // 2 magliette nel carrello
  await page.getByRole("button", { name: "aggiungi al carrello" }).click();
  await expect(page.getByText("aggiunto al carrello").first()).toBeVisible();
  await expect.poll(async () => (await db.from("cart_items").select("quantity").eq("user_id", userId)).data?.length).toBe(1);
  await db.from("cart_items").update({ quantity: 2 }).eq("user_id", userId);

  // checkout: indirizzo → Stripe
  await page.goto("/checkout");
  await expect(page.getByText("pagamenti in modalità test")).toBeVisible();
  await page.getByLabel("nome", { exact: true }).fill("Mario");
  await page.getByLabel("cognome", { exact: true }).fill("Rossi");
  await page.getByLabel("indirizzo", { exact: true }).fill("via Roma 1");
  await page.getByLabel("città", { exact: true }).fill("Milano");
  await page.getByLabel("cap", { exact: true }).fill("20100");
  await page.getByRole("button", { name: /procedi al pagamento/ }).click();

  // l'Embedded Checkout di Stripe è caricato con l'importo calcolato dal server
  const frame = page.frameLocator("iframe[name^='embedded-checkout'], iframe[src*='checkout.stripe.com']").first();
  await expect(frame.getByTestId("hosted-payment-submit-button")).toBeVisible({ timeout: 45_000 });
  const { data: pending } = await db.from("orders").select("id, status, stripe_session_id, total_cents").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).single();
  expect(pending!.status).toBe("pending");
  const session = await completeViaSignedWebhook(pending!.stripe_session_id!);
  expect(session.amount_total).toBe(pending!.total_cents);

  // pagina di ritorno: legge lo stato reale dell'ordine
  await page.goto(`/checkout/return?session_id=${pending!.stripe_session_id}`);
  await expect(page.getByText(/ordine #\d+ confermato/)).toBeVisible({ timeout: 20_000 });

  // verifica sul database
  const { data: order } = await db.from("orders")
    .select("id, status, subtotal_cents, discount_cents, shipping_cents, total_cents, amount_paid_cents, stripe_payment_intent, livemode")
    .eq("user_id", userId).order("created_at", { ascending: false }).limit(1).single();
  expect(order).toMatchObject({ status: "paid", subtotal_cents: 6000, discount_cents: 600, livemode: false });
  expect(order!.amount_paid_cents).toBe(order!.total_cents);
  expect(order!.total_cents).toBe(5400 + order!.shipping_cents);
  expect((await db.from("product_variants").select("stock").eq("id", variant!.id).single()).data!.stock).toBe(1);
  expect((await db.from("cart_items").select("variant_id").eq("user_id", userId)).data).toHaveLength(0);
  expect((await db.from("discounts").select("used_at, order_id").eq("user_id", userId).single()).data).toMatchObject({ order_id: order!.id });
  const { data: moves } = await db.from("inventory_movements").select("quantity_change, reason").eq("order_id", order!.id);
  expect(moves).toEqual([{ quantity_change: -2, reason: "sale" }]);

  // pulizia del prodotto di test (l'ordine resta, come nella realtà)
  await db.from("products").delete().eq("id", product!.id);
});
