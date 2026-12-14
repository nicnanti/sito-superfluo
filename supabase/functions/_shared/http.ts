import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";

export { corsHeaders };

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

export function env(key: string): string {
  const value = Deno.env.get(key);
  if (!value) throw new Error(`${key} non configurata`);
  return value;
}

/** Client con service role: bypassa l'RLS, usarlo solo lato server. */
export function serviceClient(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
}

/** Utente autenticato dal bearer token della richiesta (il gateway non verifica il JWT). */
export async function requireUser(req: Request, db: SupabaseClient): Promise<{ user: User; token: string } | null> {
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  return error || !data.user ? null : { user: data.user, token };
}

/** Client che agisce come l'utente (RLS e auth.uid() attivi), per controlli come is_admin_unlocked(). */
export function userClient(token: string): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}
