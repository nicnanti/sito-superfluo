import { describe, expect, it } from "vitest";
import { fromShopifyCsv, parseCsv, slug, toCents } from "./import-format";

describe("import-format", () => {
  it("converte prezzi in centesimi con virgola o punto", () => {
    expect(toCents("29,90")).toBe(2990);
    expect(toCents(35)).toBe(3500);
    expect(toCents("")).toBeNull();
    expect(toCents("abc")).toBeNull();
  });

  it("genera handle puliti", () => {
    expect(slug("Maglietta Però Bella!")).toBe("maglietta-pero-bella");
  });

  it("legge CSV con virgolette, virgole e a capo nei campi", () => {
    const rows = parseCsv('a,b\n"x, y","riga1\nriga2"\r\n"con ""virgolette""",z\n');
    expect(rows).toEqual([{ a: "x, y", b: "riga1\nriga2" }, { a: 'con "virgolette"', b: "z" }]);
  });

  it("raggruppa un export Shopify per handle con taglie e foto ordinate", () => {
    const csv = [
      "Handle,Title,Body (HTML),Status,Option1 Value,Variant SKU,Variant Inventory Qty,Variant Price,Variant Compare At Price,Image Src,Image Position,Image Alt Text",
      'tee,Tee,"<p>ciao<br>mondo</p>",active,S,T-S,2,30.00,40.00,https://x/2.jpg,2,',
      "tee,,,,M,T-M,0,30.00,,https://x/1.jpg,1,fronte",
      "tee,,,,L,T-L,5,30.00,,,,",
    ].join("\n");
    const [p] = fromShopifyCsv(parseCsv(csv));
    expect(p.title).toBe("Tee");
    expect(p.description).toBe("ciao\nmondo");
    expect(p.status).toBe("active");
    expect(p.price).toBe("30.00");
    expect(p.variants).toEqual([
      { size: "S", sku: "T-S", stock: 2 },
      { size: "M", sku: "T-M", stock: 0 },
      { size: "L", sku: "T-L", stock: 5 },
    ]);
    expect(p.images).toEqual([{ url: "https://x/1.jpg", alt: "fronte" }, { url: "https://x/2.jpg", alt: null }]);
  });
});
