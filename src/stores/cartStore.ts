import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { supabase } from "@/integrations/supabase/client";

export interface CartItem {
  product: { id: string; title: string; handle: string; image: string | null };
  variantId: string;
  variantTitle: string;
  price: { amount: string; currencyCode: string };
  quantity: number;
  selectedOptions: Array<{ name: string; value: string }>;
}

interface CartStore {
  items: CartItem[];
  userId: string | null;
  isLoading: boolean;
  isSyncing: boolean;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: CartItem) => Promise<void>;
  updateQuantity: (variantId: string, quantity: number) => Promise<void>;
  removeItem: (variantId: string) => Promise<void>;
  clearCart: () => void;
  syncCart: () => Promise<void>;
  attachUser: (userId: string | null) => Promise<void>;
  totalItems: () => number;
}

const ROW_SELECT = "variant_id, quantity, product_variants(id, size, products(id, title, handle, price_cents, status, product_images(url, thumb_url, position)))";

type RemoteRow = {
  variant_id: string; quantity: number;
  product_variants: { id: string; size: string; products: { id: string; title: string; handle: string; price_cents: number; status: string; product_images: { url: string; thumb_url: string | null; position: number }[] | null } | null } | null;
};

async function loadRemote(userId: string): Promise<CartItem[]> {
  const { data } = await supabase.from("cart_items").select(ROW_SELECT).eq("user_id", userId);
  return (data ?? [])
    .map((r: RemoteRow) => {
      const v = r.product_variants, p = v?.products;
      if (!p || p.status !== "active") return null;
      const first = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
      const img = first?.thumb_url ?? first?.url ?? null;
      return {
        product: { id: p.id, title: p.title, handle: p.handle, image: img },
        variantId: v.id, variantTitle: v.size,
        price: { amount: (p.price_cents / 100).toFixed(2), currencyCode: "EUR" },
        quantity: r.quantity, selectedOptions: [{ name: "Taglia", value: v.size }],
      } as CartItem;
    })
    .filter(Boolean) as CartItem[];
}

async function writeRemote(userId: string | null, variantId: string, quantity: number) {
  if (!userId) return;
  if (quantity <= 0) await supabase.from("cart_items").delete().eq("user_id", userId).eq("variant_id", variantId);
  else await supabase.from("cart_items").upsert({ user_id: userId, variant_id: variantId, quantity, updated_at: new Date().toISOString() });
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      userId: null,
      isLoading: false,
      isSyncing: false,
      isOpen: false,
      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),
      addItem: async (item) => {
        const existing = get().items.find((i) => i.variantId === item.variantId);
        const quantity = (existing?.quantity ?? 0) + item.quantity;
        set({
          items: existing
            ? get().items.map((i) => (i.variantId === item.variantId ? { ...i, quantity } : i))
            : [...get().items, item],
          isLoading: true,
        });
        await writeRemote(get().userId, item.variantId, quantity);
        set({ isLoading: false });
      },
      updateQuantity: async (variantId, quantity) => {
        if (quantity <= 0) return get().removeItem(variantId);
        set({ items: get().items.map((i) => (i.variantId === variantId ? { ...i, quantity } : i)) });
        await writeRemote(get().userId, variantId, quantity);
      },
      removeItem: async (variantId) => {
        set({ items: get().items.filter((i) => i.variantId !== variantId) });
        await writeRemote(get().userId, variantId, 0);
      },
      clearCart: () => set({ items: [] }),
      syncCart: async () => {
        const { userId } = get();
        if (!userId) return;
        set({ isSyncing: true });
        try { set({ items: await loadRemote(userId) }); } finally { set({ isSyncing: false }); }
      },
      attachUser: async (userId) => {
        const previous = get().userId;
        if (previous === userId) return;
        if (!userId) { set({ userId: null, items: [] }); return; }
        // Merge guest cart into the account cart on sign-in.
        const guest = previous ? [] : get().items;
        set({ userId, isSyncing: true });
        try {
          const remote = await loadRemote(userId);
          for (const g of guest) {
            const r = remote.find((x) => x.variantId === g.variantId);
            const q = Math.max(r?.quantity ?? 0, g.quantity);
            await writeRemote(userId, g.variantId, q);
          }
          set({ items: await loadRemote(userId) });
        } finally { set({ isSyncing: false }); }
      },
      totalItems: () => get().items.reduce((s, i) => s + i.quantity, 0),
    }),
    {
      name: "superfluo-cart-v2",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ items: s.items, userId: s.userId }),
    }
  )
);
