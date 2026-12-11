"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export type OrderRow = {
  id: string;
  token: string;
  customerName: string;
  customerEmail: string;
  status: "PENDING" | "PAID" | "FULFILLED" | "CANCELLED";
  totalCents: number;
  currency: string;
  createdAt: string;
  galleryTitle: string;
  galleryId: string;
  items: { id: string; label: string; kind: "DOWNLOAD" | "PRINT"; quantity: number; unitCents: number; photoId: string }[];
};

const STATUS_STYLE: Record<OrderRow["status"], string> = {
  PENDING: "bg-amber-50 text-amber-800",
  PAID: "bg-accent-soft text-accent-deep",
  FULFILLED: "bg-emerald-50 text-emerald-800",
  CANCELLED: "bg-paper-deep text-ink-mute",
};

export function OrdersList({ orders, showGallery = false }: { orders: OrderRow[]; showGallery?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function setStatus(id: string, status: "FULFILLED" | "CANCELLED") {
    if (status === "CANCELLED" && !confirm("Cancel this order? The buyer will lose access to its downloads.")) return;
    setBusy(id);
    try {
      await api(`/api/studio/orders/${id}`, { method: "PATCH", body: { status } });
      toast(status === "FULFILLED" ? "Marked as fulfilled" : "Order cancelled", "success");
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  if (!orders.length) {
    return (
      <div className="card px-6 py-14 text-center">
        <p className="font-serif text-xl">No orders yet</p>
        <p className="mt-2 text-sm text-ink-soft">Purchases from your galleries appear here.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-4">
      {orders.map((o) => (
        <li key={o.id} className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-4">
            <span className={`badge ${STATUS_STYLE[o.status]}`}>{o.status.toLowerCase()}</span>
            <div className="min-w-0">
              <p className="font-medium">{o.customerName}</p>
              <p className="text-xs text-ink-mute" suppressHydrationWarning>
                <a className="hover:underline" href={`mailto:${o.customerEmail}`}>{o.customerEmail}</a> · {formatDate(o.createdAt, true)}
                {showGallery && (
                  <> · <Link className="hover:underline" href={`/studio/galleries/${o.galleryId}`}>{o.galleryTitle}</Link></>
                )}
              </p>
            </div>
            <p className="ml-auto font-serif text-xl">{formatMoney(o.totalCents, o.currency)}</p>
          </div>
          <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row">
            <ul className="flex-1 space-y-2">
              {o.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 text-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/img/${i.photoId}/thumb`} alt="" className="h-10 w-10 rounded object-cover" loading="lazy" />
                  <span className="flex-1">
                    {i.label}
                    {i.kind === "PRINT" && <span className="text-ink-mute"> × {i.quantity}</span>}
                  </span>
                  <span className="text-ink-soft">{formatMoney(i.unitCents * i.quantity, o.currency)}</span>
                </li>
              ))}
            </ul>
            <div className="flex shrink-0 flex-row items-start gap-2 sm:flex-col sm:items-end">
              {o.status === "PAID" && o.items.some((i) => i.kind === "PRINT") && (
                <button className="btn-primary btn-sm" disabled={busy === o.id} onClick={() => setStatus(o.id, "FULFILLED")}>Mark fulfilled</button>
              )}
              {(o.status === "PENDING" || o.status === "PAID") && (
                <button className="btn-ghost btn-sm" disabled={busy === o.id} onClick={() => setStatus(o.id, "CANCELLED")}>Cancel</button>
              )}
              <a className="text-xs text-ink-mute hover:text-ink" href={`/order/${o.token}`} target="_blank" rel="noreferrer">Buyer&apos;s order page ↗</a>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
