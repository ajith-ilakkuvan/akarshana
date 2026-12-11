import { timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { mockCheckoutEnabled } from "@/lib/env";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { markOrderPaid } from "@/lib/orders";
import { z } from "zod";

type Ctx = { params: { orderId: string } };

const schema = z.object({ token: z.string().min(10).max(100), action: z.enum(["pay", "cancel"]) });

/**
 * Stand-in for Stripe when STRIPE_SECRET_KEY is empty. Disabled in production
 * unless ALLOW_MOCK_CHECKOUT=true. Requires the order's secret token.
 */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  if (!mockCheckoutEnabled()) throw new HttpError(404, "Not found.");
  const { token, action } = await parseJson(req, schema);
  const order = await db.order.findUnique({ where: { id: params.orderId } });
  const a = Buffer.from(order?.token ?? "");
  const b = Buffer.from(token);
  if (!order || a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(404, "Order not found.");
  if (action === "pay") {
    await markOrderPaid(order.id);
  } else {
    await db.order.updateMany({ where: { id: order.id, status: "PENDING" }, data: { status: "CANCELLED" } });
  }
  return json({ ok: true, token: order.token });
});
