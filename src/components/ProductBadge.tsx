import { stockLabel } from "@/lib/discount";

/** Etichetta prodotto: "sold out" e "ultimi pezzi" automatiche dallo stock, "nuovo" scelta dall'admin. */
export default function ProductBadge({ stock, labelNew, lowThreshold, className = "" }: { stock: number; labelNew: boolean; lowThreshold: number; className?: string }) {
  const auto = stockLabel(stock, lowThreshold);
  const text = auto ?? (labelNew ? "nuovo" : null);
  if (!text) return null;
  return (
    <span className={`text-[10px] tracking-widest uppercase px-2 py-0.5 ${auto === "sold out" ? "bg-foreground text-background" : "bg-accent text-background"} ${className}`}>
      {text}
    </span>
  );
}
