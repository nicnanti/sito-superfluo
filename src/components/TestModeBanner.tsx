import { isStripeTestMode } from "@/lib/stripe";

/** Visibile solo con una chiave pubblica pk_test_: in produzione (pk_live_) non compare. */
export function TestModeBanner() {
  if (!isStripeTestMode) return null;
  return (
    <div className="w-full bg-accent/10 border-b border-accent/30 px-4 py-2 text-center text-xs text-foreground">
      pagamenti in modalità test: nessun addebito reale. carta di prova 4242 4242 4242 4242, data futura, cvc qualsiasi.
    </div>
  );
}
