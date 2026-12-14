import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";

export type Discount = { percent: number; won_at: string; used_at: string | null };
export const PENDING_DISCOUNT_KEY = "superfluo-camicazze-pending";
const EVENT = "superfluo-discount-changed";

export async function claimDiscount() {
  const { data, error } = await supabase.rpc("claim_camicazze_discount");
  if (!error) {
    localStorage.removeItem(PENDING_DISCOUNT_KEY);
    window.dispatchEvent(new Event(EVENT));
  }
  return { data: data as Discount | null, error };
}

export function useDiscount() {
  const { user } = useAuth();
  const [discount, setDiscount] = useState<Discount | null>(null);
  const load = useCallback(async () => {
    if (!user) { setDiscount(null); return; }
    const { data } = await supabase.from("discounts").select("percent, won_at, used_at").eq("user_id", user.id).maybeSingle();
    setDiscount(data as Discount | null);
  }, [user]);
  useEffect(() => {
    load();
    window.addEventListener(EVENT, load);
    return () => window.removeEventListener(EVENT, load);
  }, [load]);
  const active = discount && !discount.used_at ? discount.percent : 0;
  return { discount, activePercent: active, reload: load };
}
