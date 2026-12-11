"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { TrashIcon } from "@/components/Icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { Toggle } from "./GalleryForm";

type Product = { id: string; name: string; priceCents: number; active: boolean };

function toCents(s: string): number | null {
  const n = Math.round(parseFloat(s) * 100);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function ProductsEditor({ products, currency }: { products: Product[]; currency: string }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await fn();
      toast(ok, "success");
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card divide-y divide-line">
      {products.length === 0 && (
        <p className="px-6 py-8 text-center text-sm text-ink-mute">No print products yet. Add your first size below.</p>
      )}
      {products.map((p) => (
        <ProductRow key={`${p.id}-${p.priceCents}-${p.name}`} product={p} currency={currency} busy={busy} run={run} />
      ))}
      <form
        className="flex flex-wrap items-end gap-3 px-6 py-5"
        onSubmit={(e) => {
          e.preventDefault();
          const cents = toCents(price);
          if (!name.trim() || cents === null) return toast("Enter a name and a valid price", "error");
          run(() => api("/api/studio/products", { body: { name, priceCents: cents, active: true } }), "Product added").then(() => {
            setName("");
            setPrice("");
          });
        }}
      >
        <div className="min-w-[12rem] flex-1">
          <label className="label" htmlFor="p-name">New product</label>
          <input id="p-name" className="input" placeholder="8×10 fine art print" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </div>
        <div className="w-32">
          <label className="label" htmlFor="p-price">Price ({currency.toUpperCase()})</label>
          <input id="p-price" className="input" inputMode="decimal" placeholder="25.00" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} />
        </div>
        <button className="btn-primary" disabled={busy}>Add</button>
      </form>
    </div>
  );
}

function ProductRow({
  product,
  currency,
  busy,
  run,
}: {
  product: Product;
  currency: string;
  busy: boolean;
  run: (fn: () => Promise<unknown>, ok: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(product.name);
  const [price, setPrice] = useState((product.priceCents / 100).toFixed(2));

  return (
    <div className="flex flex-wrap items-center gap-4 px-6 py-4">
      {editing ? (
        <form
          className="flex flex-1 flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const cents = toCents(price);
            if (!name.trim() || cents === null) return;
            run(() => api(`/api/studio/products/${product.id}`, { method: "PATCH", body: { name, priceCents: cents } }), "Product updated").then(() => setEditing(false));
          }}
        >
          <input className="input min-w-[10rem] flex-1 py-2" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Product name" />
          <input className="input w-28 py-2" value={price} inputMode="decimal" onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} aria-label="Price" />
          <button className="btn-primary btn-sm" disabled={busy}>Save</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
        </form>
      ) : (
        <>
          <button className={`flex-1 text-left ${product.active ? "" : "text-ink-mute line-through"}`} onClick={() => setEditing(true)} title="Edit">
            {product.name}
          </button>
          <span className="w-24 text-right font-serif text-lg">{formatMoney(product.priceCents, currency)}</span>
          <Toggle
            checked={product.active}
            onChange={(active) => run(() => api(`/api/studio/products/${product.id}`, { method: "PATCH", body: { active } }), active ? "Product shown to clients" : "Product hidden")}
            label=""
          />
          <button
            aria-label={`Delete ${product.name}`}
            className="rounded-full p-1.5 text-ink-mute hover:bg-red-50 hover:text-red-700"
            disabled={busy}
            onClick={() => confirm(`Delete “${product.name}”? Past orders keep their details.`) && run(() => api(`/api/studio/products/${product.id}`, { method: "DELETE" }), "Product deleted")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  );
}
