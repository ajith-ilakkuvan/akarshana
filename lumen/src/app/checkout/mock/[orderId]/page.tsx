import type { Metadata } from "next";
import { MockPay } from "@/components/MockPay";
import { StatusScreen } from "@/components/StatusScreen";
import { db } from "@/lib/db";
import { mockCheckoutEnabled } from "@/lib/env";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Test checkout", robots: { index: false, follow: false } };

export default async function MockCheckout({ params, searchParams }: { params: { orderId: string }; searchParams: { token?: string } }) {
  if (!mockCheckoutEnabled()) {
    return <StatusScreen eyebrow="Checkout" title="Not available">The test checkout is turned off on this server.</StatusScreen>;
  }
  const order = await db.order.findUnique({
    where: { id: params.orderId },
    include: { items: true, gallery: { select: { slug: true, title: true, studio: { select: { name: true } } } } },
  });
  if (!order || !searchParams.token || order.token !== searchParams.token) {
    return <StatusScreen eyebrow="Checkout" title="Order not found">This checkout link is invalid.</StatusScreen>;
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <b>Test mode.</b> Stripe isn&apos;t configured, so this page stands in for it. No card is charged.
        </div>
        <div className="card p-6 shadow-sm sm:p-8">
          <p className="eyebrow">{order.gallery.studio.name}</p>
          <h1 className="mt-2 font-serif text-3xl">Checkout</h1>
          <ul className="mt-6 divide-y divide-line text-sm">
            {order.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-4 py-2.5">
                <span>{i.label}{i.quantity > 1 && <span className="text-ink-mute"> × {i.quantity}</span>}</span>
                <span className="tabular-nums">{formatMoney(i.unitCents * i.quantity, order.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-baseline justify-between border-t border-line pt-4">
            <span className="text-sm">Total</span>
            <span className="font-serif text-2xl">{formatMoney(order.totalCents, order.currency)}</span>
          </div>
          <p className="mt-1 text-xs text-ink-mute">{order.customerName} · {order.customerEmail}</p>
          {order.status === "PENDING" ? (
            <MockPay orderId={order.id} token={order.token} gallerySlug={order.gallery.slug} />
          ) : (
            <a className="btn-primary mt-6 w-full" href={`/order/${order.token}`}>This order is {order.status.toLowerCase()} — view it</a>
          )}
        </div>
      </div>
    </main>
  );
}
