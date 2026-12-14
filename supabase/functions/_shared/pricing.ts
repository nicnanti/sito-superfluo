// Prezzi dell'ordine: unica sorgente di verità, usata dalla edge function create-checkout
// (autoritativa) e dal frontend (src/lib/discount.ts la riesporta solo per mostrare i totali).
// Nessun import Deno/npm: deve girare sia in Deno sia in Vite.

export type PricedLine = { unitCents: number; quantity: number };
export type ShippingSettings = { shipping_flat_cents: number; free_shipping_threshold_cents: number | null };
export type OrderTotals = { subtotal: number; discount: number; shipping: number; total: number };

/** Prezzo unitario scontato, arrotondato al centesimo. */
export function discountedUnit(unitCents: number, percent: number): number {
  const p = Math.min(Math.max(percent, 0), 100);
  return Math.round((unitCents * (100 - p)) / 100);
}

/** Spedizione: tariffa fissa, gratis se la merce (già scontata) raggiunge la soglia. Carrello vuoto = 0. */
export function shippingCents(merchandiseCents: number, settings: ShippingSettings | null): number {
  if (!settings || merchandiseCents <= 0) return 0;
  const threshold = settings.free_shipping_threshold_cents;
  if (threshold !== null && threshold !== undefined && merchandiseCents >= threshold) return 0;
  return Math.max(0, settings.shipping_flat_cents);
}

/** Totali: lo sconto si applica per unità (come le righe inviate a Stripe), la spedizione dopo lo sconto. */
export function orderTotals(lines: PricedLine[], percent: number, settings: ShippingSettings | null = null): OrderTotals {
  const subtotal = lines.reduce((s, l) => s + l.unitCents * l.quantity, 0);
  const merchandise = lines.reduce((s, l) => s + discountedUnit(l.unitCents, percent) * l.quantity, 0);
  const shipping = shippingCents(merchandise, settings);
  return { subtotal, discount: subtotal - merchandise, shipping, total: merchandise + shipping };
}

/** Stock disponibile dopo una vendita; null se non basta (lo stock non va mai sotto zero). */
export function stockAfterSale(stock: number, quantity: number): number | null {
  if (quantity <= 0) return stock;
  return stock - quantity >= 0 ? stock - quantity : null;
}

/** Stato scorte mostrato in shop e admin. */
export function stockLabel(stock: number, lowThreshold: number): "sold out" | "ultimi pezzi" | null {
  if (stock <= 0) return "sold out";
  if (stock <= lowThreshold) return "ultimi pezzi";
  return null;
}
