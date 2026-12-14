import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import TopBar from "@/components/TopBar";
import { fetchProducts, type CatalogProduct } from "@/lib/catalog";
import { Skeleton } from "@/components/ui/skeleton";
import ProductImage from "@/components/ProductImage";
import ProductBadge from "@/components/ProductBadge";
import { useShopSettings } from "@/hooks/useShopSettings";


const priceLabel = (amount: string, currency: string) => {
  const n = parseFloat(amount).toFixed(2).replace(".", ",");
  return currency === "EUR" ? `${n}€` : `${currency} ${n}`;
};

const Shop = () => {
  const [products, setProducts] = useState<{ node: CatalogProduct }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { low_stock_threshold } = useShopSettings();
  useEffect(() => { document.title = "shop · superfluo"; }, []);

  useEffect(() => {
    fetchProducts()
      .then((p) => setProducts(p))
      .catch((e) => {
        console.error(e);
        setError("errore nel caricamento dei prodotti");
        setProducts([]);
      });
  }, []);

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <TopBar />
      <header className="pt-10 pb-16 flex justify-center shrink-0">
        <Link to="/">
          <h1 className="text-3xl md:text-4xl tracking-tight font-normal text-foreground">
            superfluo
          </h1>
        </Link>
      </header>

      <main className="flex-1 overflow-y-auto min-h-0">
        <div className="w-full max-w-5xl mx-auto px-4">
          {products === null ? (
            <div className="grid grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className={`flex flex-col items-center px-6 py-8 ${
                    i % 2 === 0 ? "border-r border-foreground/10" : ""
                  } ${i < 2 ? "border-b border-foreground/10" : ""}`}
                >
                  <Skeleton className="w-full max-w-[280px] aspect-square mb-4" />
                  <Skeleton className="h-3 w-32 mb-2" />
                  <Skeleton className="h-3 w-16" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-sm text-foreground/60">
                {error ?? "nessun prodotto disponibile"}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2">
              {products.map((p, index) => {
                const product = p.node;
                const isLeftCol = index % 2 === 0;
                const row = Math.floor(index / 2);
                const totalRows = Math.ceil(products.length / 2);
                const img = product.images.edges[0]?.node;
                const imgHover = product.images.edges[1]?.node ?? img;
                const price = product.priceRange.minVariantPrice;

                return (
                  <Link
                    to={`/product/${product.handle}`}
                    key={product.id}
                    className={`group flex flex-col items-center px-6 py-8 ${
                      isLeftCol ? "md:border-r border-foreground/10" : ""
                    } ${row < totalRows - 1 ? "border-b border-foreground/10" : ""}`}
                  >
                    <div className="w-full max-w-[280px] aspect-square flex items-center justify-center mb-4 relative overflow-hidden bg-background">
                      {img && (
                        <>
                          <ProductImage image={img} alt={product.title} sizes="(min-width: 768px) 280px, 80vw" eager={index < 2}
                            className="max-w-full max-h-full w-full h-full object-contain absolute inset-0 m-auto transition-opacity duration-300 group-hover:opacity-0" />
                          {imgHover !== img && (
                            <ProductImage image={imgHover} alt={product.title} sizes="(min-width: 768px) 280px, 80vw"
                              className="max-w-full max-h-full w-full h-full object-cover absolute inset-0 m-auto transition-opacity duration-300 opacity-0 group-hover:opacity-100" />
                          )}
                        </>
                      )}
                      <ProductBadge stock={product.totalStock} labelNew={product.labelNew} lowThreshold={low_stock_threshold} className="absolute top-2 left-2" />
                    </div>
                    <p className="text-xs text-foreground text-center tracking-wide">
                      {product.title}
                    </p>
                    <p className="text-xs text-center mt-1" style={{ color: "#e42500" }}>
                      {priceLabel(price.amount, price.currencyCode)}
                    </p>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Shop;
