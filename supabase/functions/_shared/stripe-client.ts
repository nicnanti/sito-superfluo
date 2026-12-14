import Stripe from "npm:stripe@23.2.0";
import { env } from "./http.ts";

export { Stripe };

/** Client Stripe con la chiave dell'account. Test o live dipende solo dal prefisso (sk_test_ / sk_live_). */
export function stripeClient(): Stripe {
  return new Stripe(env("STRIPE_SECRET_KEY"), {
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 2,
    appInfo: { name: "superfluo" },
  });
}

export const isLiveKey = () => env("STRIPE_SECRET_KEY").startsWith("sk_live_");
export const cryptoProvider = Stripe.createSubtleCryptoProvider();
