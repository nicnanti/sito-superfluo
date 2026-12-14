import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { useCartStore } from "@/stores/cartStore";

export function useCartSync() {
  const { user, loading } = useAuth();
  const attachUser = useCartStore((s) => s.attachUser);
  useEffect(() => {
    if (!loading) attachUser(user?.id ?? null);
  }, [user?.id, loading, attachUser]);
}
