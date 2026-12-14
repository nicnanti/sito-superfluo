/**
 * Importa prodotti, varianti e foto nel database da un export JSON o CSV.
 *
 * Uso:
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=sb_secret_... \
 *     npx vite-node scripts/import-products.ts prodotti.json [--dry-run] [--status=draft]
 *
 * Formati accettati:
 *   - JSON: array di { handle?, title, description?, price (euro) | price_cents, compare_at? | compare_at_cents?,
 *           status?, color?, material?, fit?, care?, size_guide?, weight_grams?,
 *           images: string[] | { url, alt? }[], variants: { size, sku?, stock? }[] }
 *   - CSV export di Shopify (colonne Handle, Title, Body (HTML), Status, Option1 Value, Variant SKU,
 *     Variant Inventory Qty, Variant Price, Variant Compare At Price, Image Src, Image Position, Image Alt Text).
 *
 * Le foto vengono riscaricate e ricaricate nel bucket product-images (products/<id>/<uuid>.<ext>).
 * Usa la secret key (service role): non eseguirlo mai nel browser. Se un handle esiste già il prodotto viene saltato.
 */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { fromShopifyCsv, parseCsv, slug, toCents, type ImportProduct } from "./import-format";

const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif" };

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const dryRun = args.includes("--dry-run");
  const forcedStatus = args.find((a) => a.startsWith("--status="))?.split("=")[1];
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!file) throw new Error("indica il file: npx vite-node scripts/import-products.ts prodotti.json|csv");
  if (!url || !key) throw new Error("servono SUPABASE_URL e SUPABASE_SECRET_KEY");

  const raw = readFileSync(file, "utf8");
  const products: ImportProduct[] = file.toLowerCase().endsWith(".csv") ? fromShopifyCsv(parseCsv(raw)) : JSON.parse(raw);
  const db = createClient(url, key, { auth: { persistSession: false } });
  console.log(`${products.length} prodotti da importare${dryRun ? " (dry run)" : ""}`);

  const { data: last } = await db.from("products").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  let position = (last?.position ?? -1) + 1;
  let ok = 0, skipped = 0, failed = 0;

  for (const p of products) {
    const handle = slug(p.handle || p.title);
    const price = p.price_cents ?? toCents(p.price);
    const label = `${p.title} (${handle})`;
    try {
      if (!handle || !p.title) throw new Error("titolo mancante");
      if (price === null || price < 50) throw new Error("prezzo mancante o sotto 0,50€");
      const { data: existing } = await db.from("products").select("id").eq("handle", handle).maybeSingle();
      if (existing) { console.log(`↷ salto ${label}: handle già presente`); skipped++; continue; }
      if (dryRun) { console.log(`✓ ${label}: ${p.variants?.length ?? 0} taglie, ${p.images?.length ?? 0} foto`); ok++; continue; }

      const compare = p.compare_at_cents ?? toCents(p.compare_at ?? null);
      const { data: row, error } = await db.from("products").insert({
        handle, title: p.title.trim(), description: p.description ?? "", status: forcedStatus ?? (p.status === "active" ? "active" : "draft"),
        price_cents: price, compare_at_cents: compare && compare > price ? compare : null,
        color: p.color ?? null, material: p.material ?? null, fit: p.fit ?? null, care: p.care ?? null,
        size_guide: p.size_guide ?? null, weight_grams: p.weight_grams ?? null, position: position++,
      }).select("id").single();
      if (error || !row) throw error ?? new Error("insert prodotto");

      const variants = (p.variants ?? []).map((v, i) => ({ product_id: row.id, size: v.size.trim().toUpperCase(), sku: v.sku || null, stock: Math.max(0, v.stock ?? 0), position: i }));
      if (variants.length) {
        const { error: ve } = await db.from("product_variants").insert(variants);
        if (ve) throw ve;
      }

      const images: { product_id: string; url: string; alt: string; position: number }[] = [];
      for (const [i, img] of (p.images ?? []).entries()) {
        const src = typeof img === "string" ? { url: img } : img;
        try {
          const res = await fetch(src.url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const type = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0];
          const ext = EXT[type];
          if (!ext) throw new Error(`formato non supportato: ${type}`);
          const path = `products/${row.id}/${randomUUID()}.${ext}`;
          const { error: ue } = await db.storage.from("product-images").upload(path, await res.arrayBuffer(), { contentType: type, cacheControl: "31536000" });
          if (ue) throw ue;
          images.push({ product_id: row.id, url: db.storage.from("product-images").getPublicUrl(path).data.publicUrl, alt: src.alt || p.title, position: i });
        } catch (e) {
          console.warn(`  ! foto ${src.url} non importata: ${e instanceof Error ? e.message : e}`);
        }
      }
      if (images.length) {
        const { error: ie } = await db.from("product_images").insert(images);
        if (ie) throw ie;
      }
      console.log(`✓ ${label}: ${variants.length} taglie, ${images.length} foto`);
      ok++;
    } catch (e) {
      console.error(`✗ ${label}: ${e instanceof Error ? e.message : JSON.stringify(e)}`);
      failed++;
    }
  }
  console.log(`\nfatto: ${ok} importati, ${skipped} saltati, ${failed} falliti`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
