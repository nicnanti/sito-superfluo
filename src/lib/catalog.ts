import { supabase } from "@/integrations/supabase/client";

export const SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;

export interface CatalogImage { url: string; altText: string | null; thumbUrl: string | null; width: number | null; height: number | null }
export interface CatalogVariant {
  id: string;
  title: string;
  price: { amount: string; currencyCode: string };
  availableForSale: boolean;
  stock: number;
  selectedOptions: Array<{ name: string; value: string }>;
}
export interface CatalogProduct {
  id: string;
  title: string;
  description: string;
  handle: string;
  compareAtCents: number | null;
  color: string | null;
  material: string | null;
  fit: string | null;
  sizeGuide: string | null;
  care: string | null;
  status: string;
  labelNew: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  totalStock: number;
  priceRange: { minVariantPrice: { amount: string; currencyCode: string } };
  images: { edges: Array<{ node: CatalogImage }> };
  variants: { edges: Array<{ node: CatalogVariant }> };
}

const SELECT = "id, handle, title, description, status, price_cents, compare_at_cents, color, material, fit, size_guide, care, position, label_new, meta_title, meta_description, product_images(url, alt, position, thumb_url, width, height), product_variants(id, size, stock, position)";

type Row = {
  id: string; handle: string; title: string; description: string; price_cents: number; compare_at_cents: number | null;
  color: string | null; material: string | null; fit: string | null; size_guide: string | null; care: string | null;
  status: string; label_new: boolean; meta_title: string | null; meta_description: string | null;
  product_images: { url: string; alt: string | null; position: number; thumb_url: string | null; width: number | null; height: number | null }[];
  product_variants: { id: string; size: string; stock: number; position: number }[];
};

export const centsToAmount = (cents: number) => (cents / 100).toFixed(2);

function toProduct(r: Row): CatalogProduct {
  const price = { amount: centsToAmount(r.price_cents), currencyCode: "EUR" };
  return {
    id: r.id, title: r.title, description: r.description, handle: r.handle,
    compareAtCents: r.compare_at_cents, color: r.color, material: r.material, fit: r.fit, sizeGuide: r.size_guide, care: r.care,
    status: r.status, labelNew: r.label_new, metaTitle: r.meta_title, metaDescription: r.meta_description,
    totalStock: r.product_variants.reduce((s, v) => s + v.stock, 0),
    priceRange: { minVariantPrice: price },
    images: { edges: [...r.product_images].sort((a, b) => a.position - b.position).map((i) => ({ node: { url: i.url, altText: i.alt, thumbUrl: i.thumb_url, width: i.width, height: i.height } })) },
    variants: {
      edges: [...r.product_variants].sort((a, b) => a.position - b.position).map((v) => ({
        node: {
          id: v.id, title: v.size, price, stock: v.stock, availableForSale: v.stock > 0,
          selectedOptions: [{ name: "Taglia", value: v.size }],
        },
      })),
    },
  };
}

export async function fetchProducts(): Promise<{ node: CatalogProduct }[]> {
  const { data, error } = await supabase.from("products").select(SELECT).eq("status", "active").order("position").order("created_at");
  if (error) throw error;
  return (data as unknown as Row[]).map((r) => ({ node: toProduct(r) }));
}

/** Con preview=true non filtra per stato: l'RLS mostra bozze e archiviati solo a un admin sbloccato. */
export async function fetchProductByHandle(handle: string, preview = false): Promise<CatalogProduct | null> {
  let query = supabase.from("products").select(SELECT).eq("handle", handle);
  if (!preview) query = query.eq("status", "active");
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ? toProduct(data as unknown as Row) : null;
}

export const priceLabel = (amount: string | number) => `${Number(amount).toFixed(2).replace(".", ",")}€`;
