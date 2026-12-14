import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";

const VISITOR_KEY = "superfluo-visitor";

function visitorId() {
  let id = localStorage.getItem(VISITOR_KEY);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(VISITOR_KEY, id); }
  return id;
}

/** Records each page view so the admin can see who visited the site and when. */
export default function SiteTracker() {
  const { pathname } = useLocation();
  const { user, loading } = useAuth();
  useEffect(() => {
    if (loading || pathname.startsWith("/admin")) return;
    supabase.from("site_visits").insert({ path: pathname.slice(0, 250), visitor_id: visitorId(), user_id: user?.id ?? null }).then(() => {});
  }, [pathname, user?.id, loading]);
  return null;
}
