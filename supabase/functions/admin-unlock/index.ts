import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function sameSecret(a: string, b: string) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const token = req.headers.get("Authorization")?.replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return json({ error: "unauthorized" }, 401);
  const { data: role } = await admin.from("user_roles").select("id").eq("user_id", user.id).eq("role", "admin").maybeSingle();
  if (!role) return json({ error: "forbidden" }, 403);
  const body = await req.json().catch(() => ({}));
  const password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";
  const expected = Deno.env.get("ADMIN_PANEL_PASSWORD") ?? "";
  if (!expected || !(await sameSecret(password, expected))) {
    await new Promise((r) => setTimeout(r, 800));
    return json({ error: "password errata" }, 403);
  }
  const expires = new Date(Date.now() + 8 * 3600_000).toISOString();
  await admin.from("admin_unlocks").upsert({ user_id: user.id, expires_at: expires });
  return json({ ok: true, expires_at: expires });
});
