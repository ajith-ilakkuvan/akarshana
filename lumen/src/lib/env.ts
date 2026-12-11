/**
 * Server-only environment access. Nothing here may be imported from a client
 * component: secrets are read lazily so they never end up in a bundle.
 */

function read(name: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v.trim() === "" ? undefined : v.trim();
}

let cachedSecret: Uint8Array | null = null;

/** Signing key for sessions and PIN cookies. Throws loudly when missing or short. */
export function sessionSecret(): Uint8Array {
  if (cachedSecret) return cachedSecret;
  const s = read("SESSION_SECRET");
  if (!s || s.length < 32) {
    throw new Error(
      "SESSION_SECRET is missing or shorter than 32 characters. " +
        "Set it in .env (generate one with: openssl rand -base64 48).",
    );
  }
  cachedSecret = new TextEncoder().encode(s);
  return cachedSecret;
}

export function appUrl(): string {
  return (read("APP_URL") ?? "http://localhost:3000").replace(/\/+$/, "");
}

export function currency(): string {
  return (read("CURRENCY") ?? "usd").toLowerCase();
}

export function stripeKey(): string | undefined {
  return read("STRIPE_SECRET_KEY");
}

export function stripeWebhookSecret(): string | undefined {
  return read("STRIPE_WEBHOOK_SECRET");
}

export const isProduction = process.env.NODE_ENV === "production";

/** The mock checkout exists only for local testing without Stripe keys. */
export function mockCheckoutEnabled(): boolean {
  if (stripeKey()) return false;
  return !isProduction || read("ALLOW_MOCK_CHECKOUT") === "true";
}

export function env(name: string): string | undefined {
  return read(name);
}
