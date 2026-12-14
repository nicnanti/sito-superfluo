import { describe, expect, it } from "vitest";
import { discountedUnit, orderTotals, shippingCents, stockAfterSale, stockLabel } from "./pricing";

const SHIP = { shipping_flat_cents: 500, free_shipping_threshold_cents: 10000 };

describe("prezzi e sconto camicazze", () => {
  it("toglie il 10% da una maglietta da 30€", () => {
    expect(orderTotals([{ unitCents: 3000, quantity: 1 }], 10)).toEqual({ subtotal: 3000, discount: 300, shipping: 0, total: 2700 });
  });
  it("si applica a ogni articolo del carrello", () => {
    expect(orderTotals([{ unitCents: 3000, quantity: 2 }, { unitCents: 2500, quantity: 1 }], 10).total).toBe(7650);
  });
  it("senza sconto il totale non cambia", () => {
    expect(orderTotals([{ unitCents: 3000, quantity: 2 }], 0).total).toBe(6000);
  });
  it("arrotonda per unità come le righe inviate a Stripe", () => {
    expect(discountedUnit(2999, 10)).toBe(2699); // 2699,1 → 2699
    expect(discountedUnit(2995, 15)).toBe(2546); // 2545,75 → 2546
    const t = orderTotals([{ unitCents: 2995, quantity: 3 }], 15);
    expect(t.total).toBe(2546 * 3);
    expect(t.subtotal - t.discount).toBe(t.total);
  });
  it("limita la percentuale fra 0 e 100", () => {
    expect(discountedUnit(1000, -5)).toBe(1000);
    expect(discountedUnit(1000, 150)).toBe(0);
  });
});

describe("spedizione", () => {
  it("tariffa fissa sotto la soglia", () => {
    expect(shippingCents(3000, SHIP)).toBe(500);
  });
  it("gratis dalla soglia in su", () => {
    expect(shippingCents(10000, SHIP)).toBe(0);
    expect(shippingCents(12000, SHIP)).toBe(0);
  });
  it("la soglia si confronta con il totale già scontato", () => {
    // 2 × 55€ = 110€, con il 10% diventano 99€: sotto i 100€ → si paga la spedizione
    const t = orderTotals([{ unitCents: 5500, quantity: 2 }], 10, SHIP);
    expect(t).toEqual({ subtotal: 11000, discount: 1100, shipping: 500, total: 10400 });
  });
  it("senza soglia si paga sempre", () => {
    expect(shippingCents(999_999, { shipping_flat_cents: 700, free_shipping_threshold_cents: null })).toBe(700);
  });
  it("carrello vuoto o impostazioni mancanti: niente spedizione", () => {
    expect(shippingCents(0, SHIP)).toBe(0);
    expect(shippingCents(3000, null)).toBe(0);
  });
});

describe("stock", () => {
  it("scala lo stock venduto", () => {
    expect(stockAfterSale(5, 2)).toBe(3);
    expect(stockAfterSale(2, 2)).toBe(0);
  });
  it("non va mai sotto zero", () => {
    expect(stockAfterSale(1, 2)).toBeNull();
    expect(stockAfterSale(0, 1)).toBeNull();
  });
  it("etichette sold out e ultimi pezzi", () => {
    expect(stockLabel(0, 3)).toBe("sold out");
    expect(stockLabel(3, 3)).toBe("ultimi pezzi");
    expect(stockLabel(4, 3)).toBeNull();
  });
});
