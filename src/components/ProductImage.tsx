import { productSrcSet } from "@/lib/product-images";
import type { CatalogImage } from "@/lib/catalog";

/** Immagine prodotto leggera: miniatura via srcset, dimensioni intrinseche (niente layout shift), lazy di default. */
export default function ProductImage({ image, alt, sizes, className, eager = false }: {
  image: CatalogImage; alt: string; sizes: string; className?: string; eager?: boolean;
}) {
  return (
    <img
      src={image.thumbUrl && !eager ? image.thumbUrl : image.url}
      srcSet={productSrcSet({ url: image.url, thumb_url: image.thumbUrl, width: image.width })}
      sizes={sizes}
      width={image.width ?? 1000}
      height={image.height ?? 1000}
      alt={image.altText || alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={className}
    />
  );
}
