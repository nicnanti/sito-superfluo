import { useCallback, useEffect, useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowLeft, ArrowRight, GripVertical, ImagePlus, Loader2, RotateCcw, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { ACCEPT_ATTR, imagePaths, processImage, runWithConcurrency, uploadWithProgress, validateImageFile } from "@/lib/product-images";
import { Label, inputCls } from "../admin-ui";
import { move, type DraftImage } from "./product-form";

const BUCKET = "product-images";
const CONCURRENCY = 3;

type Upload = {
  key: string; file: File; name: string;
  phase: "processing" | "uploading" | "error";
  progress: number; error?: string; preview?: string;
};

type Props = {
  productId: string;
  title: string;
  images: DraftImage[];
  onChange: (updater: (images: DraftImage[]) => DraftImage[]) => void;
  onUploadingChange: (busy: boolean) => void;
  error?: string;
};

export default function PhotoManager({ productId, title, images, onChange, onUploadingChange, error }: Props) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const dragDepth = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { onUploadingChange(uploads.some((u) => u.phase !== "error")); }, [uploads, onUploadingChange]);

  const patchUpload = (key: string, patch: Partial<Upload>) => setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...patch } : u)));

  const uploadOne = useCallback(async (u: Upload) => {
    try {
      patchUpload(u.key, { phase: "processing", progress: 0, error: undefined });
      const processed = await processImage(u.file);
      patchUpload(u.key, { phase: "uploading", preview: processed.preview });
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("sessione scaduta, rientra");
      const id = crypto.randomUUID();
      const paths = imagePaths(productId, id);
      const base = { supabaseUrl: import.meta.env.VITE_SUPABASE_URL, apiKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, accessToken: session.access_token, bucket: BUCKET };
      const totalBytes = processed.full.size + processed.thumb.size;
      let thumbDone = 0;
      await uploadWithProgress({ ...base, path: paths.thumb, blob: processed.thumb, onProgress: (f) => { thumbDone = f * processed.thumb.size; patchUpload(u.key, { progress: thumbDone / totalBytes }); } });
      await uploadWithProgress({ ...base, path: paths.full, blob: processed.full, onProgress: (f) => patchUpload(u.key, { progress: (processed.thumb.size + f * processed.full.size) / totalBytes }) });
      const pub = (p: string) => supabase.storage.from(BUCKET).getPublicUrl(p).data.publicUrl;
      onChange((list) => [...list, {
        key: id, url: pub(paths.full), thumb_url: pub(paths.thumb), storage_path: paths.full, thumb_path: paths.thumb,
        width: processed.width, height: processed.height, alt: "",
      }]);
      setUploads((list) => list.filter((x) => x.key !== u.key));
    } catch (e) {
      patchUpload(u.key, { phase: "error", error: e instanceof Error ? e.message : "caricamento non riuscito" });
    }
  }, [productId, onChange]);

  const addFiles = useCallback((files: FileList | File[]) => {
    const list = Array.from(files);
    const bad = list.map(validateImageFile).filter((m): m is string => !!m);
    setRejected(bad);
    const good = list.filter((f) => !validateImageFile(f)).map<Upload>((file) => ({ key: crypto.randomUUID(), file, name: file.name, phase: "processing", progress: 0 }));
    if (!good.length) return;
    setUploads((u) => [...u, ...good]);
    runWithConcurrency(good.map((u) => () => uploadOne(u)), CONCURRENCY);
  }, [uploadOne]);

  // Drag & drop di file su tutta l'area foto
  const onDragEnter = (e: React.DragEvent) => { if (!e.dataTransfer.types.includes("Files")) return; e.preventDefault(); dragDepth.current++; setDragOver(true); };
  const onDragLeave = () => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragOver(false); };
  const onDrop = (e: React.DragEvent) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault(); dragDepth.current = 0; setDragOver(false);
    addFiles(e.dataTransfer.files);
  };

  // Riordino
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onChange((list) => move(list, list.findIndex((i) => i.key === active.id), list.findIndex((i) => i.key === over.id)));
  };

  return (
    <div
      onDragEnter={onDragEnter} onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()} onDragLeave={onDragLeave} onDrop={onDrop}
      className={`relative ${dragOver ? "outline outline-2 outline-dashed outline-accent outline-offset-4" : ""}`}
      data-testid="photo-area"
    >
      <div className="flex items-center justify-between gap-3 mb-1">
        <Label>foto · la prima è la copertina, la seconda appare al passaggio del mouse</Label>
        <button type="button" onClick={() => inputRef.current?.click()} className="text-xs border border-foreground/30 px-3 py-1.5 hover:border-foreground flex items-center gap-1.5 shrink-0">
          <ImagePlus size={14} /> aggiungi
        </button>
      </div>
      <p className="text-xs text-foreground/40 mb-3">trascina qui le foto (jpg, png, webp, heic · max 15MB). vengono ridimensionate a 2000px e convertite in webp.</p>
      <input ref={inputRef} type="file" accept={ACCEPT_ATTR} multiple className="hidden" data-testid="photo-input"
        onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={images.map((i) => i.key)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {images.map((img, i) => (
              <SortablePhoto key={img.key} img={img} index={i} count={images.length} title={title}
                onMove={(d) => onChange((list) => move(list, i, i + d))}
                onRemove={() => {
                  onChange((list) => list.filter((x) => x.key !== img.key));
                  // Mai salvata: nessun prodotto la usa, il file si può togliere subito.
                  // Le foto già salvate vengono cancellate dal salvataggio (admin_save_product → removed_paths).
                  if (!img.id) {
                    const paths = [img.storage_path, img.thumb_path].filter((p): p is string => !!p);
                    if (paths.length) supabase.storage.from(BUCKET).remove(paths);
                  }
                }}
                onAlt={(alt) => onChange((list) => list.map((x) => (x.key === img.key ? { ...x, alt } : x)))} />
            ))}
            {uploads.map((u) => (
              <div key={u.key} className="border border-foreground/10 bg-muted/40 p-2 flex flex-col gap-2" data-testid="upload-item">
                <div className="aspect-square bg-muted flex items-center justify-center overflow-hidden">
                  {u.preview ? <img src={u.preview} alt="" className="w-full h-full object-cover opacity-60" /> : <Loader2 size={18} className="animate-spin text-foreground/40" />}
                </div>
                <p className="text-[11px] truncate" title={u.name}>{u.name}</p>
                {u.phase === "error" ? (
                  <div className="flex items-start justify-between gap-1">
                    <p className="text-[11px] text-accent leading-tight">{u.error}</p>
                    <div className="flex shrink-0">
                      <button type="button" onClick={() => uploadOne(u)} aria-label={`riprova ${u.name}`} className="p-1 hover:text-accent"><RotateCcw size={13} /></button>
                      <button type="button" onClick={() => setUploads((l) => l.filter((x) => x.key !== u.key))} aria-label={`annulla ${u.name}`} className="p-1 hover:text-accent"><X size={13} /></button>
                    </div>
                  </div>
                ) : (
                  <div className="h-1 bg-foreground/10" role="progressbar" aria-valuenow={Math.round(u.progress * 100)} aria-label={`caricamento ${u.name}`}>
                    <div className="h-full bg-accent transition-[width]" style={{ width: `${u.phase === "processing" ? 4 : Math.max(4, u.progress * 100)}%` }} />
                  </div>
                )}
              </div>
            ))}
            <button type="button" onClick={() => inputRef.current?.click()}
              className="aspect-square border border-dashed border-foreground/30 flex flex-col items-center justify-center text-xs text-foreground/50 hover:border-foreground hover:text-foreground">
              <ImagePlus size={18} /><span className="mt-1">aggiungi foto</span>
            </button>
          </div>
        </SortableContext>
      </DndContext>
      {rejected.map((r) => <p key={r} className="text-xs text-accent mt-2">{r}</p>)}
      {error && <p className="text-xs text-accent mt-2">{error}</p>}
      {dragOver && <div className="absolute inset-0 bg-background/70 flex items-center justify-center text-sm pointer-events-none">rilascia per caricare</div>}
    </div>
  );
}

function SortablePhoto({ img, index, count, title, onMove, onRemove, onAlt }: {
  img: DraftImage; index: number; count: number; title: string;
  onMove: (d: number) => void; onRemove: () => void; onAlt: (alt: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: img.key });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`border bg-background flex flex-col ${isDragging ? "z-10 shadow-lg border-accent" : "border-foreground/10"}`} data-testid="photo-item">
      <div className="relative aspect-square bg-muted group overflow-hidden">
        <img src={img.thumb_url ?? img.url} alt={img.alt || title} className="absolute inset-0 w-full h-full object-cover" width={img.width ?? undefined} height={img.height ?? undefined} />
        {index === 0 && <span className="absolute top-1 left-1 bg-foreground text-background text-[10px] px-1.5 py-0.5">copertina</span>}
        {index === 1 && <span className="absolute top-1 left-1 bg-background/90 text-[10px] px-1.5 py-0.5">hover</span>}
        <button type="button" {...attributes} {...listeners} aria-label={`trascina foto ${index + 1}`}
          className="absolute top-1 right-1 bg-background/90 p-1 cursor-grab active:cursor-grabbing touch-none"><GripVertical size={14} /></button>
      </div>
      <div className="flex items-center justify-between px-1 py-1 border-t border-foreground/10">
        <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label={`sposta foto ${index + 1} prima`} className="p-1 disabled:opacity-20"><ArrowLeft size={14} /></button>
        <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label={`sposta foto ${index + 1} dopo`} className="p-1 disabled:opacity-20"><ArrowRight size={14} /></button>
        <button type="button" onClick={onRemove} aria-label={`rimuovi foto ${index + 1}`} className="p-1 hover:text-accent"><Trash2 size={14} /></button>
      </div>
      <input value={img.alt} onChange={(e) => onAlt(e.target.value)} placeholder={title || "testo alternativo"} maxLength={200}
        aria-label={`testo alternativo foto ${index + 1}`} className={cn(inputCls, "border-0 border-t text-xs py-1.5")} />
    </div>
  );
}
