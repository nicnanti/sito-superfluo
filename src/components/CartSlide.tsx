import { X, Loader2, Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import cartEmpty from "@/assets/cart-empty.jpg";
import cartFull from "@/assets/cart-full.jpg";
import { useCartStore } from "@/stores/cartStore";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useDiscount } from "@/hooks/useDiscount";
import { useShopSettings } from "@/hooks/useShopSettings";
import { orderTotals } from "@/lib/discount";

interface CartSlideProps {
  open: boolean;
  onClose: () => void;
}

const RANT_TEXT =
  "ma vaffanculo brutto taccagno pulcioso con tutti i soldi che spendi in terea/schedine/donnine/etc compratela una maglietta e non rompere le balle";

const CartSlide = ({ open, onClose }: CartSlideProps) => {
  const items = useCartStore((s) => s.items);
  const isLoading = useCartStore((s) => s.isLoading);
  const isSyncing = useCartStore((s) => s.isSyncing);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activePercent } = useDiscount();
  const settings = useShopSettings();
  const syncCart = useCartStore((s) => s.syncCart);

  const [showRant, setShowRant] = useState(false);
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);

  useEffect(() => {
    if (open) syncCart();
  }, [open, syncCart]);

  const totals = orderTotals(
    items.map((i) => ({ unitCents: Math.round(parseFloat(i.price.amount) * 100), quantity: i.quantity })),
    activePercent,
    settings
  );
  const subtotal = totals.subtotal / 100;
  const currency = items[0]?.price.currencyCode ?? "EUR";

  const handleRemove = (variantId: string) => {
    setPendingRemoveId(variantId);
    setShowRant(true);
    setTimeout(() => {
      setShowRant(false);
      removeItem(variantId);
      setPendingRemoveId(null);
    }, 10000);
  };

  const handleCheckout = () => {
    onClose();
    navigate(user ? "/checkout" : "/login?next=/checkout");
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-[60] bg-foreground/40 transition-opacity duration-300 ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
      />
      <div
        className={`fixed top-0 right-0 h-full w-full max-w-md z-[70] bg-background shadow-xl transform transition-transform duration-300 ease-in-out ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex flex-col h-full">
          <div className="flex items-center justify-between px-6 pt-10 pb-6 border-b border-foreground/10">
            <span className="text-sm md:text-base tracking-wide text-foreground uppercase">carrello</span>
            <button
              onClick={onClose}
              className="text-foreground hover:text-accent transition-colors"
              aria-label="Chiudi"
            >
              <X size={18} strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-6 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] scrollbar-none">
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-end h-full pb-8 gap-4">
                <p className="text-sm text-foreground text-center">il tuo carrello è ancora vuoto, compra qualcosa</p>
                <img src={cartEmpty} alt="" className="w-48 h-48 object-cover rounded" />
              </div>
            ) : (
              <div className="flex flex-col h-full">
                <div className="space-y-6 flex-1">
                  {items.map((item) => {
                    const optionLabel = item.selectedOptions.map((o) => o.value).join(" • ");
                    return (
                      <div key={item.variantId} className="flex gap-4">
                        <div className="w-20 h-20 bg-muted flex-shrink-0">
                          {item.product.image && (
                            <img src={item.product.image} alt={item.product.title} className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm text-foreground">{item.product.title}</p>
                          {optionLabel && (
                            <p className="text-xs text-foreground/50 mt-1">{optionLabel}</p>
                          )}
                          <div className="flex items-center gap-2 mt-2">
                            <button
                              onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                              disabled={isLoading}
                              className="w-5 h-5 flex items-center justify-center border border-foreground/20 hover:border-accent hover:text-accent disabled:opacity-30"
                              aria-label="meno"
                            >
                              <Minus size={10} strokeWidth={1.5} />
                            </button>
                            <span className="text-xs text-foreground w-6 text-center">{item.quantity}</span>
                            <button
                              onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                              disabled={isLoading}
                              className="w-5 h-5 flex items-center justify-center border border-foreground/20 hover:border-accent hover:text-accent disabled:opacity-30"
                              aria-label="più"
                            >
                              <Plus size={10} strokeWidth={1.5} />
                            </button>
                          </div>
                          <button
                            onClick={() => handleRemove(item.variantId)}
                            disabled={pendingRemoveId !== null}
                            className="text-xs text-foreground/40 hover:text-accent transition-colors mt-2 underline disabled:opacity-30"
                          >
                            rimuovi
                          </button>
                        </div>
                        <p className="text-sm text-foreground">
                          € {(parseFloat(item.price.amount) * item.quantity).toFixed(2).replace(".", ",")}
                        </p>
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-col items-center gap-3 pt-4 border-t border-foreground/10">
                  <p className="text-sm text-foreground text-center">bravo hai messo degli articoli nel carrello, ora acquistali</p>
                  <img src={cartFull} alt="" className="w-40 h-40 object-cover rounded" />
                </div>
              </div>
            )}
          </div>

          {items.length > 0 && (
            <div className="px-6 pb-8 pt-4 border-t border-foreground/10">
              <div className="flex justify-between mb-2">
                <span className="text-sm tracking-wide text-foreground">subtotale</span>
                <span className="text-sm text-foreground">
                  {currency === "EUR" ? "€" : currency} {subtotal.toFixed(2).replace(".", ",")}
                </span>
              </div>
              {activePercent > 0 && (
                <div className="flex justify-between mb-2 text-accent">
                  <span className="text-sm tracking-wide">sconto camicazze -{activePercent}%</span>
                  <span className="text-sm">− € {(totals.discount / 100).toFixed(2).replace(".", ",")}</span>
                </div>
              )}
              <div className="flex justify-between mb-2">
                <span className="text-sm tracking-wide text-foreground">spedizione</span>
                <span className="text-sm text-foreground">{totals.shipping === 0 ? "gratis" : `€ ${(totals.shipping / 100).toFixed(2).replace(".", ",")}`}</span>
              </div>
              {totals.shipping > 0 && settings.free_shipping_threshold_cents !== null && (
                <p className="text-xs text-foreground/50 mb-2">
                  spedizione gratis sopra € {(settings.free_shipping_threshold_cents / 100).toFixed(2).replace(".", ",")}
                </p>
              )}
              <div className="flex justify-between mb-6">
                <span className="text-sm tracking-wide text-foreground uppercase">totale</span>
                <span className="text-sm text-foreground">€ {(totals.total / 100).toFixed(2).replace(".", ",")}</span>
              </div>
              <button
                onClick={handleCheckout}
                disabled={isLoading || isSyncing}
                className="w-full py-3 text-sm tracking-wider uppercase bg-foreground text-background hover:bg-foreground/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isLoading || isSyncing ? <Loader2 size={14} className="animate-spin" /> : null}
                checkout
              </button>
            </div>
          )}
        </div>
      </div>

      {showRant && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 animate-fade-in pointer-events-none">
          <p className="text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-normal leading-tight text-center tracking-wide" style={{ color: "#e62600" }}>
            {RANT_TEXT}
          </p>
        </div>
      )}
    </>
  );
};

export default CartSlide;
