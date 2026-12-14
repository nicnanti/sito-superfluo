import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { Card, inputCls } from "./admin-ui";

type PlayerRecord = { id: string; player_name: string; score: number; created_at: string };
type IdeaRecord = { id: string; rank: number; idea_text: string; author: string };
type Tab = "leaderboard" | "idee";

export default function AdminGames() {
  const [tab, setTab] = useState<Tab>("leaderboard");
  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [ideas, setIdeas] = useState<IdeaRecord[]>([]);
  const [newIdea, setNewIdea] = useState({ idea_text: "", author: "" });
  const [error, setError] = useState("");

  const fetchPlayers = useCallback(async () => {
    const { data } = await supabase.from("leaderboard").select("id, player_name, score, created_at").order("score", { ascending: false });
    setPlayers(data ?? []);
  }, []);
  const fetchIdeas = useCallback(async () => {
    const { data } = await supabase.from("idee_di_merda").select("id, rank, idea_text, author").order("rank");
    setIdeas(data ?? []);
  }, []);
  useEffect(() => { fetchPlayers(); fetchIdeas(); }, [fetchPlayers, fetchIdeas]);

  const run = async (op: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await op;
    setError(error ? error.message : "");
    return !error;
  };

  const deletePlayer = async (p: PlayerRecord) => {
    if (!confirm(`eliminare ${p.player_name} dalla leaderboard?`)) return;
    await run(supabase.from("leaderboard").delete().eq("id", p.id));
    fetchPlayers();
  };
  const deleteIdea = async (i: IdeaRecord) => {
    if (!confirm(`eliminare "${i.idea_text}"?`)) return;
    await run(supabase.from("idee_di_merda").delete().eq("id", i.id));
    fetchIdeas();
  };
  const addIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIdea.idea_text.trim() || !newIdea.author.trim()) return setError("compila idea e autore");
    const rank = ideas.length ? Math.max(...ideas.map((i) => i.rank)) + 1 : 1;
    if (await run(supabase.from("idee_di_merda").insert({ rank, idea_text: newIdea.idea_text.trim(), author: newIdea.author.trim() }))) {
      setNewIdea({ idea_text: "", author: "" });
      fetchIdeas();
    }
  };
  const moveIdea = async (idx: number, dir: -1 | 1) => {
    const a = ideas[idx], b = ideas[idx + dir];
    if (!a || !b) return;
    await run(supabase.from("idee_di_merda").update({ rank: b.rank }).eq("id", a.id));
    await run(supabase.from("idee_di_merda").update({ rank: a.rank }).eq("id", b.id));
    fetchIdeas();
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-4 text-sm">
        {(["leaderboard", "idee"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`pb-1 border-b-2 ${tab === t ? "border-accent text-foreground" : "border-transparent text-foreground/50"}`}>
            {t === "leaderboard" ? `leaderboard (${players.length})` : `idee di merda (${ideas.length})`}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-accent">{error}</p>}

      {tab === "leaderboard" && (
        <Card>
          <table className="w-full text-sm">
            <thead className="text-xs text-foreground/50 text-left"><tr className="border-b border-foreground/10"><th className="p-3">nickname</th><th className="p-3 text-right">punteggio</th><th className="p-3 text-right">data</th><th className="p-3" /></tr></thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.id} className="border-b border-foreground/5">
                  <td className="p-3">{p.player_name}</td>
                  <td className="p-3 text-right tabular-nums text-accent">{p.score}</td>
                  <td className="p-3 text-right text-foreground/50">{new Date(p.created_at).toLocaleDateString("it-IT")}</td>
                  <td className="p-3 text-right"><button onClick={() => deletePlayer(p)} className="text-xs text-foreground/40 hover:text-accent">elimina</button></td>
                </tr>
              ))}
              {!players.length && <tr><td colSpan={4} className="p-6 text-foreground/50">nessun giocatore</td></tr>}
            </tbody>
          </table>
        </Card>
      )}

      {tab === "idee" && (
        <>
          <form onSubmit={addIdea} className="flex gap-2 flex-wrap">
            <input placeholder="idea" value={newIdea.idea_text} onChange={(e) => setNewIdea({ ...newIdea, idea_text: e.target.value })} className={cn(inputCls, "flex-1 min-w-[160px]")} maxLength={300} />
            <input placeholder="autore" value={newIdea.author} onChange={(e) => setNewIdea({ ...newIdea, author: e.target.value })} className={cn(inputCls, "w-40")} maxLength={80} />
            <button className="bg-foreground text-background px-4 text-sm">aggiungi</button>
          </form>
          <Card>
            <table className="w-full text-sm">
              <thead className="text-xs text-foreground/50 text-left"><tr className="border-b border-foreground/10"><th className="p-3 w-12">pos</th><th className="p-3">idea</th><th className="p-3">autore</th><th className="p-3 w-20 text-center">sposta</th><th className="p-3" /></tr></thead>
              <tbody>
                {ideas.map((idea, i) => (
                  <tr key={idea.id} className="border-b border-foreground/5">
                    <td className="p-3 text-accent tabular-nums">{idea.rank}°</td>
                    <td className="p-3">{idea.idea_text}</td>
                    <td className="p-3 text-foreground/60">{idea.author}</td>
                    <td className="p-3 text-center whitespace-nowrap">
                      <button onClick={() => moveIdea(i, -1)} disabled={i === 0} aria-label="sposta su" className="px-1 disabled:opacity-20">▲</button>
                      <button onClick={() => moveIdea(i, 1)} disabled={i === ideas.length - 1} aria-label="sposta giù" className="px-1 disabled:opacity-20">▼</button>
                    </td>
                    <td className="p-3 text-right"><button onClick={() => deleteIdea(idea)} className="text-xs text-foreground/40 hover:text-accent">elimina</button></td>
                  </tr>
                ))}
                {!ideas.length && <tr><td colSpan={5} className="p-6 text-foreground/50">nessuna idea</td></tr>}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
