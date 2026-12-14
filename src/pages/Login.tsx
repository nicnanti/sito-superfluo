import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import TopBar from "@/components/TopBar";

const Login = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    setLoading(false);
    if (error) {
      setError(error.message === "Invalid login credentials" ? "email o password errati" : error.message);
      return;
    }
    navigate(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar />
      <div className="flex-1 flex items-center justify-center px-6">
        <form onSubmit={handleSubmit} className="w-full max-w-sm flex flex-col gap-5">
          <h1 className="text-2xl text-foreground tracking-tight mb-2">accedi</h1>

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
            {loading ? "accesso..." : "entra"}
          </button>

          <p className="text-xs text-foreground/60 text-center">
            non hai un account?{" "}
            <Link to="/register" className="text-accent hover:underline">registrati</Link>
          </p>
        </form>
      </div>
    </div>
  );
};

export default Login;
