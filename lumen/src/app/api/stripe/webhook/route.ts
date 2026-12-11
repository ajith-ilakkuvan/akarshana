import type Stripe from "stripe";
import { db } from "@/lib/db";
import { stripeWebhookSecret } from "@/lib/env";
import { errorJson, json } from "@/lib/http";
import { markOrderPaid } from "@/lib/orders";
import { stripe } from "@/lib/stripe";

export const runtime = "nodejs";

/** The only place a Stripe order becomes PAID. The signature is always verified. */
export async function POST(req: Request) {
  const s = stripe();
  const secret = stripeWebhookSecret();
  if (!s || !secret) return errorJson(503, "Stripe is not configured");

  const signature = req.headers.get("stripe-signature");
  if (!signature) return errorJson(400, "Missing signature");
  const raw = await req.text();

  let event: Stripe.Event;
  try {
    event = s.webhooks.constructEvent(raw, signature, secret);
  } catch {
    return errorJson(400, "Invalid signature");
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        const orderId = session.metadata?.orderId ?? session.client_reference_id;
        if (orderId && session.payment_status === "paid") await markOrderPaid(orderId, session.id);
        break;
      }
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed": {
        const session = event.data.object;
        await db.order.updateMany({
          where: { stripeSessionId: session.id, status: "PENDING" },
          data: { status: "CANCELLED" },
        });
        break;
      }
    }
  } catch (e) {
    console.error("webhook handling failed", e);
    return errorJson(500, "Webhook handling failed"); // Stripe retries
  }
  return json({ received: true });
}
