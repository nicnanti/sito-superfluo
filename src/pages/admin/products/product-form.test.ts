import { describe, expect, it } from "vitest";
import { autoSku, emptyDraft, move, seoPreview, slug, toCents, toPayload, validateDraft, type Draft } from "./product-form";

const img = { key: "k", url: "u", thumb_url: null, storage_path: null, thumb_path: null, width: null, height: null, alt: "" };
const draft = (patch: Partial<Draft> = {}): Draft => ({ ...emptyDraft("00000000-0000-4000-8000-000000000001"), title: "Bro Tee", price: "30,00", ...patch });

describe("form prodotto", () => {
  it("prezzi in centesimi", () => {
    expect(toCents("30")).toBe(3000);
    expect(toCents("30,5")).toBe(3050);
    expect(toCents("30.99 €")).toBe(3099);
    expect(toCents("30,999")).toBeNull();
    expect(toCents("abc")).toBeNull();
  });
  it("handle e sku", () => {
    expect(slug("Maglietta Però!! Bella")).toBe("maglietta-pero-bella");
    expect(autoSku("bro-devi-assolutamente", "xl")).toBe("SUP-BRODEVASS-XL");
    expect(autoSku("maglietta-nera", "M")).not.toBe(autoSku("maglietta-bianca", "M"));
    expect(autoSku("", "3XL")).toBe("SUP-PRODOTTO-3XL");
  });
  it("valida titolo e prezzo minimo", () => {
    expect(validateDraft(draft({ title: " " })).title).toBe("serve un titolo");
    expect(validateDraft(draft({ price: "0,49" })).price).toBe("il prezzo minimo è 0,50€");
    expect(validateDraft(draft({ price: "" })).price).toMatch(/inserisci/);
  });
  it("il prezzo barrato deve superare il prezzo", () => {
    expect(validateDraft(draft({ compareAt: "30" })).compareAt).toBe("deve essere maggiore del prezzo");
    expect(validateDraft(draft({ compareAt: "40" })).compareAt).toBeUndefined();
  });
  it("handle già preso", () => {
    expect(validateDraft(draft(), true).handle).toMatch(/già usato/);
  });
  it("sku duplicati e taglie doppie", () => {
    const d = draft();
    d.variants = [{ size: "M", sku: "A", stock: 1, enabled: true }, { size: "L", sku: "a", stock: 1, enabled: true }];
    expect(validateDraft(d).sku).toMatch(/stesso SKU/);
    d.variants = [{ size: "M", sku: "", stock: 1, enabled: true }, { size: "m", sku: "", stock: 1, enabled: true }];
    expect(validateDraft(d).variants).toMatch(/due volte/);
  });
  it("per pubblicare servono una taglia e una foto; una bozza no", () => {
    const d = draft({ status: "active", variants: [] });
    expect(validateDraft(d).variants).toMatch(/almeno una taglia/);
    expect(validateDraft(d).images).toMatch(/almeno una foto/);
    expect(validateDraft(draft({ status: "draft", variants: [] }))).toEqual({});
    expect(validateDraft(draft({ status: "active", images: [img] }))).toEqual({});
  });
  it("payload: solo taglie attive, alt di default = titolo", () => {
    const p = toPayload(draft({ images: [img], compareAt: "" }));
    expect(p.handle).toBe("bro-tee");
    expect(p.price_cents).toBe(3000);
    expect(p.compare_at_cents).toBeNull();
    expect(p.variants.map((v) => v.size)).toEqual(["S", "M", "L", "XL"]);
    expect(p.images[0].alt).toBe("Bro Tee");
  });
  it("anteprima google tronca titolo e descrizione", () => {
    const s = seoPreview(draft({ description: "x".repeat(300) }));
    expect(s.title).toBe("Bro Tee · superfluo");
    expect(s.description.length).toBe(155);
    expect(s.path).toBe("/product/bro-tee");
  });
  it("move riordina senza mutare", () => {
    const a = [1, 2, 3];
    expect(move(a, 0, 2)).toEqual([2, 3, 1]);
    expect(a).toEqual([1, 2, 3]);
    expect(move(a, 0, 5)).toBe(a);
  });
});
