// Sicurezza verificata con chiamate dirette al client Supabase (non dalla UI):
// un utente normale non legge dati altrui e non scrive su catalogo, ordini e storage.
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createUser, PUBLISHABLE_KEY, service, SUPABASE_URL, userClient } from "./helpers";

test("4 · un utente non admin non legge ordini e profili altrui e non scrive su prodotti e storage", async () => {
  const db = service();
  const victim = await createUser("vittima");
  const attacker = await createUser("attaccante");
  await db.from("profiles").update({ phone: "3331234567", address_line: "via segreta 1", city: "Milano" }).eq("user_id", victim.id);
  const { data: order } = await db.from("orders").insert({
    user_id: victim.id, email: victim.email, first_name: "Vit", last_name: "Tima", address_line: "via segreta 1", city: "Milano",
    postal_code: "20100", subtotal_cents: 3000, total_cents: 3000, status: "paid", paid_at: new Date().toISOString(),
  }).select("id").single();
  await db.from("order_items").insert({ order_id: order!.id, title: "x", size: "M", quantity: 1, unit_cents: 3000 });
  const { data: product } = await db.from("products").insert({ handle: `sicurezza-${Date.now()}`, title: "prodotto sicurezza", status: "active", price_cents: 3000 }).select("id").single();
  const { data: draft } = await db.from("products").insert({ handle: `bozza-${Date.now()}`, title: "bozza segreta", status: "draft", price_cents: 3000 }).select("id").single();

  const c = await userClient(attacker.email);
  const anon = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });

  // --- letture di dati altrui ---
  expect((await c.from("profiles").select("*").eq("user_id", victim.id)).data).toEqual([]);
  expect((await c.from("profiles").select("user_id")).data?.map((p) => p.user_id)).toEqual([attacker.id]);
  expect((await anon.from("profiles").select("*")).error?.code).toBe("42501");
  const pub = (await anon.from("public_profiles").select("*").eq("user_id", victim.id)).data!;
  expect(Object.keys(pub[0]).sort()).toEqual(["avatar_url", "nickname", "user_id"]); // niente indirizzo né telefono
  expect((await c.from("orders").select("*").eq("id", order!.id)).data).toEqual([]);
  expect((await c.from("order_items").select("*").eq("order_id", order!.id)).data).toEqual([]);
  expect((await anon.from("orders").select("*")).error).not.toBeNull();
  expect((await c.from("discounts").select("*").eq("user_id", victim.id)).data).toEqual([]);
  expect((await c.from("inventory_movements").select("*")).data).toEqual([]);
  expect((await c.from("stripe_customers").select("*")).error).not.toBeNull();
  expect((await c.from("site_visits").select("*")).data).toEqual([]);
  expect((await c.from("products").select("id").eq("id", draft!.id)).data).toEqual([]); // bozze invisibili

  // --- scritture vietate ---
  expect((await c.from("products").insert({ handle: "hack", title: "hack", price_cents: 100 })).error).not.toBeNull();
  const upd = await c.from("products").update({ price_cents: 1 }).eq("id", product!.id).select();
  expect(upd.data ?? []).toEqual([]);
  expect((await db.from("products").select("price_cents").eq("id", product!.id).single()).data!.price_cents).toBe(3000);
  expect((await c.from("products").delete().eq("id", product!.id).select()).data ?? []).toEqual([]);
  expect((await c.from("product_variants").insert({ product_id: product!.id, size: "XL", stock: 999 })).error).not.toBeNull();
  expect((await c.from("product_images").insert({ product_id: product!.id, url: "https://evil" })).error).not.toBeNull();
  expect((await c.from("orders").update({ status: "refunded" }).eq("id", order!.id).select()).data ?? []).toEqual([]);
  expect((await c.from("orders").insert({ user_id: attacker.id, email: "x", first_name: "x", last_name: "x", address_line: "x", city: "x", postal_code: "x", subtotal_cents: 0, total_cents: 0, status: "paid" })).error).not.toBeNull();
  expect((await c.from("discounts").insert({ user_id: attacker.id, percent: 90 })).error).not.toBeNull();
  expect((await c.from("settings").update({ camicazze_discount_percent: 90 }).eq("id", 1).select()).data ?? []).toEqual([]);
  expect((await c.from("user_roles").insert({ user_id: attacker.id, role: "admin" })).error).not.toBeNull();
  expect((await c.from("idee_di_merda").insert({ rank: 1, idea_text: "x", author: "x" })).error).not.toBeNull();
  expect((await c.from("cart_items").insert({ user_id: victim.id, variant_id: crypto.randomUUID(), quantity: 1 })).error).not.toBeNull();

  // --- RPC riservate ---
  for (const [fn, args] of [
    ["admin_overview", {}], ["admin_dashboard", {}], ["admin_orphan_image_paths", {}],
    ["admin_save_product", { payload: { title: "x", handle: "x", price_cents: 100 } }],
    ["admin_delete_products", { ids: [product!.id] }], ["admin_set_stock", { p_variant_id: crypto.randomUUID(), p_stock: 1 }],
    ["fulfill_order", { p_order_id: order!.id }], ["restock_order", { p_order_id: order!.id }], ["has_role", { _user_id: attacker.id, _role: "admin" }],
  ] as const) {
    expect((await c.rpc(fn, args as never)).error, fn).not.toBeNull();
  }
  expect((await c.rpc("is_admin_unlocked")).data).toBe(false);

  // --- storage ---
  const blob = new Blob([new Uint8Array([82, 73, 70, 70])], { type: "image/webp" });
  expect((await c.storage.from("product-images").upload(`products/${product!.id}/hack.webp`, blob)).error).not.toBeNull();
  expect((await anon.storage.from("product-images").upload(`products/${product!.id}/hack.webp`, blob)).error).not.toBeNull();
  const { data: listing } = await c.storage.from("product-images").list("products");
  expect(listing ?? []).toEqual([]);
  // l'avatar di un altro utente non si può sovrascrivere
  expect((await c.storage.from("avatars").upload(`${victim.id}/avatar.webp`, blob)).error).not.toBeNull();

  // --- edge function admin ---
  const refund = await c.functions.invoke("admin-refund", { body: { orderId: order!.id } });
  expect((refund.error as { context?: Response } | null)?.context?.status).toBe(403);

  await db.from("products").delete().in("id", [product!.id, draft!.id]);
});
