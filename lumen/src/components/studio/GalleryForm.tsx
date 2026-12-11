"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";

export type GalleryFormValues = {
  title: string;
  clientName: string;
  clientEmail: string;
  pin: string;
  expiresAt: string; // YYYY-MM-DD or ""
  published: boolean;
  downloadPolicy: "NONE" | "WEB" | "FULL" | "PAID";
  downloadPrice: number; // cents
  watermark: boolean;
  faceSearch: boolean;
  guestAccess: "MATCHES_ONLY" | "FULL_GALLERY";
};

export const EMPTY_GALLERY: GalleryFormValues = {
  title: "",
  clientName: "",
  clientEmail: "",
  pin: "",
  expiresAt: "",
  published: false,
  downloadPolicy: "WEB",
  downloadPrice: 500,
  watermark: true,
  faceSearch: false,
  guestAccess: "MATCHES_ONLY",
};

export function GalleryForm({
  initial,
  galleryId,
  currency,
  onDone,
}: {
  initial: GalleryFormValues;
  galleryId?: string;
  currency: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState(initial);
  const [price, setPrice] = useState((initial.downloadPrice / 100).toFixed(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof GalleryFormValues>(k: K, val: GalleryFormValues[K]) => setV((s) => ({ ...s, [k]: val }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cents = Math.round(parseFloat(price || "0") * 100);
    if (!Number.isFinite(cents) || cents < 0) return setError("Enter a valid download price.");
    if (galleryId && initial.faceSearch && !v.faceSearch) {
      const ok = confirm("Turn off guest face search?\n\nThis permanently deletes every guest's face template and private link for this gallery, and the QR code stops working.");
      if (!ok) return;
    }
    setBusy(true);
    const body = { ...v, downloadPrice: cents, pin: v.pin.trim() || null, expiresAt: v.expiresAt || null };
    try {
      if (galleryId) {
        await api(`/api/studio/galleries/${galleryId}`, { method: "PATCH", body });
        toast("Gallery saved", "success");
        router.refresh();
        onDone?.();
      } else {
        const g = await api<{ id: string }>("/api/studio/galleries", { body });
        toast("Gallery created — now add photos", "success");
        router.push(`/studio/galleries/${g.id}`);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label className="label" htmlFor="g-title">Gallery title</label>
        <input id="g-title" className="input" value={v.title} onChange={(e) => set("title", e.target.value)} placeholder="Aria & Dev — Wedding" required maxLength={120} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="g-client">Client name</label>
          <input id="g-client" className="input" value={v.clientName} onChange={(e) => set("clientName", e.target.value)} maxLength={120} />
        </div>
        <div>
          <label className="label" htmlFor="g-email">Client email</label>
          <input id="g-email" type="email" className="input" value={v.clientEmail} onChange={(e) => set("clientEmail", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="g-pin">PIN <span className="normal-case tracking-normal text-ink-mute">(optional)</span></label>
          <input id="g-pin" className="input font-mono" value={v.pin} onChange={(e) => set("pin", e.target.value)} placeholder="e.g. 2580" maxLength={12} autoComplete="off" />
        </div>
        <div>
          <label className="label" htmlFor="g-exp">Expires <span className="normal-case tracking-normal text-ink-mute">(optional)</span></label>
          <input id="g-exp" type="date" className="input" value={v.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="g-policy">Downloads</label>
          <select id="g-policy" className="input" value={v.downloadPolicy} onChange={(e) => set("downloadPolicy", e.target.value as GalleryFormValues["downloadPolicy"])}>
            <option value="NONE">None — view only</option>
            <option value="WEB">Free web size (2048px)</option>
            <option value="FULL">Free full resolution</option>
            <option value="PAID">Paid, per photo</option>
          </select>
        </div>
        {v.downloadPolicy === "PAID" && (
          <div>
            <label className="label" htmlFor="g-price">Price per photo ({currency.toUpperCase()})</label>
            <input id="g-price" className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} />
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-x-8 gap-y-3 pt-1">
        <Toggle checked={v.watermark} onChange={(c) => set("watermark", c)} label="Watermark previews" />
        <Toggle checked={v.published} onChange={(c) => set("published", c)} label="Published (link is live)" />
      </div>

      <div className="rounded-xl border border-line bg-paper p-4">
        <Toggle checked={v.faceSearch} onChange={(c) => set("faceSearch", c)} label="Guest face search (QR code)" />
        <p className="mt-2 text-xs leading-relaxed text-ink-mute">
          Event guests scan a QR code, take a selfie, and get a private link to the photos they appear in. Works without the gallery PIN.
        </p>
        {v.faceSearch && (
          <div className="mt-4 max-w-sm">
            <label className="label" htmlFor="g-guest">What guests see</label>
            <select id="g-guest" className="input" value={v.guestAccess} onChange={(e) => set("guestAccess", e.target.value as GalleryFormValues["guestAccess"])}>
              <option value="MATCHES_ONLY">Only photos they appear in</option>
              <option value="FULL_GALLERY">Their photos first, plus the full gallery</option>
            </select>
          </div>
        )}
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        {onDone && galleryId === undefined && (
          <button type="button" className="btn-ghost" onClick={onDone}>Cancel</button>
        )}
        <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : galleryId ? "Save changes" : "Create gallery"}</button>
      </div>
    </form>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (c: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-3 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 rounded-full transition ${checked ? "bg-accent" : "bg-line"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
      </button>
      {label}
    </label>
  );
}
