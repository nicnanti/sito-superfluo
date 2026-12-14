// Regole del form prodotto (pure, testate in product-form.test.ts).
import { SIZES } from "@/lib/catalog";

export type ProductStatus = "active" | "draft" | "archived";
export const STATUS_LABEL: Record<ProductStatus, string> = { active: "attivo", draft: "bozza", archived: "archiviato" };

export type DraftImage = {
  key: string;            // chiave stabile per React e dnd-kit
  id?: string;            // id della riga product_images, se già salvata
  url: string; thumb_url: string | null;
  storage_path: string | null; thumb_path: string | null;
  width: number | null; height: number | null;
  alt: string;
};
export type DraftVariant = { id?: string; size: string; sku: string; stock: number; enabled: boolean };
export type Draft = {
  id: string; isNew: boolean;
  handle: string; title: string; description: string; status: ProductStatus;
  price: string; compareAt: string;
  color: string; material: string; fit: string; care: string; sizeGuide: string; weight: string;
  metaTitle: string; metaDescription: string; labelNew: boolean;
  images: DraftImage[]; variants: DraftVariant[];
};
export type FieldErrors = Partial<Record<"title" | "price" | "compareAt" | "handle" | "variants" | "images" | "sku" | "weight", string>>;

export const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80).replace(/-$/, "");

/** "30", "30,5", "30.50" → centesimi; null se non è un numero. */
export function toCents(v: string): number | null {
  const s = v.trim().replace(/\s|€/g, "").replace(",", ".");
  if (!s || !/^\d+(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}
export const centsToInput = (c: number | null | undefined) => (c === null || c === undefined ? "" : (c / 100).toFixed(2).replace(".", ","));

export const effectiveHandle = (d: Pick<Draft, "handle" | "title">) => slug(d.handle || d.title);

/** SKU automatico: SUP-<3 lettere per parola, max 5 parole>-<TAGLIA>. "maglietta nera" → SUP-MAGNER-M. */
export function autoSku(handle: string, size: string): string {
  const base = slug(handle).split("-").filter(Boolean).slice(0, 5).map((w) => w.slice(0, 3)).join("").toUpperCase() || "PRODOTTO";
  return `SUP-${base}-${size.toUpperCase().replace(/[^A-Z0-9]/g, "")}`;
}

export function emptyDraft(id: string): Draft {
  return {
    id, isNew: true, handle: "", title: "", description: "", status: "draft", price: "", compareAt: "",
    color: "", material: "100% cotone", fit: "regular", care: "lavare a 30°, non usare asciugatrice", sizeGuide: "", weight: "",
    metaTitle: "", metaDescription: "", labelNew: true, images: [],
    variants: SIZES.map((s) => ({ size: s, sku: "", stock: 0, enabled: ["S", "M", "L", "XL"].includes(s) })),
  };
}

/** Validazione campo per campo. `handleTaken` arriva dal controllo in tempo reale sul database. */
export function validateDraft(d: Draft, handleTaken = false): FieldErrors {
  const e: FieldErrors = {};
  if (!d.title.trim()) e.title = "serve un titolo";
  else if (d.title.trim().length > 120) e.title = "massimo 120 caratteri";

  const price = toCents(d.price);
  if (price === null) e.price = "inserisci un prezzo, es. 30,00";
  else if (price < 50) e.price = "il prezzo minimo è 0,50€";

  if (d.compareAt.trim()) {
    const compare = toCents(d.compareAt);
    if (compare === null) e.compareAt = "prezzo barrato non valido";
    else if (price !== null && compare <= price) e.compareAt = "deve essere maggiore del prezzo";
  }

  const handle = effectiveHandle(d);
  if (!handle) e.handle = "indirizzo pagina non valido";
  else if (handleTaken) e.handle = "questo indirizzo è già usato da un altro prodotto";

  const enabled = d.variants.filter((v) => v.enabled);
  const sizes = enabled.map((v) => v.size.toUpperCase());
  if (new Set(sizes).size !== sizes.length) e.variants = "la stessa taglia compare due volte";
  if (enabled.some((v) => !Number.isInteger(v.stock) || v.stock < 0)) e.variants = "le giacenze devono essere numeri interi da 0 in su";
  const skus = enabled.map((v) => v.sku.trim().toLowerCase()).filter(Boolean);
  if (new Set(skus).size !== skus.length) e.sku = "due taglie hanno lo stesso SKU";

  if (d.weight.trim() && !/^\d+$/.test(d.weight.trim())) e.weight = "peso in grammi, solo numeri";

  if (d.status === "active") {
    if (!enabled.length) e.variants = e.variants ?? "per pubblicare serve almeno una taglia";
    if (!d.images.length) e.images = "per pubblicare serve almeno una foto";
  }
  return e;
}

/** Payload per la RPC admin_save_product (il server rivalida tutto). */
export function toPayload(d: Draft) {
  return {
    id: d.id,
    handle: effectiveHandle(d),
    title: d.title.trim(),
    description: d.description,
    status: d.status,
    price_cents: toCents(d.price),
    compare_at_cents: d.compareAt.trim() ? toCents(d.compareAt) : null,
    color: d.color, material: d.material, fit: d.fit, care: d.care, size_guide: d.sizeGuide,
    weight_grams: d.weight.trim() ? parseInt(d.weight, 10) : null,
    meta_title: d.metaTitle, meta_description: d.metaDescription, label_new: d.labelNew,
    images: d.images.map((i) => ({
      id: i.id, url: i.url, thumb_url: i.thumb_url, storage_path: i.storage_path, thumb_path: i.thumb_path,
      width: i.width, height: i.height, alt: i.alt.trim() || d.title.trim(),
    })),
    variants: d.variants.filter((v) => v.enabled).map((v) => ({ id: v.id, size: v.size.trim().toUpperCase(), sku: v.sku.trim(), stock: v.stock })),
  };
}

/** Anteprima Google: titolo ~60 caratteri, descrizione ~155. */
export function seoPreview(d: Draft, siteName = "superfluo") {
  const title = (d.metaTitle.trim() || `${d.title.trim() || "nuovo prodotto"} · ${siteName}`);
  const plain = d.description.replace(/\s+/g, " ").trim();
  const description = d.metaDescription.trim() || plain;
  const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  return { title: cut(title, 60), description: cut(description, 155), path: `/product/${effectiveHandle(d) || "nome-maglietta"}` };
}

/** Riordino di un array (usato da frecce e drag & drop). */
export function move<T>(arr: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= arr.length || to >= arr.length) return arr;
  const copy = [...arr];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}
