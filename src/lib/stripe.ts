import { loadStripe, type Stripe } from "@stripe/stripe-js";

const publishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;

/** Modalità test: decisa solo dalla chiave pubblica (pk_test_ / pk_live_). */
export const isStripeTestMode = !!publishableKey?.startsWith("pk_test_");
export const isStripeConfigured = !!publishableKey && /^pk_(test|live)_/.test(publishableKey);

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!isStripeConfigured) return Promise.reject(new Error("pagamenti non configurati: manca VITE_STRIPE_PUBLISHABLE_KEY"));
  stripePromise ??= loadStripe(publishableKey!);
  return stripePromise;
}
