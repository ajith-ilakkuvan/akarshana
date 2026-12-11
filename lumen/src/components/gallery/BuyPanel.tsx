"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/Icons";
import { FEATURES } from "@/lib/config";
import { formatMoney } from "@/lib/money";
import type { CartItem } from "./Cart";
import { useUrls } from "./urls";
import type { GalleryPhoto, Product } from "./ClientGallery";

export function BuyPanel({
  photo,
  products,
  downloadPrice,
  currency,
  inCartDownload,
  onClose,
  onAdd,
}: {
  photo: GalleryPhoto;
  products: Product[];
  downloadPrice: number | null; // null when downloads aren't sold
  currency: string;
  inCartDownload: boolean;
  onClose: () => void;
  onAdd: (items: CartItem[]) => void;
}) {
  const { img } = useUrls();
  const [download, setDownload] = useState(downloadPrice !== null && !inCartDownload);
  const [qty, setQty] = useState<Record<string, number>>({});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const items: CartItem[] = [
    ...(download && downloadPrice !== null ? [{ photoId: photo.id, kind: "DOWNLOAD" as const, quantity: 1 }] : []),
    ...products.filter((p) => (qty[p.id] ?? 0) > 0).map((p) => ({ photoId: photo.id, kind: "PRINT" as const, productId: p.id, quantity: qty[p.id]! })),
  ];
  const total =
    (download && downloadPrice !== null ? downloadPrice : 0) + products.reduce((s, p) => s + p.priceCents * (qty[p.id] ?? 0), 0);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/50 backdrop-blur-sm animate-fade sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-paper shadow-2xl animate-rise sm:rounded-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={FEATURES.prints ? "Buy or order prints" : "Buy download"}>
        <div className="flex gap-4 border-b border-line p-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img(photo.id, "thumb")} alt="" className="h-20 w-20 rounded object-cover" />
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{FEATURES.prints ? "Buy / order prints" : "Buy download"}</p>
            <p className="mt-1 truncate font-serif text-xl">{photo.filename}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="self-start rounded-full p-1.5 hover:bg-paper-deep"><CloseIcon /></button>
        </div>

        <div className="space-y-1 p-5">
          {downloadPrice !== null && (
            <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-3 hover:bg-paper-deep">
              <input type="checkbox" className="h-4 w-4 accent-[#A4472A]" checked={download} onChange={(e) => setDownload(e.target.checked)} disabled={inCartDownload} />
              <span className="flex-1">
                <span className="block text-sm font-medium">Digital download</span>
                <span className="block text-xs text-ink-mute">{inCartDownload ? "Already in your cart" : "Full resolution, no watermark"}</span>
              </span>
              <span className="text-sm tabular-nums">{formatMoney(downloadPrice, currency)}</span>
            </label>
          )}
          {products.length > 0 && <p className="eyebrow px-3 pb-1 pt-4">Prints</p>}
          {products.map((p) => {
            const q = qty[p.id] ?? 0;
            return (
              <div key={p.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-paper-deep">
                <span className="flex-1 text-sm">{p.name}</span>
                <span className="w-20 text-right text-sm tabular-nums text-ink-soft">{formatMoney(p.priceCents, currency)}</span>
                <div className="inline-flex items-center rounded-full border border-line bg-white text-sm">
                  <button className="px-2.5 py-1 disabled:opacity-30" disabled={q === 0} onClick={() => setQty({ ...qty, [p.id]: Math.max(0, q - 1) })} aria-label={`Fewer ${p.name}`}>−</button>
                  <span className="w-6 text-center tabular-nums">{q}</span>
                  <button className="px-2.5 py-1" onClick={() => setQty({ ...qty, [p.id]: Math.min(99, q + 1) })} aria-label={`More ${p.name}`}>+</button>
                </div>
              </div>
            );
          })}
          {downloadPrice === null && products.length === 0 && <p className="py-6 text-center text-sm text-ink-mute">Nothing is for sale in this gallery.</p>}
        </div>

        <div className="flex items-center gap-4 border-t border-line p-5">
          <span className="font-serif text-xl">{formatMoney(total, currency)}</span>
          <button className="btn-accent ml-auto" disabled={items.length === 0} onClick={() => onAdd(items)}>Add to cart</button>
        </div>
      </div>
    </div>
  );
}
