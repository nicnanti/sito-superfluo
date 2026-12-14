// Foto prodotto: validazione, ridimensionamento e compressione nel browser prima del caricamento.
// Le funzioni pure (in alto) sono testate in product-images.test.ts.

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const FULL_MAX_SIDE = 2000;
export const THUMB_MAX_SIDE = 640;
export const WEBP_QUALITY = 0.85;
export const THUMB_QUALITY = 0.8;
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
export const ACCEPT_ATTR = ".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif";

const HEIC_EXT = /\.(heic|heif)$/i;
const OK_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;

export const isHeic = (file: { name: string; type: string }) => /image\/hei[cf]/.test(file.type) || HEIC_EXT.test(file.name);

/** Messaggio d'errore leggibile se il file non va bene, altrimenti null. */
export function validateImageFile(file: { name: string; type: string; size: number }): string | null {
  const typeOk = ACCEPTED_TYPES.includes(file.type) || (file.type === "" && OK_EXT.test(file.name)) || OK_EXT.test(file.name);
  if (!typeOk) return `${file.name}: formato non supportato (usa jpg, png, webp o heic)`;
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name}: troppo grande (${(file.size / 1024 / 1024).toFixed(1)}MB, massimo 15MB)`;
  if (file.size === 0) return `${file.name}: file vuoto`;
  return null;
}

/** Dimensioni che stanno dentro maxSide mantenendo le proporzioni (mai ingrandire). */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Percorsi su Storage: products/<product_id>/<uuid>.webp e la miniatura accanto. */
export function imagePaths(productId: string, id: string) {
  return { full: `products/${productId}/${id}.webp`, thumb: `products/${productId}/${id}-thumb.webp` };
}

/** srcset per le immagini prodotto: miniatura per le griglie, originale per gli schermi grandi. */
export function productSrcSet(img: { url: string; thumb_url?: string | null; width?: number | null }): string | undefined {
  if (!img.thumb_url) return undefined;
  const full = img.width ? Math.min(img.width, FULL_MAX_SIDE) : FULL_MAX_SIDE;
  return `${img.thumb_url} ${THUMB_MAX_SIDE}w, ${img.url} ${full}w`;
}

/** Esegue i task con al massimo `limit` in parallelo. */
export async function runWithConcurrency<T>(tasks: (() => Promise<T>)[], limit: number): Promise<PromiseSettledResult<T>[]> {
  const results: PromiseSettledResult<T>[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      try { results[i] = { status: "fulfilled", value: await tasks[i]() }; }
      catch (reason) { results[i] = { status: "rejected", reason }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

// ---------------------------------------------------------------------------------------------
// Parte browser
// ---------------------------------------------------------------------------------------------

export type ProcessedImage = { full: Blob; thumb: Blob; width: number; height: number; preview: string };

async function decode(file: File): Promise<ImageBitmap> {
  // imageOrientation "from-image" applica la rotazione EXIF (foto da telefono girate).
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (e) {
    if (!isHeic(file)) throw new Error(`${file.name}: immagine non leggibile`);
    // Chrome e Firefox non leggono HEIC: lo converto con heic2any (caricato solo quando serve).
    const { default: heic2any } = await import("heic2any");
    const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.95 });
    const blob = Array.isArray(converted) ? converted[0] : converted;
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  }
}

function encode(bitmap: ImageBitmap, maxSide: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas non disponibile");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (!blob || blob.type !== "image/webp") reject(new Error("il browser non supporta la conversione in webp"));
      else resolve({ blob, width, height });
    }, "image/webp", quality),
  );
}

/** Ridimensiona (lato lungo 2000px), corregge l'orientamento e converte in WebP; crea anche la miniatura. */
export async function processImage(file: File): Promise<ProcessedImage> {
  const bitmap = await decode(file);
  try {
    const full = await encode(bitmap, FULL_MAX_SIDE, WEBP_QUALITY);
    const thumb = await encode(bitmap, THUMB_MAX_SIDE, THUMB_QUALITY);
    return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height, preview: URL.createObjectURL(thumb.blob) };
  } finally {
    bitmap.close();
  }
}

/** Caricamento su Supabase Storage con avanzamento (XHR: fetch non espone l'upload progress). */
export function uploadWithProgress(opts: {
  supabaseUrl: string; apiKey: string; accessToken: string; bucket: string; path: string; blob: Blob;
  onProgress?: (fraction: number) => void; signal?: AbortSignal;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const encodedPath = opts.path.split("/").map(encodeURIComponent).join("/");
    xhr.open("POST", `${opts.supabaseUrl}/storage/v1/object/${opts.bucket}/${encodedPath}`);
    xhr.setRequestHeader("Authorization", `Bearer ${opts.accessToken}`);
    xhr.setRequestHeader("apikey", opts.apiKey);
    xhr.setRequestHeader("Content-Type", opts.blob.type);
    xhr.setRequestHeader("Cache-Control", "max-age=31536000");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `errore ${xhr.status}`;
      try { msg = JSON.parse(xhr.responseText).message ?? msg; } catch { /* non json */ }
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error("connessione interrotta"));
    xhr.onabort = () => reject(new Error("caricamento annullato"));
    opts.signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(opts.blob);
  });
}
