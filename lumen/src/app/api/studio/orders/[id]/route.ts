import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { z } from "zod";

type Ctx = { params: { id: string } };

// Studios fulfil or cancel. Only the payment webhook (or mock checkout) marks an order PAID.
const ALLOWED: Record<string, string[]> = {
  FULFILLED: ["PAID"],
  CANCELLED: ["PENDING", "PAID"],
};

const schema = z.object({ status: z.enum(["FULFILLED", "CANCELLED"]) });

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const studioId = await requireStudioApi();
  const { status } = await parseJson(req, schema);
  const order = await db.order.findFirst({ where: { id: params.id, gallery: { studioId } } });
  if (!order) throw new HttpError(404, "Order not found.");
  if (!ALLOWED[status]!.includes(order.status)) {
    throw new HttpError(409, `A ${order.status.toLowerCase()} order can't be marked ${status.toLowerCase()}.`);
  }
  await db.order.update({
    where: { id: order.id },
    data: { status, ...(status === "FULFILLED" ? { fulfilledAt: new Date() } : {}) },
  });
  return json({ ok: true });
});
