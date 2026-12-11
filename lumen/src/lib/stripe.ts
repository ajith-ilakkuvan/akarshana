import Stripe from "stripe";
import { stripeKey } from "./env";

let client: Stripe | null = null;

/** Stripe client, or null when STRIPE_SECRET_KEY is empty (mock checkout mode). */
export function stripe(): Stripe | null {
  const key = stripeKey();
  if (!key) return null;
  if (!client) client = new Stripe(key, { appInfo: { name: "Lumen" } });
  return client;
}
