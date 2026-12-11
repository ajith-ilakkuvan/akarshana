import Link from "next/link";
import { OrdersList, type OrderRow } from "@/components/studio/OrdersList";
import { requireStudioPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { currency } from "@/lib/env";

export const metadata = { title: "Orders" };
export const dynamic = "force-dynamic";

const FILTERS = ["ALL", "PAID", "PENDING", "FULFILLED", "CANCELLED"] as const;
type Filter = (typeof FILTERS)[number];

export default async function OrdersPage({ searchParams }: { searchParams: { status?: string } }) {
  const studio = await requireStudioPage();
  const filter: Filter = (FILTERS as readonly string[]).includes(searchParams.status ?? "") ? (searchParams.status as Filter) : "ALL";
  const orders = await db.order.findMany({
    where: { gallery: { studioId: studio.id }, ...(filter !== "ALL" ? { status: filter } : {}) },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { items: true, gallery: { select: { id: true, title: true } } },
  });
  const revenue = await db.order.aggregate({
    where: { gallery: { studioId: studio.id }, status: { in: ["PAID", "FULFILLED"] } },
    _sum: { totalCents: true },
    _count: true,
  });

  const rows: OrderRow[] = orders.map((o) => ({
    id: o.id,
    token: o.token,
    customerName: o.customerName,
    customerEmail: o.customerEmail,
    status: o.status,
    totalCents: o.totalCents,
    currency: o.currency,
    createdAt: o.createdAt.toISOString(),
    galleryTitle: o.gallery.title,
    galleryId: o.gallery.id,
    items: o.items.map((i) => ({ id: i.id, label: i.label, kind: i.kind, quantity: i.quantity, unitCents: i.unitCents, photoId: i.photoId })),
  }));

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Print store</p>
          <h1 className="mt-2 font-serif text-4xl tracking-tight">Orders</h1>
        </div>
        <div className="text-right">
          <p className="font-serif text-3xl">{formatMoney(revenue._sum.totalCents ?? 0, currency())}</p>
          <p className="text-xs text-ink-mute">from {revenue._count} paid order{revenue._count === 1 ? "" : "s"}</p>
        </div>
      </div>
      <div className="mb-6 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={f === "ALL" ? "/studio/orders" : `/studio/orders?status=${f}`}
            className={`rounded-full px-3.5 py-1.5 text-xs transition ${filter === f ? "bg-ink text-paper" : "bg-paper-deep text-ink-soft hover:text-ink"}`}
          >
            {f === "ALL" ? "All" : f.charAt(0) + f.slice(1).toLowerCase()}
          </Link>
        ))}
      </div>
      <OrdersList orders={rows} showGallery />
    </div>
  );
}
