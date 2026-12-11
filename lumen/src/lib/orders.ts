import type { Gallery, Prisma } from "@prisma/client";
import { z } from "zod";
import { FEATURES } from "./config";
import { db } from "./db";
import { appUrl, currency, mockCheckoutEnabled } from "./env";
import { HttpError, withExtension } from "./http";
import { randomToken } from "./ids";
import { stripe } from "./stripe";
import type { checkoutSchema } from "./validation";

type CheckoutInput = z.infer<typeof checkoutSchema>;

/**
 * Build an order from a client cart. Every price comes from the database;
 * anything the client sends besides ids and quantities is ignored.
 */
export async function createOrder(gallery: Gallery, input: CheckoutInput) {
  const photoIds = Array.from(new Set(input.items.map((i) => i.photoId)));
  const photos = await db.photo.findMany({
    where: { galleryId: gallery.id, id: { in: photoIds } },
    select: { id: true, filename: true },
  });
  const photoById = new Map(photos.map((p) => [p.id, p]));

  const products = await db.printProduct.findMany({ where: { studioId: gallery.studioId, active: true } });
  const productById = new Map(products.map((p) => [p.id, p]));

  const items: Prisma.OrderItemCreateWithoutOrderInput[] = [];
  const seenDownloads = new Set<string>();
  const printIndex = new Map<string, number>();

  for (const item of input.items) {
    const photo = photoById.get(item.photoId);
    if (!photo) throw new HttpError(400, "A photo in your cart is no longer available.");

    if (item.kind === "DOWNLOAD") {
      if (gallery.downloadPolicy !== "PAID") throw new HttpError(400, "Downloads are not sold in this gallery.");
      if (seenDownloads.has(photo.id)) continue; // a download only needs buying once
      seenDownloads.add(photo.id);
      items.push({
        photo: { connect: { id: photo.id } },
        kind: "DOWNLOAD",
        quantity: 1,
        unitCents: gallery.downloadPrice,
        label: `Digital download · ${withExtension(photo.filename, "")}`,
      });
    } else {
      if (!FEATURES.prints) throw new HttpError(400, "Prints aren't available right now.");
      const product = item.productId ? productById.get(item.productId) : undefined;
      if (!product) throw new HttpError(400, "A print option in your cart is no longer available.");
      const key = `${photo.id}:${product.id}`;
      const existing = printIndex.get(key);
      if (existing !== undefined) {
        const it = items[existing]!;
        it.quantity = Math.min(99, (it.quantity ?? 1) + item.quantity);
        continue;
      }
      printIndex.set(key, items.length);
      items.push({
        photo: { connect: { id: photo.id } },
        kind: "PRINT",
        product: { connect: { id: product.id } },
        quantity: item.quantity,
        unitCents: product.priceCents,
        label: `${product.name} · ${withExtension(photo.filename, "")}`,
      });
    }
  }

  if (!items.length) throw new HttpError(400, "Your cart is empty.");
  const totalCents = items.reduce((sum, i) => sum + i.unitCents * (i.quantity ?? 1), 0);

  return db.order.create({
    data: {
      gallery: { connect: { id: gallery.id } },
      token: randomToken(),
      customerName: input.name,
      customerEmail: input.email,
      totalCents,
      currency: currency(),
      items: { create: items },
    },
    include: { items: true },
  });
}

type CreatedOrder = Awaited<ReturnType<typeof createOrder>>;

/** Returns the URL the browser should go to next. */
export async function startCheckout(order: CreatedOrder, gallery: Gallery): Promise<string> {
  // A zero total (e.g. free products) needs no payment provider.
  if (order.totalCents === 0) {
    await markOrderPaid(order.id);
    return `/order/${order.token}`;
  }

  const s = stripe();
  if (s) {
    const session = await s.checkout.sessions.create({
      mode: "payment",
      customer_email: order.customerEmail,
      client_reference_id: order.id,
      metadata: { orderId: order.id },
      line_items: order.items.map((i) => ({
        quantity: i.quantity,
        price_data: {
          currency: order.currency,
          unit_amount: i.unitCents,
          product_data: { name: i.label.slice(0, 250) },
        },
      })),
      success_url: `${appUrl()}/order/${order.token}?from=checkout`,
      cancel_url: `${appUrl()}/g/${gallery.slug}?checkout=cancelled`,
    });
    await db.order.update({ where: { id: order.id }, data: { stripeSessionId: session.id } });
    if (!session.url) throw new HttpError(502, "Stripe did not return a checkout URL.");
    return session.url;
  }

  if (!mockCheckoutEnabled()) throw new HttpError(503, "Payments are not configured for this studio yet.");
  return `/checkout/mock/${order.id}?token=${encodeURIComponent(order.token)}`;
}

/** Idempotent: only a PENDING order moves to PAID. */
export async function markOrderPaid(orderId: string, stripeSessionId?: string) {
  await db.order.updateMany({
    where: { id: orderId, status: "PENDING", ...(stripeSessionId ? { stripeSessionId } : {}) },
    data: { status: "PAID", paidAt: new Date() },
  });
}

/** A buyer may download a photo when it is part of a paid (or fulfilled) order. */
export async function paidOrderForToken(token: string) {
  const order = await db.order.findUnique({
    where: { token },
    include: { items: { include: { photo: true } }, gallery: { select: { id: true, title: true, slug: true } } },
  });
  if (!order) throw new HttpError(404, "Order not found.");
  if (order.status !== "PAID" && order.status !== "FULFILLED") {
    throw new HttpError(402, "This order has not been paid yet.");
  }
  return order;
}
