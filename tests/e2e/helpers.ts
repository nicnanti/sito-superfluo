// Helper per i test end-to-end. Girano contro Supabase locale (`supabase start`) di default:
// le chiavi locali si leggono da `supabase status -o env`, così nel repo non c'è nessuna chiave.
// Per un progetto di test remoto imposta E2E_SUPABASE_URL, E2E_SUPABASE_PUBLISHABLE_KEY, E2E_SUPABASE_SECRET_KEY.
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

export const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? "http://127.0.0.1:54321";
export const PUBLISHABLE_KEY = process.env.E2E_SUPABASE_PUBLISHABLE_KEY ?? localStatus("PUBLISHABLE_KEY");
export const SECRET_KEY = process.env.E2E_SUPABASE_SECRET_KEY ?? localStatus("SECRET_KEY");
export const PASSWORD = "password-e2e-123";

/** Valore da `supabase status -o env` (Supabase locale avviato con `supabase start`). */
function localStatus(name: string): string {
  const out = execSync("supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const line = out.split("\n").find((l) => l.startsWith(`${name}=`));
  const value = line?.slice(name.length + 1).trim().replace(/^"|"$/g, "");
  if (!value) throw new Error(`${name} non trovata: avvia Supabase locale con \`supabase start\` o imposta E2E_SUPABASE_*`);
  return value;
}

/** Variabile da env o da supabase/functions/.env.local (non versionato). La password admin non sta nel repo. */
export function localSecret(name: string): string {
  if (process.env[name]) return process.env[name]!;
  const file = "supabase/functions/.env.local";
  const line = existsSync(file) ? readFileSync(file, "utf8").split("\n").find((l) => l.startsWith(`${name}=`)) : undefined;
  const value = line?.slice(name.length + 1).trim();
  if (!value) throw new Error(`${name} mancante: impostala nell'ambiente o in ${file}`);
  return value;
}

/** Client con secret key: bypassa l'RLS, solo per preparare e verificare i dati. */
export const service = (): SupabaseClient => createClient(SUPABASE_URL, SECRET_KEY, { auth: { persistSession: false } });

export const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`; // dominio valido: Stripe rifiuta email come @*.test

/** Utente già confermato (la conferma email è attiva: la registrazione dalla UI è testata a parte). */
export async function createUser(prefix: string, opts: { admin?: boolean } = {}) {
  const email = uniqueEmail(prefix);
  const db = service();
  const { data, error } = await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { nickname: `${prefix}${Date.now() % 100000}` } });
  if (error || !data.user) throw error ?? new Error("utente non creato");
  if (opts.admin) {
    const { error: re } = await db.from("user_roles").insert({ user_id: data.user.id, role: "admin" });
    if (re) throw re;
  }
  return { id: data.user.id, email };
}

/** Client che agisce come l'utente (RLS attiva): per i test di sicurezza con chiamate dirette. */
export async function userClient(email: string): Promise<SupabaseClient> {
  const c = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}

export async function login(page: Page, email: string, next = "/") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.locator("input[type=email]").fill(email);
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.locator("button[type=submit]").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

/** Login admin + sblocco con la password del pannello (ADMIN_PANEL_PASSWORD). */
export async function openAdmin(page: Page, email: string) {
  await login(page, email, "/admin");
  const header = page.locator("header nav").getByRole("button", { name: "dashboard", exact: true });
  const password = page.getByPlaceholder("password");
  await expect(header.or(password)).toBeVisible();
  if (await password.isVisible()) { // lo sblocco dura 8 ore: dal secondo test in poi non serve
    await password.fill(localSecret("ADMIN_PANEL_PASSWORD"));
    await page.getByRole("button", { name: /entra/i }).click();
  }
  await expect(header).toBeVisible();
}

export async function adminTab(page: Page, name: string) {
  await page.locator("header nav").getByRole("button", { name, exact: true }).click();
}

/** Oggetti nel bucket product-images per un prodotto. */
export async function storageFiles(productId: string): Promise<string[]> {
  const { data } = await service().storage.from("product-images").list(`products/${productId}`, { limit: 100 });
  return (data ?? []).map((f) => `products/${productId}/${f.name}`);
}
