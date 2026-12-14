import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";

type Idea = {
  id: string;
  rank: number;
  idea_text: string;
  author: string;
};

type VoteAgg = { avg: number; count: number; myVote?: number };

const MIN_VOTE = 1;
const MAX_VOTE = 67;

const IdeeWidget = () => {
  const { user } = useAuth();
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [agg, setAgg] = useState<Record<string, VoteAgg>>({});
  const [pending, setPending] = useState<Record<string, number>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadAll = async () => {
    const { data: ideasData } = await supabase
      .from("idee_di_merda")
      .select("id, rank, idea_text, author")
      .order("rank", { ascending: true })
      .limit(50);
    const list = ideasData ?? [];
    setIdeas(list);

    const { data: votesData } = await supabase
      .from("idea_votes")
      .select("idea_id, vote, user_id");

    const map: Record<string, VoteAgg> = {};
    for (const idea of list) {
      const votes = (votesData ?? []).filter((v) => v.idea_id === idea.id);
      const sum = votes.reduce((a, v) => a + v.vote, 0);
      const my = user ? votes.find((v) => v.user_id === user.id)?.vote : undefined;
      map[idea.id] = {
        avg: votes.length ? sum / votes.length : 0,
        count: votes.length,
        myVote: my,
      };
    }
    setAgg(map);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleVote = async (ideaId: string) => {
    if (!user) return;
    setSavingId(ideaId);
    const value = pending[ideaId] ?? agg[ideaId]?.myVote ?? Math.round((MIN_VOTE + MAX_VOTE) / 2);
    await supabase
      .from("idea_votes")
      .upsert(
        { user_id: user.id, idea_id: ideaId, vote: value },
        { onConflict: "user_id,idea_id" }
      );
    await loadAll();
    setSavingId(null);
  };

  return (
    <div className="flex flex-col h-full p-4">
      <p className="text-sm md:text-base text-accent leading-tight mb-2 shrink-0">
        "bro devi assolutamente fare la maglietta per...
      </p>
      <p className="text-[9px] tracking-widest uppercase text-foreground/40 mb-2 shrink-0">
        {user ? `vota da ${MIN_VOTE} a ${MAX_VOTE}` : (
          <>
            <Link to="/login" className="text-accent hover:underline">accedi</Link> per votare
          </>
        )}
      </p>

      <div className="flex-1 overflow-y-auto min-h-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] scrollbar-none divide-y divide-accent/20 border-t border-accent/30">
        {ideas.map((idea) => {
          const a = agg[idea.id] ?? { avg: 0, count: 0 };
          const current = pending[idea.id] ?? a.myVote ?? Math.round((MIN_VOTE + MAX_VOTE) / 2);
          return (
            <div key={idea.id} className="py-2">
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-[11px] text-accent tabular-nums shrink-0">
                  {idea.rank}°
                </span>
                <span className="text-[11px] text-foreground leading-tight">
                  "{idea.idea_text}"
                </span>
              </div>
              <div className="flex items-center gap-2 pl-5">
                <input
                  type="range"
                  min={MIN_VOTE}
                  max={MAX_VOTE}
                  value={current}
                  disabled={!user}
                  onChange={(e) =>
                    setPending({ ...pending, [idea.id]: parseInt(e.target.value) })
                  }
                  className="flex-1 accent-accent disabled:opacity-40 h-1"
                />
                <span className="text-[10px] text-accent tabular-nums w-6 text-right">
                  {current}
                </span>
                {user && (
                  <button
                    onClick={() => handleVote(idea.id)}
                    disabled={savingId === idea.id}
                    className="text-[9px] tracking-widest uppercase text-accent hover:underline disabled:opacity-40"
                  >
                    {savingId === idea.id ? "..." : a.myVote !== undefined ? "ok" : "vota"}
                  </button>
                )}
              </div>
              <div className="pl-5 pt-0.5 text-[9px] tracking-widest uppercase text-foreground/40">
                media {a.avg.toFixed(1)} · {a.count} voti
              </div>
            </div>
          );
        })}
        {ideas.length === 0 && (
          <p className="text-[10px] text-foreground/30 text-center py-4">
            nessuna idea
          </p>
        )}
      </div>
    </div>
  );
};

export default IdeeWidget;
