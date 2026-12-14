import path from "node:path";
import { expect, test } from "@playwright/test";
import { adminTab, createUser, openAdmin, service, storageFiles } from "./helpers";

const fixture = (f: string) => path.join(process.cwd(), "tests/fixtures", f);

test.describe.configure({ mode: "serial" });

let adminEmail: string;
const title = `${Math.random().toString(36).slice(2, 8)} maglietta e2e`;
const titleInput = (page: import("@playwright/test").Page) => page.getByPlaceholder("es. maglietta bro devi assolutamente");
const handle = title.replace(/\s+/g, "-");

test.beforeAll(async () => {
  adminEmail = (await createUser("admin", { admin: true })).email;
  // pulizia di esecuzioni precedenti interrotte
  const db = service();
  const { data: old } = await db.from("products").select("id").like("title", "%maglietta e2e%");
  for (const p of old ?? []) {
    const files = await storageFiles(p.id);
    if (files.length) await db.storage.from("product-images").remove(files);
  }
  if (old?.length) await db.from("products").delete().in("id", old.map((p) => p.id));
});

test("1 · admin crea un prodotto con 3 foto, le riordina e lo trova nello shop", async ({ page }) => {
  await openAdmin(page, adminEmail);
  await adminTab(page, "prodotti");
  await page.getByRole("button", { name: "aggiungi prodotto" }).click();

  await page.getByPlaceholder("es. maglietta bro devi assolutamente").fill(title);
  await page.getByPlaceholder("30,00").fill("29,90");

  // 3 foto in un colpo solo: vengono elaborate e caricate in parallelo
  await page.getByTestId("photo-input").setInputFiles([fixture("foto-1.jpg"), fixture("foto-2.png"), fixture("foto-3.jpg")]);
  await expect(page.getByTestId("photo-item")).toHaveCount(3, { timeout: 30_000 });
  await expect(page.getByTestId("upload-item")).toHaveCount(0);

  // L'ordine di arrivo dipende da quale caricamento finisce prima: annoto i file e porto l'ultima foto in copertina
  const srcs = await page.getByTestId("photo-item").locator("img").evaluateAll((els) => els.map((e) => (e as HTMLImageElement).src));
  await page.getByRole("button", { name: "sposta foto 3 prima" }).click();
  await page.getByRole("button", { name: "sposta foto 2 prima" }).click();
  const expectedCover = srcs[2];
  await expect(page.getByTestId("photo-item").first().locator("img")).toHaveAttribute("src", expectedCover);

  // Taglie: solo M e L, stock 4 e 2
  for (const s of ["S", "XL"]) await page.getByLabel(`attiva taglia ${s}`).uncheck();
  await page.getByLabel("pezzi M").fill("4");
  await page.getByLabel("pezzi L").fill("2");
  await page.getByRole("button", { name: "genera sku" }).click();
  await expect(page.getByLabel("sku M")).toHaveValue(/^SUP-/);
  await expect(page.getByLabel("sku L")).toHaveValue(/^SUP-/);
  await page.getByLabel("stato", { exact: true }).selectOption("active");

  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("salvato", { exact: true })).toBeVisible({ timeout: 15_000 });

  const db = service();
  const { data: p } = await db.from("products").select("id, status, price_cents, product_images(position, thumb_url, storage_path), product_variants(size, stock, sku)").eq("handle", handle).single();
  expect(p!.status).toBe("active");
  expect(p!.price_cents).toBe(2990);
  const imgs = [...p!.product_images].sort((a, b) => a.position - b.position);
  expect(imgs).toHaveLength(3);
  expect(imgs[0].thumb_url).toBe(expectedCover);
  expect(imgs.every((i) => i.storage_path?.startsWith(`products/${p!.id}/`) && i.storage_path.endsWith(".webp"))).toBe(true);
  expect(p!.product_variants.map((v) => `${v.size}:${v.stock}`).sort()).toEqual(["L:2", "M:4"]);
  expect(p!.product_variants.every((v) => v.sku?.startsWith("SUP-"))).toBe(true);
  expect(await storageFiles(p!.id)).toHaveLength(6); // 3 foto + 3 miniature

  // Nello shop: copertina giusta
  await page.goto("/shop");
  const card = page.locator(`a[href="/product/${handle}"]`);
  await expect(card).toBeVisible();
  await expect(card.locator("img").first()).toHaveAttribute("src", expectedCover);

  // Pagina prodotto: taglie giuste
  await card.click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByRole("button", { name: /^M/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: /^L/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: "S", exact: true })).toHaveCount(0);
});

test("2 · prezzo e stock, bozza, duplica ed elimina con le foto", async ({ page }) => {
  const db = service();
  const { data: original } = await db.from("products").select("id").eq("handle", handle).single();
  await openAdmin(page, adminEmail);
  await adminTab(page, "prodotti");
  await page.getByRole("button", { name: `modifica ${title}` }).first().click();
  await expect(titleInput(page)).toHaveValue(title);

  // prezzo e stock → shop
  await page.getByPlaceholder("30,00").fill("35,00");
  await page.getByLabel("pezzi M").fill("1");
  await page.getByRole("button", { name: "salva" }).click();
  await expect(page.getByText("salvato", { exact: true })).toBeVisible();
  await page.goto(`/product/${handle}`);
  await expect(page.getByText("35,00€")).toBeVisible();
  await page.getByRole("button", { name: /^M/ }).click();
  await expect(page.getByText("ne restano solo 1")).toBeVisible();

  // bozza → sparisce dallo shop, resta visibile in anteprima admin
  await page.goto("/admin");
  await adminTab(page, "prodotti");
  await page.getByRole("button", { name: `modifica ${title}` }).first().click();
  await expect(titleInput(page)).toHaveValue(title);
  await page.getByLabel("stato", { exact: true }).selectOption("draft");
  await page.getByRole("button", { name: "salva" }).click();
  await expect(page.getByText("salvato", { exact: true })).toBeVisible();
  await page.goto("/shop");
  await expect(page.locator(`a[href="/product/${handle}"]`)).toHaveCount(0);
  await page.goto(`/product/${handle}?anteprima=1`);
  await expect(page.getByText(/anteprima admin/)).toBeVisible();

  // duplica: bozza con stesse foto e giacenze azzerate
  await page.goto("/admin");
  await adminTab(page, "prodotti");
  await page.getByRole("button", { name: `modifica ${title}` }).first().click();
  await expect(titleInput(page)).toHaveValue(title);
  await page.getByRole("button", { name: "duplica" }).click();
  await expect(page.getByPlaceholder("es. maglietta bro devi assolutamente")).toHaveValue(`${title} (copia)`);
  await expect(page.getByLabel("pezzi M")).toHaveValue("0");
  await expect(page.getByTestId("photo-item")).toHaveCount(3);
  const { data: copy } = await db.from("products").select("id, status").eq("handle", `${handle}-copia`).single();
  expect(copy!.status).toBe("draft");

  // elimina la copia: i file restano perché li usa ancora l'originale
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "elimina" }).click();
  await expect(page.getByRole("button", { name: "aggiungi prodotto" })).toBeVisible();
  expect(await storageFiles(original!.id)).toHaveLength(6);

  // elimina l'originale: ora le foto spariscono dallo storage
  await page.getByRole("button", { name: `modifica ${title}` }).first().click();
  await expect(titleInput(page)).toHaveValue(title);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "elimina" }).click();
  await expect(page.getByRole("button", { name: "aggiungi prodotto" })).toBeVisible();
  await expect.poll(() => storageFiles(original!.id)).toHaveLength(0);
  const { data: gone } = await db.from("products").select("id").eq("id", original!.id);
  expect(gone).toHaveLength(0);
});
