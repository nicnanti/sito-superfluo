import { Link, useParams, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import TopBar from "@/components/TopBar";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { fetchProductByHandle, type CatalogProduct } from "@/lib/catalog";
import { useCartStore } from "@/stores/cartStore";
import ProductImage from "@/components/ProductImage";
import ProductBadge from "@/components/ProductBadge";
import { useShopSettings } from "@/hooks/useShopSettings";
import { stockLabel } from "@/lib/discount";

function setMeta(name: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) { el = document.createElement("meta"); el.name = name; document.head.appendChild(el); }
  el.content = content;
}


const priceLabel = (amount: string, currency: string) => {
  const n = parseFloat(amount).toFixed(2).replace(".", ",");
  return currency === "EUR" ? `${n}€` : `${currency} ${n}`;
};

const Product = () => {
  const { id: handle } = useParams<{ id: string }>();
  const [search] = useSearchParams();
  const preview = search.has("anteprima");
  const { low_stock_threshold } = useShopSettings();
  const [product, setProduct] = useState<CatalogProduct | null | undefined>(undefined);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const { toast } = useToast();
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useCartStore((s) => s.openCart);
  const isLoading = useCartStore((s) => s.isLoading);

  useEffect(() => {
    if (!handle) return;
    fetchProductByHandle(handle, preview)
      .then((p) => {
        setProduct(p);
        if (p && p.variants.edges.length === 1) {
          setSelectedVariantId(p.variants.edges[0].node.id);
        }
      })
      .catch(() => setProduct(null));
  }, [handle, preview]);

  // SEO: meta title e description dal prodotto
  useEffect(() => {
    if (!product) return;
    document.title = product.metaTitle || `${product.title} · superfluo`;
    setMeta("description", product.metaDescription || product.description.replace(/\s+/g, " ").slice(0, 155));
    return () => { document.title = "superfluo"; };
  }, [product]);

  const selectedVariant = useMemo(() => {
    if (!product || !selectedVariantId) return null;
    return product.variants.edges.find((e) => e.node.id === selectedVariantId)?.node ?? null;
  }, [product, selectedVariantId]);

  const handleAddToCart = async () => {
    if (!product) return;
    if (!selectedVariant) {
      toast({ title: "seleziona una taglia", variant: "destructive" });
      return;
    }
    await addItem({
      product: {
        id: product.id,
        title: product.title,
        handle: product.handle,
        image: product.images.edges[0]?.node.thumbUrl ?? product.images.edges[0]?.node.url ?? null,
      },
      variantId: selectedVariant.id,
      variantTitle: selectedVariant.title,
      price: selectedVariant.price,
      quantity: 1,
      selectedOptions: selectedVariant.selectedOptions,
    });
    toast({ title: "aggiunto al carrello" });
    openCart();
  };

  if (product === undefined) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <Loader2 size={20} className="animate-spin text-foreground/50" />
      </div>
    );
  }

  if (product === null) {
    return (
      <div className="h-screen flex flex-col bg-background">
        <TopBar />
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-foreground/60">prodotto non trovato</p>
        </div>
      </div>
    );
  }

  const price = selectedVariant?.price ?? product.priceRange.minVariantPrice;
  const images = product.images.edges;

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {preview && product.status !== "active" && (
        <div className="bg-foreground text-background text-xs text-center py-1.5">anteprima admin · questo prodotto è {product.status === "draft" ? "in bozza" : "archiviato"} e non è visibile nello shop</div>
      )}
      <TopBar />
      <header className="pt-10 pb-8 flex justify-center shrink-0">
        <Link to="/">
          <h1 className="text-3xl md:text-4xl tracking-tight font-normal text-foreground">
            superfluo
          </h1>
        </Link>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 min-h-0">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 h-full">
          <div className="overflow-y-auto min-h-0 scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none]">
            <div className="flex flex-col gap-6 pt-8 md:pt-10">
              {images.length === 0 ? (
                <div className="w-3/4 mx-auto aspect-square bg-muted" />
              ) : (
                images.map((edge, i) => (
                  <div key={i} className="w-3/4 mx-auto aspect-square flex items-center justify-center bg-background">
                    <ProductImage image={edge.node} alt={`${product.title} - ${i + 1}`} eager={i === 0}
                      sizes="(min-width: 768px) 360px, 75vw" className="w-full h-full object-cover" />
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between p-8 md:p-12">
            <div>
              <ProductBadge stock={product.totalStock} labelNew={product.labelNew} lowThreshold={low_stock_threshold} className="inline-block mb-3" />
              <h2 className="text-lg md:text-xl font-normal text-foreground leading-snug mb-6">
                {product.title}
              </h2>

              {product.description && (
                <p className="text-sm text-foreground/70 leading-relaxed mb-8 whitespace-pre-line">
                  {product.description}
                </p>
              )}

              <p className="text-2xl md:text-3xl font-normal mb-8 text-accent">
                {priceLabel(price.amount, price.currencyCode)}
                {product.compareAtCents && product.compareAtCents > parseFloat(price.amount) * 100 && (
                  <span className="ml-3 text-base text-foreground/40 line-through">
                    {priceLabel((product.compareAtCents / 100).toFixed(2), "EUR")}
                  </span>
                )}
              </p>

              {(product.material || product.fit || product.color || product.care || product.sizeGuide) && (
                <dl className="text-xs text-foreground/70 mb-8 space-y-1">
                  {product.color && <div><dt className="inline uppercase tracking-wider text-foreground/40">colore </dt><dd className="inline">{product.color}</dd></div>}
                  {product.material && <div><dt className="inline uppercase tracking-wider text-foreground/40">materiale </dt><dd className="inline">{product.material}</dd></div>}
                  {product.fit && <div><dt className="inline uppercase tracking-wider text-foreground/40">vestibilità </dt><dd className="inline">{product.fit}</dd></div>}
                  {product.care && <div><dt className="inline uppercase tracking-wider text-foreground/40">lavaggio </dt><dd className="inline">{product.care}</dd></div>}
                  {product.sizeGuide && <div className="whitespace-pre-line pt-2">{product.sizeGuide}</div>}
                </dl>
              )}

              {product.variants.edges.length > 1 && (
                <div className="flex flex-wrap gap-3 mb-8">
                  {product.variants.edges.map((edge) => {
                    const v = edge.node;
                    const active = v.id === selectedVariantId;
                    return (
                      <button
                        key={v.id}
                        onClick={() => setSelectedVariantId(v.id)}
                        disabled={!v.availableForSale}
                        className={`px-4 h-10 text-xs uppercase tracking-wider border transition-colors ${
                          active
                            ? "bg-accent text-background border-accent"
                            : "bg-transparent text-foreground border-foreground/20 hover:border-accent hover:text-accent"
                        } ${!v.availableForSale ? "opacity-30 line-through cursor-not-allowed" : ""}`}
                      >
                        {v.title}
                        {v.availableForSale && stockLabel(v.stock, low_stock_threshold) === "ultimi pezzi" && <span className="sr-only"> (ultimi pezzi)</span>}
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedVariant && stockLabel(selectedVariant.stock, low_stock_threshold) === "ultimi pezzi" && (
                <p className="text-xs text-accent mb-3">ultimi pezzi: ne restano solo {selectedVariant.stock}</p>
              )}
              {product.totalStock === 0 && <p className="text-xs text-foreground/60 mb-3">sold out, tutte le taglie sono esaurite</p>}
              <button
                onClick={handleAddToCart}
                disabled={isLoading || (!!product.variants.edges.length && !selectedVariant)}
                className="w-full py-3 text-sm tracking-wider uppercase bg-foreground text-background hover:bg-foreground/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isLoading && <Loader2 size={14} className="animate-spin" />}
                aggiungi al carrello
              </button>

              <div className="mt-8 text-center">
                <Link
                  to="/shop"
                  className="text-sm text-foreground/50 hover:text-foreground transition-colors tracking-wide"
                >
                  altre magliette →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Product;
