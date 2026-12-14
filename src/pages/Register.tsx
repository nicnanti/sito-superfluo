import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import TopBar from "@/components/TopBar";

const Register = () => {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const nick = nickname.trim();
    if (nick.length < 2) { setError("nickname troppo corto"); return; }
    if (password.length < 6) { setError("password minimo 6 caratteri"); return; }

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        data: { nickname: nick },
      },
    });
    setLoading(false);
    if (error) {
      setError(error.message === "User already registered" ? "email già registrata" : error.message);
      return;
    }
    if (!data.session) { setSent(true); return; }
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar />
      <div className="flex-1 flex items-center justify-center px-6">
        {sent ? (
          <div className="w-full max-w-sm flex flex-col gap-4 text-sm text-foreground">
            <h1 className="text-2xl tracking-tight">controlla la tua email</h1>
            <p className="text-foreground/70">ti abbiamo mandato un link per confermare l'account. dopo la conferma sei dentro (e se hai investito il camicazze, lo sconto ti aspetta).</p>
            <Link to="/login" className="text-accent hover:underline">vai all'accesso</Link>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="w-full max-w-sm flex flex-col gap-5">
          <h1 className="text-2xl text-foreground tracking-tight mb-2">registrati</h1>

          <div>
            <label className="block text-[10px] tracking-widest uppercase text-foreground/50 mb-1">nickname</label>
            <input
              type="text"
              required
              maxLength={20}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full bg-transparent border border-foreground/30 px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block text-[10px] tracking-widest uppercase text-foreground/50 mb-1">email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-transparent border border-foreground/30 px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block text-[10px] tracking-widest uppercase text-foreground/50 mb-1">password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-transparent border border-foreground/30 px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
            />
          </div>

          {error && <p className="text-xs text-accent">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-accent text-background py-2.5 text-sm tracking-widest uppercase hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {loading ? "creazione..." : "crea account"}
          </button>

          <p className="text-xs text-foreground/60 text-center">
            hai già un account?{" "}
            <Link to="/login" className="text-accent hover:underline">accedi</Link>
          </p>
        </form>
        )}
      </div>
    </div>
  );
};

export default Register;
