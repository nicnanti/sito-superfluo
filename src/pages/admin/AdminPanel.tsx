import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import NotFound from "@/pages/NotFound";
import AdminUsers from "./AdminUsers";
import AdminCarts from "./AdminCarts";
import AdminOrders from "./AdminOrders";
import AdminProducts from "./AdminProducts";
import AdminGames from "./AdminGames";
import AdminInventory from "./AdminInventory";
import AdminDashboard from "./AdminDashboard";
import AdminSettings from "./AdminSettings";
import { confirmLeave } from "./unsaved";

const TABS = ["dashboard", "ordini", "prodotti", "inventario", "clienti", "carrelli", "impostazioni", "giochi e idee"] as const;
type Tab = (typeof TABS)[number];

export default function AdminPanel() {
  const { user, loading } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("dashboard");

  const check = useCallback(async () => {
    if (!user) return;
    const { data: role } = await supabase.from("user_roles").select("id").eq("user_id", user.id).eq("role", "admin").maybeSingle();
    setIsAdmin(!!role);
    if (!role) return;
    const { data: u } = await supabase.from("admin_unlocks").select("expires_at").eq("user_id", user.id).maybeSingle();
    setUnlocked(!!u && new Date(u.expires_at).getTime() > Date.now());
  }, [user]);

  useEffect(() => { check(); }, [check]);

  if (loading || (user && isAdmin === null)) return <div className="min-h-screen bg-background" />;
  // Hidden: anyone who is not a signed-in admin just sees "page not found".
  if (!user || !isAdmin) return <NotFound />;

  if (!unlocked) {
    const submit = async (e: React.FormEvent) => {
      e.preventDefault(); setBusy(true); setError("");
      const { data, error } = await supabase.functions.invoke("admin-unlock", { body: { password } });
      setBusy(false);
      if (error || !data?.ok) { setError("password errata"); return; }
      setPassword(""); setUnlocked(true);
    };
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-6">
        <form onSubmit={submit} className="w-full max-w-xs flex flex-col gap-4">
          <h1 className="text-xl text-foreground">area riservata</h1>
          <input type="password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="password"
            className="w-full bg-transparent border border-foreground/30 px-3 py-2 text-sm text-foreground outline-none focus:border-accent" />
          {error && <p className="text-xs text-accent">{error}</p>}
          <button disabled={busy} className="bg-foreground text-background py-2.5 text-sm tracking-widest uppercase disabled:opacity-50 flex justify-center gap-2">
            {busy && <Loader2 size={14} className="animate-spin" />}entra
          </button>
          <Link to="/" className="text-xs text-foreground/50 text-center">torna alla mappa</Link>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="bg-background border-b border-foreground/10 px-3 md:px-6 py-4 flex items-center gap-4 md:gap-6 sticky top-0 z-30">
        <Link to="/" onClick={(e) => { if (!confirmLeave()) e.preventDefault(); }} aria-label="Torna alla mappa" className="text-foreground hover:text-accent"><ArrowLeft size={18} strokeWidth={1.5} /></Link>
        <span className="text-lg text-foreground whitespace-nowrap hidden sm:inline">superfluo · admin</span>
        <nav className="flex gap-4 text-sm overflow-x-auto">
          {TABS.map((t) => (
            <button key={t} onClick={() => { if (t !== tab && confirmLeave()) setTab(t); }} className={`whitespace-nowrap pb-1 border-b-2 ${tab === t ? "border-accent text-foreground" : "border-transparent text-foreground/50 hover:text-foreground"}`}>{t}</button>
          ))}
        </nav>
      </header>
      <main className="max-w-6xl mx-auto p-3 md:p-6">
        {tab === "dashboard" && <AdminDashboard goTo={setTab} />}
        {tab === "clienti" && <AdminUsers />}
        {tab === "impostazioni" && <AdminSettings />}
        {tab === "carrelli" && <AdminCarts />}
        {tab === "ordini" && <AdminOrders />}
        {tab === "prodotti" && <AdminProducts />}
        {tab === "inventario" && <AdminInventory />}
        {tab === "giochi e idee" && <AdminGames />}
      </main>
    </div>
  );
}
