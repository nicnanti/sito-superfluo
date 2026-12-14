import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ShopSettings = {
  shipping_flat_cents: number;
  free_shipping_threshold_cents: number | null;
  low_stock_threshold: number;
  camicazze_discount_percent: number;
};

// Valori usati finché la riga non è caricata (gli stessi default della migrazione).
export const DEFAULT_SETTINGS: ShopSettings = {
  shipping_flat_cents: 500,
  free_shipping_threshold_cents: 10000,
  low_stock_threshold: 3,
  camicazze_discount_percent: 10,
};

export const SHOP_SETTINGS_KEY = ["shop-settings"] as const;

export async function fetchShopSettings(): Promise<ShopSettings> {
  const { data, error } = await supabase
    .from("settings")
    .select("shipping_flat_cents, free_shipping_threshold_cents, low_stock_threshold, camicazze_discount_percent")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return data ?? DEFAULT_SETTINGS;
}

/** Impostazioni del negozio (spedizione, soglie, sconto camicazze). Solo per mostrare: il server ricalcola. */
export function useShopSettings(): ShopSettings {
  const { data } = useQuery({ queryKey: SHOP_SETTINGS_KEY, queryFn: fetchShopSettings, staleTime: 5 * 60_000 });
  return data ?? DEFAULT_SETTINGS;
}
