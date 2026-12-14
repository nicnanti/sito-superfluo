import { useEffect, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type Profile as ProfileRow } from "@/context/AuthContext";
import TopBar from "@/components/TopBar";

type Form = Pick<ProfileRow, "nickname" | "first_name" | "last_name" | "phone" | "address_line" | "city" | "postal_code" | "province" | "country">;
const FIELDS: { key: keyof Form; label: string; wide?: boolean; max: number; type?: string }[] = [
  { key: "first_name", label: "nome", max: 80 },
  { key: "last_name", label: "cognome", max: 80 },
  { key: "address_line", label: "indirizzo", wide: true, max: 200 },
  { key: "city", label: "città", max: 80 },
  { key: "postal_code", label: "cap", max: 12 },
  { key: "province", label: "provincia", max: 40 },
  { key: "country", label: "paese (sigla)", max: 2 },
  { key: "phone", label: "telefono", wide: true, max: 40, type: "tel" },
];
const inputCls = "w-full bg-transparent border border-foreground/30 px-3 py-2 text-sm text-foreground outline-none focus:border-accent";

const Profile = () => {
  const { user, profile, loading, refreshProfile } = useAuth();
  const [form, setForm] = useState<Form | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!profile) return;
    setForm({
      nickname: profile.nickname, first_name: profile.first_name ?? "", last_name: profile.last_name ?? "", phone: profile.phone ?? "",
      address_line: profile.address_line ?? "", city: profile.city ?? "", postal_code: profile.postal_code ?? "",
      province: profile.province ?? "", country: profile.country ?? "IT",
    });
    setAvatarUrl(profile.avatar_url);
  }, [profile]);

  if (loading) return <div className="min-h-screen bg-background" />;
  if (!user) return <Navigate to="/login" replace />;
  if (!form) return <div className="min-h-screen bg-background"><TopBar /></div>;

  const handleAvatarUpload = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) return setError("foto troppo grande (max 5MB)");
    setUploading(true); setError("");
    const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type });
    setUploading(false);
    if (upErr) return setError(upErr.message);
    setAvatarUrl(supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setSuccess("");
    const nickname = form.nickname?.trim() ?? "";
    if (nickname.length < 2 || nickname.length > 30) return setError("il nickname deve avere tra 2 e 30 caratteri");
    setSaving(true);
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === "string" ? v.trim() || null : v]));
    const { error } = await supabase.from("profiles")
      .update({ ...clean, nickname, country: (form.country || "IT").toUpperCase(), avatar_url: avatarUrl })
      .eq("user_id", user.id);
    setSaving(false);
    if (error) return setError(error.code === "23505" ? "questo nickname è già preso" : error.message);
    setSuccess("profilo salvato");
    await refreshProfile();
  };

  return (
    <div className="min-h-screen bg-background">
      <TopBar />
      <div className="max-w-xl mx-auto px-6 py-20">
        <h1 className="text-2xl text-foreground tracking-tight mb-2">profilo</h1>
        <p className="text-xs text-foreground/50 mb-8">i dati di spedizione restano privati e servono solo a velocizzare il checkout.</p>

        <form onSubmit={handleSave} className="grid grid-cols-2 gap-4">
          <div className="col-span-2 flex items-center gap-4">
            {avatarUrl
              ? <img src={avatarUrl} alt="avatar" className="w-16 h-16 object-cover" />
              : <div className="w-16 h-16 border border-foreground/30 flex items-center justify-center text-[10px] text-foreground/40">nessuna</div>}
            <label className="text-[10px] tracking-widest uppercase text-accent cursor-pointer hover:underline">
              {uploading ? "caricamento..." : avatarUrl ? "cambia foto" : "carica foto"}
              <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => e.target.files?.[0] && handleAvatarUpload(e.target.files[0])} />
            </label>
          </div>

          <label className="col-span-2">
            <span className="block text-[10px] tracking-widest uppercase text-foreground/50 mb-1">nickname (pubblico)</span>
            <input required minLength={2} maxLength={30} value={form.nickname ?? ""} onChange={(e) => setForm({ ...form, nickname: e.target.value })} className={inputCls} />
          </label>

          <p className="col-span-2 mt-4 text-[10px] tracking-widest uppercase text-foreground/50">dati di spedizione</p>
          {FIELDS.map((f) => (
            <label key={f.key} className={f.wide ? "col-span-2" : "col-span-2 sm:col-span-1"}>
              <span className="block text-[10px] tracking-widest uppercase text-foreground/50 mb-1">{f.label}</span>
              <input type={f.type ?? "text"} maxLength={f.max} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} className={inputCls} />
            </label>
          ))}

          {error && <p className="col-span-2 text-xs text-accent">{error}</p>}
          {success && <p className="col-span-2 text-xs text-foreground/60">{success}</p>}
          <div className="col-span-2 flex gap-3 mt-2">
            <button type="submit" disabled={saving || uploading} className="flex-1 bg-foreground text-background py-2.5 text-sm tracking-widest uppercase disabled:opacity-50">
              {saving ? "salvataggio..." : "salva"}
            </button>
            <Link to="/account" className="px-4 py-2.5 text-sm tracking-widest uppercase border border-foreground/30 text-foreground">indietro</Link>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Profile;
