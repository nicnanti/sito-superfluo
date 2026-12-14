import { useMemo, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useShopSettings } from "@/hooks/useShopSettings";
import { stockLabel } from "@/lib/discount";
import { Card, euro, inputCls } from "../admin-ui";
import { move, STATUS_LABEL, type ProductStatus } from "./product-form";
import { removeStorageFiles } from "./ProductEditor";

export type ListRow = {
  id: string; title: string; handle: string; status: ProductStatus; price_cents: number; position: number; created_at: string; label_new: boolean;
  product_images: { url: string; thumb_url: string | null; position: number }[];
  product_variants: { size: string; stock: number; position: number }[];
};
type SortKey = "position" | "title" | "price" | "stock" | "created";
const SORTS: Record<SortKey, string> = { position: "ordine nello shop", title: "nome", price: "prezzo", stock: "magazzino", created: "più recenti" };
const totalStock = (p: ListRow) => p.product_variants.reduce((s, v) => s + v.stock, 0);

export default function ProductList({ rows, reload, onEdit, onNew }: { rows: ListRow[]; reload: () => void; onEdit: (id: string) => void; onNew: () => void }) {
  const { low_stock_threshold: low } = useShopSettings();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | ProductStatus>("all");
  const [sort, setSort] = useState<SortKey>("position");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [order, setOrder] = useState<string[] | null>(null); // ordine locale durante il drag

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((p) => (status === "all" || p.status === status) && (!needle || p.title.toLowerCase().includes(needle) || p.handle.includes(needle)));
    const by: Record<SortKey, (a: ListRow, b: ListRow) => number> = {
      position: (a, b) => a.position - b.position,
      title: (a, b) => a.title.localeCompare(b.title, "it"),
      price: (a, b) => a.price_cents - b.price_cents,
      stock: (a, b) => totalStock(a) - totalStock(b),
      created: (a, b) => b.created_at.localeCompare(a.created_at),
    };
    list = [...list].sort(by[sort]);
    if (order && sort === "position") list = order.map((id) => list.find((p) => p.id === id)).filter((p): p is ListRow => !!p);
    return list;
  }, [rows, q, status, sort, order]);

  // Il riordino ha senso solo sulla lista completa in ordine shop
  const canReorder = sort === "position" && status === "all" && !q.trim();
  const allSelected = visible.length > 0 && visible.every((p) => selected.has(p.id));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const bulk = async (action: ProductStatus | "delete") => {
    const ids = [...selected];
    if (!ids.length) return;
    if (action === "delete" && !confirm(`eliminare definitivamente ${ids.length} prodott${ids.length === 1 ? "o" : "i"}? le foto verranno cancellate.`)) return;
    setBusy(true); setMessage("");
    if (action === "delete") {
      const { data, error } = await supabase.rpc("admin_delete_products", { ids });
      if (error) setMessage(error.message);
      else { await removeStorageFiles(data as string[]); setMessage(`${ids.length} eliminati`); }
    } else {
      const { data, error } = await supabase.rpc("admin_set_products_status", { ids, new_status: action });
      const res = data as { updated: number; skipped: string[] } | null;
      if (error) setMessage(error.message);
      else setMessage(`${res?.updated ?? 0} aggiornati${res?.skipped.length ? ` · non pubblicati (manca foto o taglia): ${res.skipped.join(", ")}` : ""}`);
    }
    setSelected(new Set()); setBusy(false); reload();
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = visible.map((p) => p.id);
    const next = move(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    setOrder(next);
    const { error } = await supabase.rpc("admin_reorder_products", { ids: next });
    if (error) setMessage(error.message);
    await reload();
    setOrder(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-3">
        <h2 className="text-xl text-foreground">prodotti</h2>
        <button onClick={onNew} className="bg-foreground text-background px-4 py-2 text-sm">aggiungi prodotto</button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="cerca per nome" aria-label="cerca prodotti" className={cn(inputCls, "flex-1 min-w-[180px]")} />
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="filtra per stato" className={cn(inputCls, "w-auto")}>
          <option value="all">tutti gli stati</option>
          {(Object.keys(STATUS_LABEL) as ProductStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="ordina per" className={cn(inputCls, "w-auto")}>
          {(Object.keys(SORTS) as SortKey[]).map((s) => <option key={s} value={s}>{SORTS[s]}</option>)}
        </select>
      </div>

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-background border border-foreground/10 p-2 text-sm sticky top-[57px] z-10">
          <span className="px-2">{selected.size} selezionati</span>
          <button disabled={busy} onClick={() => bulk("active")} className="border border-foreground/20 px-3 py-1 hover:border-foreground">pubblica</button>
          <button disabled={busy} onClick={() => bulk("draft")} className="border border-foreground/20 px-3 py-1 hover:border-foreground">metti in bozza</button>
          <button disabled={busy} onClick={() => bulk("archived")} className="border border-foreground/20 px-3 py-1 hover:border-foreground">archivia</button>
          <button disabled={busy} onClick={() => bulk("delete")} className="border border-foreground/20 px-3 py-1 hover:border-accent hover:text-accent">elimina</button>
          {busy && <Loader2 size={14} className="animate-spin" />}
          <button onClick={() => setSelected(new Set())} className="ml-auto text-xs text-foreground/50 px-2">deseleziona</button>
        </div>
      )}
      {message && <p className="text-sm text-foreground/70">{message}</p>}
      {!canReorder && sort === "position" && <p className="text-xs text-foreground/40">per riordinare lo shop togli ricerca e filtri.</p>}

      <Card>
        <div className="hidden md:grid grid-cols-[28px_28px_48px_1fr_110px_1.2fr_90px] gap-3 px-3 py-2 text-xs text-foreground/50 border-b border-foreground/10">
          <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(visible.map((p) => p.id)))} aria-label="seleziona tutti" />
          <span /><span /><span>prodotto</span><span>stato</span><span>magazzino</span><span className="text-right">prezzo</span>
        </div>
        {visible.length === 0 && <p className="p-6 text-sm text-foreground/50">{rows.length ? "nessun prodotto corrisponde ai filtri" : "nessun prodotto: aggiungi la prima maglietta"}</p>}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={visible.map((p) => p.id)} strategy={verticalListSortingStrategy} disabled={!canReorder}>
            {visible.map((p) => (
              <Row key={p.id} p={p} low={low} canReorder={canReorder} checked={selected.has(p.id)} onCheck={() => toggle(p.id)} onEdit={() => onEdit(p.id)} />
            ))}
          </SortableContext>
        </DndContext>
      </Card>
    </div>
  );
}

function Row({ p, low, canReorder, checked, onCheck, onEdit }: { p: ListRow; low: number; canReorder: boolean; checked: boolean; onCheck: () => void; onEdit: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id, disabled: !canReorder });
  const img = [...p.product_images].sort((a, b) => a.position - b.position)[0];
  const variants = [...p.product_variants].sort((a, b) => a.position - b.position);
  const stock = totalStock(p);
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} data-testid="product-row"
      className={`grid grid-cols-[28px_1fr] md:grid-cols-[28px_28px_48px_1fr_110px_1.2fr_90px] gap-3 px-3 py-3 items-center border-b border-foreground/5 bg-background hover:bg-muted/40 ${isDragging ? "relative z-10 shadow-lg" : ""}`}>
      <input type="checkbox" checked={checked} onChange={onCheck} aria-label={`seleziona ${p.title}`} />
      <button type="button" {...attributes} {...listeners} disabled={!canReorder} aria-label={`trascina ${p.title}`}
        className="hidden md:block text-foreground/30 hover:text-foreground disabled:opacity-0 cursor-grab touch-none"><GripVertical size={16} /></button>
      <button type="button" onClick={onEdit} className="hidden md:block w-12 h-12 bg-muted overflow-hidden" aria-label={`modifica ${p.title}`}>
        {img && <img src={img.thumb_url ?? img.url} alt="" width={48} height={48} loading="lazy" className="w-full h-full object-cover" />}
      </button>
      <button type="button" onClick={onEdit} className="text-left min-w-0">
        <span className="block truncate">{p.title}</span>
        <span className="md:hidden text-xs text-foreground/50">{STATUS_LABEL[p.status]} · {euro(p.price_cents)} · {stock} pz</span>
        {p.label_new && <span className="text-[10px] text-accent">nuovo</span>}
      </button>
      <span className="hidden md:block">
        <span className={`text-xs px-2 py-0.5 ${p.status === "active" ? "bg-accent/15 text-accent" : p.status === "archived" ? "bg-foreground/10 text-foreground/40" : "bg-muted text-foreground/60"}`}>{STATUS_LABEL[p.status]}</span>
      </span>
      <span className="hidden md:flex flex-wrap gap-1 text-[11px]">
        {variants.length === 0 && <span className="text-foreground/40">nessuna taglia</span>}
        {variants.map((v) => {
          const label = stockLabel(v.stock, low);
          return (
            <span key={v.size} title={label ?? `${v.stock} pezzi`}
              className={`px-1.5 py-0.5 border ${label === "sold out" ? "border-accent/40 text-accent line-through" : label ? "border-amber-500/50 text-amber-700" : "border-foreground/10"}`}>
              {v.size} {v.stock}
            </span>
          );
        })}
      </span>
      <span className="hidden md:block text-right">{euro(p.price_cents)}</span>
    </div>
  );
}
