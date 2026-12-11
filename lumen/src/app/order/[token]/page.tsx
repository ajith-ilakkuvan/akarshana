import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { StatusScreen } from "@/components/StatusScreen";
import { AutoRefresh } from "@/components/AutoRefresh";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function OrderPage({ params }: { params: { token: string } }) {
  const order = await db.order.findUnique({
    where: { token: params.token },
    include: {
      items: { include: { photo: { select: { id: true, filename: true } } } },
      gallery: { select: { title: true, slug: true, studio: { select: { name: true } } } },
    },
  });
  if (!order) {
    return (
      <StatusScreen eyebrow="Order" title="We couldn't find that order">
        Check the link in your confirmation, or contact the studio.
      </StatusScreen>
    );
  }

  const hasPrints = order.items.some((i) => i.kind === "PRINT");
  const paid = order.status === "PAID" || order.status === "FULFILLED";
  const photos = Array.from(new Map(order.items.map((i) => [i.photo.id, i.photo])).values());

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 py-6">
        <p className="font-serif text-lg">{order.gallery.studio.name}</p>
        <a href={`/g/${order.gallery.slug}`} className="text-sm text-ink-mute hover:text-ink">← Back to gallery</a>
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-20">
        <div className="animate-rise">
          <p className="eyebrow">Order · {formatDate(order.createdAt, true)}</p>
          <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">
            {order.status === "PENDING" && "Confirming your payment…"}
            {order.status === "PAID" && `Thank you, ${order.customerName.split(" ")[0]}.`}
            {order.status === "FULFILLED" && "Your order is complete."}
            {order.status === "CANCELLED" && "This order was cancelled."}
          </h1>
          <p className="mt-3 text-ink-soft">
            {order.status === "PENDING" && "This usually takes a few seconds. This page refreshes by itself."}
            {order.status === "PAID" && <>Your photos are ready below.{hasPrints && " The studio will prepare your prints."} Bookmark this page — it&apos;s your private link to these downloads.</>}
            {order.status === "FULFILLED" && (hasPrints ? "The studio has fulfilled your prints. " : "") + "Your downloads stay available here."}
            {order.status === "CANCELLED" && "No downloads are available for this order. Contact the studio if this is unexpected."}
          </p>
          {order.status === "PENDING" && <AutoRefresh seconds={3} />}
        </div>

        {paid && photos.length > 0 && (
          <section className="mt-10">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif text-2xl">Your photos</h2>
              {photos.length > 1 && (
                <a className="btn-primary btn-sm" href={`/api/orders/${order.token}/zip`}>Download all</a>
              )}
            </div>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {photos.map((p) => (
                <li key={p.id} className="card overflow-hidden">
                  
                  <div className="aspect-[4/3] bg-paper-deep">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/img/${p.id}/thumb?order=${order.token}`} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </div>
                  <div className="flex items-center gap-2 p-3">
                    <span className="min-w-0 flex-1 truncate text-xs text-ink-soft" title={p.filename}>{p.filename}</span>
                    <a className="btn-ghost btn-sm shrink-0" href={`/api/orders/${order.token}/download/${p.id}`}>Download</a>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-mute">Full-resolution originals, without watermark.</p>
          </section>
        )}

        <section className="card mt-10 p-6">
          <h2 className="font-serif text-xl">Summary</h2>
          <ul className="mt-4 divide-y divide-line text-sm">
            {order.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-4 py-2.5">
                <span>{i.label}{i.kind === "PRINT" && <span className="text-ink-mute"> × {i.quantity}</span>}</span>
                <span className="tabular-nums">{formatMoney(i.unitCents * i.quantity, order.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-line pt-3">
            <span className="font-medium">Total</span>
            <span className="font-serif text-xl">{formatMoney(order.totalCents, order.currency)}</span>
          </div>
          <p className="mt-4 text-xs text-ink-mute">Receipt for {order.customerName} · {order.customerEmail}</p>
        </section>
        <div className="mt-16 flex justify-center opacity-50"><Logo /></div>
      </main>
    </div>
  );
}
