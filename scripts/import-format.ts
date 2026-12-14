// Funzioni pure per scripts/import-products.ts (testate in import-format.test.ts).
export type ImportImage = { url: string; alt?: string | null };
export type ImportVariant = { size: string; sku?: string | null; stock?: number };
export type ImportProduct = {
  handle?: string; title: string; description?: string; status?: string;
  price?: number | string; price_cents?: number; compare_at?: number | string | null; compare_at_cents?: number | null;
  color?: string | null; material?: string | null; fit?: string | null; care?: string | null; size_guide?: string | null; weight_grams?: number | null;
  images?: (string | ImportImage)[]; variants?: ImportVariant[];
};

export const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

export const toCents = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};

const stripHtml = (html: string) =>
  html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, "\n\n").trim();

/** Parser CSV RFC 4180 (virgolette, virgole e a capo dentro i campi). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c !== "")) rows.push(row);
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), r[i] ?? ""])));
}

/** Converte le righe di un export Shopify (più righe per prodotto) in prodotti. */
export function fromShopifyCsv(rows: Record<string, string>[]): ImportProduct[] {
  const byHandle = new Map<string, ImportProduct & { _imgs: Map<string, { pos: number; alt: string }> }>();
  for (const r of rows) {
    const handle = r["Handle"];
    if (!handle) continue;
    let p = byHandle.get(handle);
    if (!p) {
      p = { handle, title: r["Title"] || handle, variants: [], _imgs: new Map() };
      byHandle.set(handle, p);
    }
    if (r["Title"]) p.title = r["Title"];
    if (r["Body (HTML)"]) p.description = stripHtml(r["Body (HTML)"]);
    if (r["Status"]) p.status = r["Status"].toLowerCase() === "active" ? "active" : "draft";
    if (r["Variant Price"] && p.price === undefined) p.price = r["Variant Price"];
    if (r["Variant Compare At Price"] && p.compare_at === undefined) p.compare_at = r["Variant Compare At Price"];
    if (r["Variant Grams"] && !p.weight_grams) p.weight_grams = Math.round(parseFloat(r["Variant Grams"])) || null;
    const size = r["Option1 Value"];
    if (size && size !== "Default Title" && !p.variants!.some((v) => v.size === size.toUpperCase())) {
      p.variants!.push({ size: size.toUpperCase(), sku: r["Variant SKU"] || null, stock: Math.max(0, parseInt(r["Variant Inventory Qty"] || "0") || 0) });
    }
    if (r["Image Src"] && !p._imgs.has(r["Image Src"])) {
      p._imgs.set(r["Image Src"], { pos: parseInt(r["Image Position"] || "0") || p._imgs.size + 1, alt: r["Image Alt Text"] || "" });
    }
  }
  return [...byHandle.values()].map(({ _imgs, ...p }) => ({
    ...p,
    images: [..._imgs.entries()].sort((a, b) => a[1].pos - b[1].pos).map(([url, { alt }]) => ({ url, alt: alt || null })),
  }));
}

