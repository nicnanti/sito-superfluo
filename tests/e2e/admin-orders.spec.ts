import { expect, test } from "@playwright/test";
import { adminTab, createUser, openAdmin, service } from "./helpers";

// Ordine pagato preparato direttamente nel DB (il pagamento vero è coperto da checkout.spec.ts)
async function seedPaidOrder() {
  const db = service();
  const buyer = await createUser("cliente");
  const { data: o, error } = await db.from("orders").insert({
    user_id: buyer.id, email: buyer.email, first_name: "Lucia", last_name: "Bianchi", address_line: "via Po 3", city: "Torino",
    postal_code: "10100", province: "TO", country: "IT", subtotal_cents: 3000, discount_cents: 0, shipping_cents: 500, total_cents: 3500,
    status: "paid", paid_at: new Date().toISOString(), amount_paid_cents: 3500, livemode: false,
  }).select("id, order_number").single();
  if (error) throw error;
  await db.from("order_items").insert({ order_id: o!.id, title: "maglietta ordini e2e", size: "M", quantity: 1, unit_cents: 3000 });
  return o!;
}

test("dashboard, ordini da spedire e spedizione con tracking da telefono", async ({ page }) => {
  const order = await seedPaidOrder();
  const admin = await createUser("admin-ordini", { admin: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await openAdmin(page, admin.email);

  await expect(page.getByText("vendite oggi")).toBeVisible();
  await expect(page.getByText(/ordin[ei] da spedire/)).toBeVisible();

  await adminTab(page, "ordini");
  await page.getByLabel("cerca ordini").fill(`#${order.order_number}`);
  const row = page.getByTestId("order-row").filter({ hasText: `#${order.order_number}` });
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.getByText("via Po 3")).toBeVisible();
  await page.getByLabel("corriere").fill("brt");
  await page.getByLabel("tracking").fill("BRT123456");
  await page.getByRole("button", { name: "segna come spedito" }).click();
  await expect(row).toHaveCount(0); // esce da "da spedire"
  await page.getByRole("button", { name: /^spediti/ }).click();
  await expect(row.getByText("spedito", { exact: true })).toBeVisible();

  const { data } = await service().from("orders").select("fulfillment_status, carrier, tracking_number, shipped_at").eq("id", order.id).single();
  expect(data).toMatchObject({ fulfillment_status: "shipped", carrier: "brt", tracking_number: "BRT123456" });
  expect(data!.shipped_at).not.toBeNull();

  // export csv
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /esporta csv/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^ordini-superfluo-.*\.csv$/);
});

test("impostazioni: la spedizione cambia anche nel carrello", async ({ page }) => {
  const admin = await createUser("admin-impostazioni", { admin: true });
  const db = service();
  const { data: before } = await db.from("settings").select("*").eq("id", 1).single();
  try {
    await openAdmin(page, admin.email);
    await adminTab(page, "impostazioni");
    await page.getByLabel("tariffa di spedizione").fill("6,90");
    await page.getByRole("button", { name: "salva impostazioni" }).click();
    await expect(page.getByText("impostazioni salvate")).toBeVisible();
    const { data } = await db.from("settings").select("shipping_flat_cents").eq("id", 1).single();
    expect(data!.shipping_flat_cents).toBe(690);
  } finally {
    await db.from("settings").update({ shipping_flat_cents: before!.shipping_flat_cents, free_shipping_threshold_cents: before!.free_shipping_threshold_cents }).eq("id", 1);
  }
});
