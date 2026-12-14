import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import ProductList, { type ListRow } from "./products/ProductList";
import ProductEditor, { loadProductDraft } from "./products/ProductEditor";
import { emptyDraft, type Draft } from "./products/product-form";

export default function AdminProducts() {
  const [rows, setRows] = useState<ListRow[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("products")
      .select("id, title, handle, status, price_cents, position, created_at, label_new, product_images(url, thumb_url, position), product_variants(size, stock, position)")
      .order("position").order("created_at");
    setRows((data as unknown as ListRow[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const open = async (id: string) => {
    const d = await loadProductDraft(id);
    if (d) setDraft(d);
  };

  if (draft) {
    return (
      <ProductEditor
        key={draft.id}
        initial={draft}
        onOpen={open}
        onClose={() => { setDraft(null); load(); }}
      />
    );
  }
  return <ProductList rows={rows} reload={load} onEdit={open} onNew={() => setDraft(emptyDraft(crypto.randomUUID()))} />;
}
