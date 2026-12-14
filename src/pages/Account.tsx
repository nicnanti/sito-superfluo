import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import TopBar from "@/components/TopBar";
import AccountShop from "@/components/AccountShop";

const Account = () => {
  const { user, profile, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [bestScore, setBestScore] = useState<number | null>(null);
  const [votedCount, setVotedCount] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("leaderboard")
      .select("score")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => setBestScore(data?.score ?? 0));
    supabase
      .from("idea_votes")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .then(({ count }) => setVotedCount(count ?? 0));
  }, [user]);

  if (loading) return <div className="min-h-screen bg-background" />;
  if (!user) return <Navigate to="/login" replace />;

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    // Le foto avatar si cancellano via Storage API; il resto lo fa delete_my_account (profilo, punteggi e voti in cascata).
    const { data: files } = await supabase.storage.from("avatars").list(user.id);
    if (files?.length) await supabase.storage.from("avatars").remove(files.map((f) => `${user.id}/${f.name}`));
    const { error } = await supabase.rpc("delete_my_account");
    if (error) { setDeleting(false); alert("non è stato possibile eliminare l'account, riprova"); return; }
    await supabase.auth.signOut();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-background">
      <TopBar />
      <div className="max-w-xl mx-auto px-6 py-20">
        <h1 className="text-2xl text-foreground tracking-tight mb-8">il tuo account</h1>

        <div className="space-y-5 text-sm">
          <Row label="nickname" value={profile?.nickname ?? "—"} />
          <Row label="email" value={user.email ?? "—"} />
          <Row label="miglior punteggio dino" value={bestScore !== null ? String(bestScore) : "—"} />
          <Row label="idee votate" value={String(votedCount)} />
        </div>

        <AccountShop userId={user.id} />

        <div className="mt-12 flex flex-col gap-3">
          <Link
            to="/profile"
            className="text-center border border-foreground/30 text-foreground py-2.5 text-sm tracking-widest uppercase hover:border-foreground transition-colors"
          >
            modifica profilo
          </Link>
          <button
            onClick={handleSignOut}
            className="border border-foreground/30 text-foreground py-2.5 text-sm tracking-widest uppercase hover:border-foreground transition-colors"
          >
            esci
          </button>
          <button
            onClick={() => setConfirmDelete(true)}
            className="text-[11px] tracking-widest uppercase text-foreground/40 hover:text-accent transition-colors mt-4"
          >
            elimina account
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-foreground/30 flex items-center justify-center px-4" onClick={() => !deleting && setConfirmDelete(false)}>
          <div className="bg-background border border-foreground/20 p-6 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm text-foreground mb-2">eliminare l'account?</p>
            <p className="text-xs text-foreground/50 mb-6">profilo, punteggi, voti e carrello verranno cancellati. gli ordini già pagati restano per obblighi fiscali. l&apos;azione è irreversibile.</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="text-[10px] tracking-widest uppercase text-foreground/50 hover:text-foreground"
              >
                annulla
              </button>
              <button
                onClick={handleDeleteAccount}
                disabled={deleting}
                className="text-[10px] tracking-widest uppercase text-accent hover:text-foreground disabled:opacity-50"
              >
                {deleting ? "eliminazione..." : "elimina"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Row = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex justify-between items-baseline border-b border-foreground/10 pb-2">
    <span className="text-[10px] tracking-widest uppercase text-foreground/50">{label}</span>
    <span className="text-foreground">{value}</span>
  </div>
);

export default Account;
