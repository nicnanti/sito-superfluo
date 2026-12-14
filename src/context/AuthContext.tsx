import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type Profile = {
  user_id: string;
  nickname: string;
  avatar_url: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  address_line: string | null;
  city: string | null;
  postal_code: string | null;
  province: string | null;
  country: string | null;
};

type AuthCtx = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (uid: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", uid)
      .maybeSingle();
    setProfile((data as Profile) ?? null);
  };

  const refreshProfile = async () => {
    if (user) await loadProfile(user.id);
  };

  useEffect(() => {
    // 1) listener BEFORE getSession
    const { data: sub } = supabase.auth.onAuthStateChange((event, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        // defer to avoid recursion
        setTimeout(() => {
          loadProfile(sess.user.id);
          if (event === "SIGNED_IN") {
            const key = `superfluo-login-logged-${sess.user.id}`;
            const last = Number(sessionStorage.getItem(key) ?? 0);
            if (Date.now() - last > 60_000) {
              sessionStorage.setItem(key, String(Date.now()));
              supabase.from("login_events").insert({ user_id: sess.user.id }).then(() => {});
            }
            if (localStorage.getItem("superfluo-camicazze-pending")) {
              supabase.rpc("claim_camicazze_discount").then(({ error }) => {
                if (!error) {
                  localStorage.removeItem("superfluo-camicazze-pending");
                  window.dispatchEvent(new Event("superfluo-discount-changed"));
                }
              });
            }
          }
        }, 0);
      } else {
        setProfile(null);
      }
    });

    // 2) initial session
    supabase.auth.getSession().then(({ data: { session: sess } }) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) loadProfile(sess.user.id).finally(() => setLoading(false));
      else setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null);
  };

  return (
    <Ctx.Provider value={{ session, user, profile, loading, refreshProfile, signOut }}>
      {children}
    </Ctx.Provider>
  );
};

export const useAuth = () => useContext(Ctx);
