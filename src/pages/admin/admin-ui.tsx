export const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }) : "—");
export const euro = (c?: number | null) => `€ ${((c ?? 0) / 100).toFixed(2).replace(".", ",")}`;
export const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-background border border-foreground/10 ${className}`}>{children}</div>
);
export const inputCls = "w-full bg-background border border-foreground/20 px-3 py-2 text-sm text-foreground outline-none focus:border-accent";
export const Label = ({ children }: { children: React.ReactNode }) => (
  <span className="block text-xs text-foreground/60 mb-1">{children}</span>
);
