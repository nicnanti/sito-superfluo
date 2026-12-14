import { describe, expect, it } from "vitest";
import { fitWithin, imagePaths, isHeic, productSrcSet, runWithConcurrency, validateImageFile } from "./product-images";

describe("foto prodotto", () => {
  it("accetta jpg, png, webp e heic fino a 15MB", () => {
    expect(validateImageFile({ name: "a.jpg", type: "image/jpeg", size: 1000 })).toBeNull();
    expect(validateImageFile({ name: "a.HEIC", type: "", size: 1000 })).toBeNull();
    expect(validateImageFile({ name: "a.webp", type: "image/webp", size: 15 * 1024 * 1024 })).toBeNull();
  });
  it("rifiuta formati sbagliati, file vuoti e oltre 15MB con un messaggio chiaro", () => {
    expect(validateImageFile({ name: "a.gif", type: "image/gif", size: 10 })).toMatch(/formato non supportato/);
    expect(validateImageFile({ name: "a.jpg", type: "image/jpeg", size: 16 * 1024 * 1024 })).toMatch(/troppo grande \(16\.0MB/);
    expect(validateImageFile({ name: "a.jpg", type: "image/jpeg", size: 0 })).toMatch(/vuoto/);
  });
  it("riconosce gli HEIC anche senza mime type", () => {
    expect(isHeic({ name: "IMG_1.heic", type: "" })).toBe(true);
    expect(isHeic({ name: "x.jpg", type: "image/heif" })).toBe(true);
    expect(isHeic({ name: "x.jpg", type: "image/jpeg" })).toBe(false);
  });
  it("ridimensiona al lato lungo mantenendo le proporzioni, senza ingrandire", () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3000, 4000, 2000)).toEqual({ width: 1500, height: 2000 });
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(0, 600, 2000)).toEqual({ width: 0, height: 0 });
  });
  it("percorsi products/<id>/<uuid>.webp", () => {
    expect(imagePaths("p1", "u1")).toEqual({ full: "products/p1/u1.webp", thumb: "products/p1/u1-thumb.webp" });
  });
  it("srcset solo se c'è la miniatura", () => {
    expect(productSrcSet({ url: "f.webp", thumb_url: "t.webp", width: 1800 })).toBe("t.webp 640w, f.webp 1800w");
    expect(productSrcSet({ url: "f.jpg" })).toBeUndefined();
  });
  it("limita i caricamenti in parallelo e raccoglie gli errori", async () => {
    let running = 0, peak = 0;
    const task = (fail: boolean) => async () => {
      running++; peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      if (fail) throw new Error("no");
      return 1;
    };
    const res = await runWithConcurrency([task(false), task(true), task(false), task(false), task(false)], 2);
    expect(peak).toBe(2);
    expect(res.map((r) => r.status)).toEqual(["fulfilled", "rejected", "fulfilled", "fulfilled", "fulfilled"]);
  });
});
