// Avviso "modifiche non salvate" condiviso fra editor e pannello admin (cambio tab, chiusura pagina).
let dirty = false;

export const setAdminDirty = (value: boolean) => { dirty = value; };
export const isAdminDirty = () => dirty;

/** true se si può uscire (niente da salvare, oppure l'utente conferma di perdere le modifiche). */
export function confirmLeave(): boolean {
  if (!dirty) return true;
  const ok = window.confirm("hai modifiche non salvate. uscire senza salvare?");
  if (ok) dirty = false;
  return ok;
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (e) => {
    if (!dirty) return;
    e.preventDefault();
    e.returnValue = "";
  });
}
