import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, ExternalLink, Loader2, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { SIZES } from "@/lib/catalog";
import { Card, Label, inputCls } from "../admin-ui";
import { confirmLeave, setAdminDirty } from "../unsaved";
import PhotoManager from "./PhotoManager";
import {
  autoSku, centsToInput, effectiveHandle, seoPreview, slug, STATUS_LABEL, toPayload, validateDraft,
  type Draft, type DraftImage, type FieldErrors, type ProductStatus,
} from "./product-form";

type SavedProduct = {
  id: string; handle: string; title: string; description: string; status: string; price_cents: number; compare_at_cents: number | null;
  color: string | null; material: string | null; fit: string | null; care: string | null; size_guide: string | null; weight_grams: number | null;
  meta_title: string | null; meta_description: string | null; label_new: boolean;
  images: { id: string; url: string; alt: string | null; thumb_url: string | null; storage_path: string | null; thumb_path: string | null; width: number | null; height: number | null }[];
  variants: { id: string; size: string; sku: string | null; stock: number }[];
};

/** Riga del database → draft dell'editor. */
export function draftFromProduct(p: SavedProduct): Draft {
  const vs = p.variants;
  const known = SIZES.map((s) => {
    const v = vs.find((x) => x.size === s);
    return v ? { id: v.id, size: s, sku: v.sku ?? "", stock: v.stock, enabled: true } : { size: s, sku: "", stock: 0, enabled: false };
  });
  const extra = vs.filter((v) => !(SIZES as readonly string[]).includes(v.size)).map((v) => ({ id: v.id, size: v.size, sku: v.sku ?? "", stock: v.stock, enabled: true }));
  return {
    id: p.id, isNew: false, handle: p.handle, title: p.title, description: p.description, status: p.status as ProductStatus,
    price: centsToInput(p.price_cents), compareAt: centsToInput(p.compare_at_cents),
    color: p.color ?? "", material: p.material ?? "", fit: p.fit ?? "", care: p.care ?? "", sizeGuide: p.size_guide ?? "",
    weight: p.weight_grams ? String(p.weight_grams) : "", metaTitle: p.meta_title ?? "", metaDescription: p.meta_description ?? "", labelNew: p.label_new,
    images: p.images.map<DraftImage>((i) => ({ key: i.id, id: i.id, url: i.url, thumb_url: i.thumb_url, storage_path: i.storage_path, thumb_path: i.thumb_path, width: i.width, height: i.height, alt: i.alt ?? "" })),
    variants: [...known, ...extra],
  };
}

export async function loadProductDraft(id: string): Promise<Draft | null> {
  const { data } = await supabase.from("products")
    .select("*, images:product_images(id, url, alt, thumb_url, storage_path, thumb_path, width, height, position), variants:product_variants(id, size, sku, stock, position)")
    .eq("id", id).order("position", { referencedTable: "product_images" }).order("position", { referencedTable: "product_variants" }).maybeSingle();
  return data ? draftFromProduct(data as unknown as SavedProduct) : null;
}

/** Cancella dallo Storage i file che il database non usa più. */
export async function removeStorageFiles(paths: string[] | null | undefined) {
  if (paths?.length) await supabase.storage.from("product-images").remove(paths);
}

const snapshot = (d: Draft) => JSON.stringify({ ...d, isNew: undefined });

export default function ProductEditor({ initial, onClose, onOpen }: { initial: Draft; onClose: (changed: boolean) => void; onOpen: (id: string) => void }) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [saved, setSaved] = useState(snapshot(initial));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [notice, setNotice] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [handleTaken, setHandleTaken] = useState(false);
  const [newSize, setNewSize] = useState("");
  const [bulkStock, setBulkStock] = useState("");
  const changedRef = useRef(false);

  const dirty = snapshot(draft) !== saved;
  useEffect(() => { setAdminDirty(dirty); }, [dirty]);
  useEffect(() => () => setAdminDirty(false), []);

  const errors: FieldErrors = useMemo(() => validateDraft(draft, handleTaken), [draft, handleTaken]);
  const visibleErrors = showErrors ? errors : { handle: errors.handle, compareAt: errors.compareAt, sku: errors.sku };
  const hasErrors = Object.keys(errors).length > 0;

  // Handle unico, verificato in tempo reale (con un piccolo ritardo mentre si scrive)
  const handle = effectiveHandle(draft);
  useEffect(() => {
    if (!handle) { setHandleTaken(false); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.from("products").select("id").eq("handle", handle).neq("id", draft.id).limit(1);
      setHandleTaken(!!data?.length);
    }, 350);
    return () => clearTimeout(t);
  }, [handle, draft.id]);

  const up = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setVariant = (i: number, patch: Partial<Draft["variants"][number]>) =>
    setDraft((d) => ({ ...d, variants: d.variants.map((v, k) => (k === i ? { ...v, ...patch } : v)) }));
  const setImages = useCallback((fn: (imgs: DraftImage[]) => DraftImage[]) => setDraft((d) => ({ ...d, images: fn(d.images) })), []);

  const save = useCallback(async () => {
    setServerError(""); setNotice(""); setShowErrors(true);
    if (hasErrors || uploading || saving) return;
    setSaving(true);
    const { data, error } = await supabase.rpc("admin_save_product", { payload: toPayload(draft) });
    setSaving(false);
    if (error) { setServerError(error.message); return; }
    const res = data as unknown as { product: SavedProduct; removed_paths: string[] };
    await removeStorageFiles(res.removed_paths);
    const next = draftFromProduct(res.product);
    setDraft(next); setSaved(snapshot(next)); setShowErrors(false);
    changedRef.current = true;
    setNotice("salvato");
  }, [draft, hasErrors, uploading, saving]);

  // ⌘S / Ctrl+S
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  const close = () => { if (confirmLeave()) onClose(changedRef.current); };

  const remove = async () => {
    if (draft.isNew) { setAdminDirty(false); onClose(false); return; }
    if (!confirm(`eliminare definitivamente "${draft.title}"? le foto verranno cancellate.`)) return;
    const { data, error } = await supabase.rpc("admin_delete_products", { ids: [draft.id] });
    if (error) { setServerError(error.message); return; }
    await removeStorageFiles(data as string[]);
    setAdminDirty(false);
    onClose(true);
  };

  const duplicate = async () => {
    if (dirty && !confirm("le modifiche non salvate non verranno copiate. continuare?")) return;
    const { data, error } = await supabase.rpc("admin_duplicate_product", { src: draft.id });
    if (error) { setServerError(error.message); return; }
    setAdminDirty(false);
    onOpen(data as string);
  };

  const preview = () => window.open(`/product/${handle}?anteprima=1`, "_blank", "noopener");

  // Genera gli SKU mancanti evitando quelli già usati da altri prodotti (suffisso -2, -3…)
  const fillSkus = async () => {
    const base = draft.variants.map((v) => (v.enabled && !v.sku.trim() ? autoSku(effectiveHandle(draft), v.size) : null));
    const wanted = base.filter((s): s is string => !!s);
    if (!wanted.length) return;
    const own = draft.variants.map((v) => v.id).filter((id): id is string => !!id);
    const { data } = await supabase.from("product_variants").select("id, sku").ilike("sku", `${wanted[0].replace(/-[^-]+$/, "")}%`);
    const taken = new Set((data ?? []).filter((r) => !own.includes(r.id)).map((r) => (r.sku ?? "").toLowerCase()));
    draft.variants.forEach((v) => v.sku.trim() && taken.add(v.sku.trim().toLowerCase()));
    const unique = (sku: string) => {
      let candidate = sku, n = 1;
      while (taken.has(candidate.toLowerCase())) candidate = `${sku}-${++n}`;
      taken.add(candidate.toLowerCase());
      return candidate;
    };
    setDraft((d) => ({ ...d, variants: d.variants.map((v, i) => (base[i] ? { ...v, sku: unique(base[i]!) } : v)) }));
  };
  const applyBulkStock = () => {
    const n = parseInt(bulkStock, 10);
    if (!Number.isInteger(n) || n < 0) return;
    setDraft((d) => ({ ...d, variants: d.variants.map((v) => (v.enabled ? { ...v, stock: n } : v)) }));
    setBulkStock("");
  };
  const addSize = () => {
    const s = newSize.trim().toUpperCase();
    if (!s || draft.variants.some((v) => v.size === s)) return;
    up("variants", [...draft.variants, { size: s, sku: "", stock: 0, enabled: true }]);
    setNewSize("");
  };

  const seo = seoPreview(draft);
  const err = (k: keyof FieldErrors) => visibleErrors[k] && <p className="text-xs text-accent mt-1">{visibleErrors[k]}</p>;
  const errCls = (k: keyof FieldErrors) => (visibleErrors[k] ? "border-accent" : "");

  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-wrap justify-between items-center gap-3 sticky top-[57px] z-20 bg-muted/95 backdrop-blur py-3 -mx-2 px-2">
        <button onClick={close} className="text-sm text-foreground/60 hover:text-foreground">← prodotti</button>
        <div className="flex flex-wrap gap-2 items-center">
          {dirty && <span className="text-xs text-foreground/50">modifiche non salvate</span>}
          {!dirty && notice && <span className="text-xs text-foreground/50">{notice}</span>}
          {!draft.isNew && (
            <>
              <button onClick={preview} className="text-sm px-3 py-2 border border-foreground/20 flex items-center gap-1.5 hover:border-foreground"><ExternalLink size={14} />vedi nello shop</button>
              <button onClick={duplicate} className="text-sm px-3 py-2 border border-foreground/20 flex items-center gap-1.5 hover:border-foreground"><Copy size={14} />duplica</button>
            </>
          )}
          <button onClick={remove} className="text-sm text-foreground/50 hover:text-accent px-3">{draft.isNew ? "annulla" : "elimina"}</button>
          <button onClick={save} disabled={saving || uploading} title="⌘S / Ctrl+S"
            className="bg-foreground text-background px-5 py-2 text-sm disabled:opacity-50 flex gap-2 items-center">
            {(saving || uploading) && <Loader2 size={14} className="animate-spin" />}{uploading ? "caricamento foto…" : "salva"}
          </button>
        </div>
      </div>
      {serverError && <p className="text-sm text-accent" role="alert">{serverError}</p>}
      {showErrors && hasErrors && <p className="text-sm text-accent" role="alert">controlla i campi evidenziati</p>}

      <div className="grid lg:grid-cols-[1fr_320px] gap-4">
        <div className="space-y-4 min-w-0">
          <Card className="p-5 space-y-4">
            <label className="block"><Label>titolo</Label>
              <input value={draft.title} onChange={(e) => up("title", e.target.value)} className={cn(inputCls, errCls("title"))} placeholder="es. maglietta bro devi assolutamente" maxLength={120} />
              {err("title")}
            </label>
            <label className="block"><Label>descrizione</Label>
              <textarea value={draft.description} onChange={(e) => up("description", e.target.value)} rows={6} className={inputCls} />
            </label>
          </Card>

          <Card className="p-5">
            <PhotoManager productId={draft.id} title={draft.title} images={draft.images} onChange={setImages} onUploadingChange={setUploading} error={visibleErrors.images} />
          </Card>

          <Card className="p-5 grid grid-cols-2 gap-4">
            <label><Label>prezzo (€, iva inclusa)</Label>
              <input inputMode="decimal" value={draft.price} onChange={(e) => up("price", e.target.value)} className={cn(inputCls, errCls("price"))} placeholder="30,00" />
              {err("price")}
            </label>
            <label><Label>prezzo barrato (€, facoltativo)</Label>
              <input inputMode="decimal" value={draft.compareAt} onChange={(e) => up("compareAt", e.target.value)} className={cn(inputCls, errCls("compareAt"))} placeholder="40,00" />
              {err("compareAt")}
            </label>
          </Card>

          <Card className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-2">
              <Label>taglie e magazzino</Label>
              <div className="flex flex-wrap gap-2 items-center">
                <input type="number" min={0} value={bulkStock} onChange={(e) => setBulkStock(e.target.value)} placeholder="pezzi" aria-label="stock per tutte le taglie" className={cn(inputCls, "w-24 py-1.5")} />
                <button type="button" onClick={applyBulkStock} className="text-xs border border-foreground/30 px-3 py-1.5 hover:border-foreground">stesso stock per tutte</button>
                <button type="button" onClick={fillSkus} className="text-xs border border-foreground/30 px-3 py-1.5 hover:border-foreground flex items-center gap-1"><Wand2 size={12} />genera sku</button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[420px]">
                <thead className="text-xs text-foreground/50 text-left"><tr><th className="py-2 w-12">attiva</th><th>taglia</th><th>codice sku</th><th className="w-28">pezzi</th></tr></thead>
                <tbody>
                  {draft.variants.map((v, i) => (
                    <tr key={v.size + i} className={`border-t border-foreground/5 ${v.enabled ? "" : "opacity-40"}`}>
                      <td className="py-2"><input type="checkbox" checked={v.enabled} onChange={(e) => setVariant(i, { enabled: e.target.checked })} aria-label={`attiva taglia ${v.size}`} /></td>
                      <td>{v.size}</td>
                      <td className="pr-3"><input value={v.sku} disabled={!v.enabled} onChange={(e) => setVariant(i, { sku: e.target.value })} className={inputCls} placeholder={autoSku(handle, v.size)} aria-label={`sku ${v.size}`} /></td>
                      <td><input type="number" min={0} value={v.stock} disabled={!v.enabled} onChange={(e) => setVariant(i, { stock: Math.max(0, parseInt(e.target.value, 10) || 0) })} className={inputCls} aria-label={`pezzi ${v.size}`} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {err("variants")}{err("sku")}
            <div className="flex gap-2 mt-3">
              <input value={newSize} onChange={(e) => setNewSize(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addSize())} placeholder="taglia custom (es. 3XL, unica)" className={inputCls} maxLength={10} />
              <button type="button" onClick={addSize} className="border border-foreground/30 px-3 text-sm whitespace-nowrap">aggiungi taglia</button>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <Label>anteprima su google</Label>
            <div className="border border-foreground/10 p-4 bg-background">
              <p className="text-xs text-foreground/60 truncate">superfluo › product › {handle || "…"}</p>
              <p className="text-lg text-[#1a0dab] leading-snug truncate">{seo.title}</p>
              <p className="text-sm text-foreground/70 line-clamp-2">{seo.description || "aggiungi una descrizione per mostrarla qui"}</p>
            </div>
            <label className="block"><Label>meta title ({draft.metaTitle.length}/60)</Label>
              <input value={draft.metaTitle} onChange={(e) => up("metaTitle", e.target.value)} className={inputCls} maxLength={70} placeholder={`${draft.title || "titolo"} · superfluo`} />
            </label>
            <label className="block"><Label>meta description ({draft.metaDescription.length}/155)</Label>
              <textarea value={draft.metaDescription} onChange={(e) => up("metaDescription", e.target.value)} className={inputCls} rows={2} maxLength={170} placeholder="se vuota usa la descrizione del prodotto" />
            </label>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <Label>stato</Label>
            <select value={draft.status} onChange={(e) => up("status", e.target.value as ProductStatus)} className={inputCls} aria-label="stato">
              {(Object.keys(STATUS_LABEL) as ProductStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}{s === "active" ? " (visibile nello shop)" : s === "draft" ? " (nascosto)" : " (fuori catalogo)"}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.labelNew} onChange={(e) => up("labelNew", e.target.checked)} /> etichetta "nuovo"</label>
            <p className="text-xs text-foreground/40">"ultimi pezzi" e "sold out" compaiono da soli in base allo stock.</p>
          </Card>
          <Card className="p-5 space-y-2">
            <label className="block"><Label>indirizzo pagina</Label>
              <input value={draft.handle} onChange={(e) => up("handle", slug(e.target.value) + (e.target.value.endsWith("-") ? "-" : ""))} className={cn(inputCls, errCls("handle"))} placeholder={slug(draft.title) || "nome-maglietta"} />
            </label>
            <p className="text-xs text-foreground/40 break-all">/product/{handle}</p>
            {err("handle")}
          </Card>
          <Card className="p-5 space-y-3">
            <label className="block"><Label>colore</Label><input value={draft.color} onChange={(e) => up("color", e.target.value)} className={inputCls} placeholder="bianco" /></label>
            <label className="block"><Label>materiale</Label><input value={draft.material} onChange={(e) => up("material", e.target.value)} className={inputCls} /></label>
            <label className="block"><Label>vestibilità</Label>
              <select value={draft.fit} onChange={(e) => up("fit", e.target.value)} className={inputCls}>
                {["regular", "oversize", "slim", "boxy"].map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
            <label className="block"><Label>lavaggio</Label><input value={draft.care} onChange={(e) => up("care", e.target.value)} className={inputCls} /></label>
            <label className="block"><Label>peso (grammi, per la spedizione)</Label>
              <input inputMode="numeric" value={draft.weight} onChange={(e) => up("weight", e.target.value)} className={cn(inputCls, errCls("weight"))} placeholder="180" />
              {err("weight")}
            </label>
            <label className="block"><Label>guida taglie</Label><textarea value={draft.sizeGuide} onChange={(e) => up("sizeGuide", e.target.value)} rows={4} className={inputCls} placeholder={"S: petto 50cm, lunghezza 70cm\nM: petto 53cm, lunghezza 72cm"} /></label>
          </Card>
        </div>
      </div>
    </div>
  );
}
