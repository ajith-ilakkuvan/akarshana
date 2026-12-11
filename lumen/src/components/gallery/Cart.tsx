"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CloseIcon } from "@/components/Icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { FEATURES } from "@/lib/config";
import { formatMoney } from "@/lib/money";
import type { GalleryPhoto, Product } from "./ClientGallery";
import { useUrls } from "./urls";

export type CartItem = { photoId: string; kind: "DOWNLOAD" | "PRINT"; productId?: string; quantity: number };

const keyOf = (i: CartItem) => `${i.kind}:${i.photoId}:${i.productId ?? ""}`;

/** Cart lives in localStorage per gallery. Prices shown here are for display only. */
export function useCart(slug: string) {
  const storageKey = `lumen-cart:${slug}`;
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setItems(JSON.parse(raw) as CartItem[]);
    } catch {}
  }, [storageKey]);

  const save = useCallback(
    (next: CartItem[]) => {
      setItems(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
    },
    [storageKey],
  );

  const add = (added: CartItem[]) => {
    const map = new Map(items.map((i) => [keyOf(i), { ...i }]));
    for (const a of added) {
      const k = keyOf(a);
      const existing = map.get(k);
      if (existing && a.kind === "PRINT") existing.quantity = Math.min(99, existing.quantity + a.quantity);
      else if (!existing) map.set(k, { ...a, quantity: a.kind === "DOWNLOAD" ? 1 : a.quantity });
    }
    save(Array.from(map.values()));
  };
  const setQty = (item: CartItem, q: number) =>
    save(items.map((i) => (keyOf(i) === keyOf(item) ? { ...i, quantity: Math.max(1, Math.min(99, q)) } : i)));
  const remove = (item: CartItem) => save(items.filter((i) => keyOf(i) !== keyOf(item)));
  const clear = () => save([]);
  const count = items.reduce((n, i) => n + i.quantity, 0);

  return { items, add, setQty, remove, clear, count };
}

export type CartApi = ReturnType<typeof useCart>;

export function CartDrawer({
  cart,
  photoById,
  products,
  downloadPrice,
  currency,
  onClose,
}: {
  cart: CartApi;
  photoById: Map<string, GalleryPhoto>;
  products: Product[];
  downloadPrice: number;
  currency: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const urls = useUrls();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  // Drop items whose photo or product has gone away since they were added.
  const lines = cart.items
    .map((i) => {
      const photo = photoById.get(i.photoId);
      const product = i.productId ? productById.get(i.productId) : undefined;
      if (!photo || (i.kind === "PRINT" && !product)) return null;
      const unit = i.kind === "DOWNLOAD" ? downloadPrice : product!.priceCents;
      return { item: i, photo, label: i.kind === "DOWNLOAD" ? "Digital download (full resolution)" : product!.name, unit };
    })
    .filter((l): l is NonNullable<typeof l> => !!l);
  const total = lines.reduce((s, l) => s + l.unit * l.item.quantity, 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function checkout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ url: string }>(`${urls.api}/checkout`, {
        body: { name, email, items: lines.map((l) => l.item) },
      });
      cart.clear();
      window.location.href = res.url;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/40 backdrop-blur-sm animate-fade" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-md flex-col bg-paper shadow-2xl animate-rise"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Cart"
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-5">
          <h2 className="font-serif text-2xl">Your cart</h2>
          <button onClick={onClose} aria-label="Close cart" className="rounded-full p-1.5 hover:bg-paper-deep"><CloseIcon /></button>
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <p className="font-serif text-xl">Your cart is empty</p>
            <p className="mt-2 text-sm text-ink-soft">Open any photo and choose “{FEATURES.prints ? "Buy / order prints" : "Buy download"}”.</p>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-line overflow-y-auto px-6">
              {lines.map(({ item, photo, label, unit }) => (
                <li key={`${item.kind}${item.photoId}${item.productId}`} className="flex gap-4 py-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urls.img(photo.id, "thumb")} alt="" className="h-16 w-16 shrink-0 rounded object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{label}</p>
                    <p className="truncate text-xs text-ink-mute">{photo.filename}</p>
                    <div className="mt-2 flex items-center gap-3">
                      {item.kind === "PRINT" ? (
                        <div className="inline-flex items-center rounded-full border border-line text-sm">
                          <button className="px-2.5 py-0.5" onClick={() => cart.setQty(item, item.quantity - 1)} aria-label="Decrease quantity">−</button>
                          <span className="w-6 text-center tabular-nums">{item.quantity}</span>
                          <button className="px-2.5 py-0.5" onClick={() => cart.setQty(item, item.quantity + 1)} aria-label="Increase quantity">+</button>
                        </div>
                      ) : (
                        <span className="text-xs text-ink-mute">Instant download after payment</span>
                      )}
                      <button className="text-xs text-ink-mute underline-offset-2 hover:text-red-700 hover:underline" onClick={() => cart.remove(item)}>Remove</button>
                    </div>
                  </div>
                  <p className="text-sm tabular-nums">{formatMoney(unit * item.quantity, currency)}</p>
                </li>
              ))}
            </ul>
            <form onSubmit={checkout} className="space-y-3 border-t border-line bg-paper-card px-6 py-5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-ink-soft">Total</span>
                <span className="font-serif text-2xl">{formatMoney(total, currency)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" aria-label="Your name" />
                <input className="input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" aria-label="Email" />
              </div>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              <button className="btn-accent w-full py-3" disabled={busy}>{busy ? "Starting checkout…" : "Checkout"}</button>
              <p className="text-center text-[11px] text-ink-mute">Final prices are confirmed at checkout.{FEATURES.prints && " Prints are fulfilled by the studio."}</p>
            </form>
          </>
        )}
      </aside>
    </div>
  );
}
