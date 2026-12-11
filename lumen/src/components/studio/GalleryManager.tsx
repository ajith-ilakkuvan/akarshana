"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { HeartIcon, StarIcon, TrashIcon } from "@/components/Icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { FEATURES } from "@/lib/config";
import { formatBytes, formatDate, plural, POLICY_LABEL } from "@/lib/format";
import { GalleryForm, type GalleryFormValues } from "./GalleryForm";
import { GuestsTab, type GuestsData } from "./GuestsTab";
import { OrdersList, type OrderRow } from "./OrdersList";
import { Uploader } from "./Uploader";

export type ManagerData = {
  gallery: GalleryFormValues & {
    id: string;
    slug: string;
    expired: boolean;
    coverPhotoId: string | null;
  };
  shareUrl: string;
  currency: string;
  photos: { id: string; filename: string; width: number; height: number; sizeBytes: number; favorites: number; ordered: boolean }[];
  favoriteVisitors: number;
  submissions: { id: string; name: string; email: string; message: string; photoIds: string[]; createdAt: string }[];
  orders: OrderRow[];
  guests: GuestsData;
};

type Tab = "photos" | "settings" | "guests" | "favorites" | "submissions" | "orders";

export function GalleryManager({ data }: { data: ManagerData }) {
  const { gallery, photos } = data;
  const [tab, setTab] = useState<Tab>("photos");
  const favCount = photos.filter((p) => p.favorites > 0).length;
  const openOrders = data.orders.filter((o) => o.status === "PAID").length;

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "photos", label: "Photos", count: photos.length },
    { id: "settings", label: "Settings" },
    { id: "guests", label: "Guests", count: data.guests.list.length },
    { id: "favorites", label: "Favorites", count: favCount },
    { id: "submissions", label: "Selections", count: data.submissions.length },
    { id: "orders", label: "Orders", count: openOrders || data.orders.length },
  ];

  return (
    <div>
      <Link href="/studio" className="text-sm text-ink-mute hover:text-ink">← All galleries</Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {gallery.expired ? (
              <span className="badge bg-paper-deep text-ink-soft">Expired</span>
            ) : gallery.published ? (
              <span className="badge bg-emerald-50 text-emerald-700">● Live</span>
            ) : (
              <span className="badge bg-paper-deep text-ink-mute">Draft — clients can&apos;t open it yet</span>
            )}
            {gallery.pin && <span className="badge bg-paper-deep text-ink-soft">PIN {gallery.pin}</span>}
            <span className="badge bg-paper-deep text-ink-soft">{POLICY_LABEL[gallery.downloadPolicy]}</span>
            {gallery.watermark && <span className="badge bg-paper-deep text-ink-soft">Watermarked</span>}
            {gallery.faceSearch && <span className="badge bg-accent-soft text-accent-deep">Face search</span>}
          </div>
          <h1 className="mt-3 font-serif text-4xl tracking-tight">{gallery.title}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {[gallery.clientName, gallery.clientEmail, gallery.expiresAt && `Expires ${formatDate(gallery.expiresAt)}`].filter(Boolean).join(" · ") || "No client details yet"}
          </p>
        </div>
        <ShareBox url={data.shareUrl} published={gallery.published} galleryId={gallery.id} />
      </div>

      <div className="mt-8 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm transition ${
              tab === t.id ? "border-ink font-medium text-ink" : "border-transparent text-ink-mute hover:text-ink"
            }`}
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && <span className="ml-1.5 text-xs text-ink-mute">{t.count}</span>}
          </button>
        ))}
      </div>

      <div className="pt-8">
        {tab === "photos" && <PhotosTab data={data} />}
        {tab === "settings" && <SettingsTab data={data} />}
        {tab === "guests" && <GuestsTab data={data} onSettings={() => setTab("settings")} />}
        {tab === "favorites" && <FavoritesTab data={data} />}
        {tab === "submissions" && <SubmissionsTab data={data} />}
        {tab === "orders" && <OrdersList orders={data.orders} />}
      </div>
    </div>
  );
}

function ShareBox({ url, published, galleryId }: { url: string; published: boolean; galleryId: string }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <div className="card w-full p-4 sm:w-[30rem]">
      <p className="eyebrow">Share link</p>
      <div className="mt-2 flex items-center gap-2">
        <input readOnly value={url} className="input min-w-0 flex-1 py-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} aria-label="Share link" />
        <button
          className="btn-ghost btn-sm shrink-0"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast("Link copied", "success");
            } catch {
              toast("Couldn't copy — select the link and copy it manually", "error");
            }
          }}
        >
          Copy
        </button>
        <a className="btn-ghost btn-sm shrink-0" href={url} target="_blank" rel="noreferrer">Open</a>
      </div>
      {!published && (
        <button
          className="btn-accent btn-sm mt-3 w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/api/studio/galleries/${galleryId}`, { method: "PATCH", body: { published: true } });
              toast("Gallery published", "success");
              router.refresh();
            } catch (e) {
              toast((e as Error).message, "error");
            } finally {
              setBusy(false);
            }
          }}
        >
          Publish gallery
        </button>
      )}
    </div>
  );
}

function PhotosTab({ data }: { data: ManagerData }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const { gallery, photos } = data;

  async function setCover(id: string) {
    setBusy(id);
    try {
      await api(`/api/studio/galleries/${gallery.id}`, { method: "PATCH", body: { coverPhotoId: id } });
      toast("Cover photo updated", "success");
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string, name: string) {
    if (!confirm(`Delete ${name}? This removes the original and all sizes.`)) return;
    setBusy(id);
    try {
      await api(`/api/studio/photos/${id}`, { method: "DELETE" });
      toast("Photo deleted", "success");
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8">
      <Uploader galleryId={gallery.id} compact={photos.length > 0} />
      {photos.length === 0 ? (
        <p className="text-center text-sm text-ink-mute">No photos yet. Uploaded photos appear here.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {photos.map((p) => {
            const isCover = gallery.coverPhotoId === p.id;
            return (
              <li key={p.id} className={`group relative ${busy === p.id ? "opacity-50" : ""}`}>
                <div className="relative aspect-square overflow-hidden rounded-lg bg-paper-deep">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/img/${p.id}/thumb`} alt={p.filename} loading="lazy" className="h-full w-full object-cover" />
                  {isCover && <span className="badge absolute left-2 top-2 bg-ink text-paper">Cover</span>}
                  {p.favorites > 0 && (
                    <span className="badge absolute right-2 top-2 gap-1 bg-white/90 text-accent">
                      <HeartIcon className="h-3 w-3" filled /> {p.favorites}
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1.5 bg-gradient-to-t from-black/50 to-transparent p-2 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                    {!isCover && (
                      <button title="Use as cover" aria-label="Use as cover" className="rounded-full bg-white/90 p-1.5 text-ink hover:bg-white" onClick={() => setCover(p.id)} disabled={!!busy}>
                        <StarIcon className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      title={p.ordered ? "Part of an order" : "Delete photo"}
                      aria-label="Delete photo"
                      className="rounded-full bg-white/90 p-1.5 text-red-700 hover:bg-white disabled:opacity-40"
                      onClick={() => remove(p.id, p.filename)}
                      disabled={!!busy || p.ordered}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="mt-1.5 truncate text-xs text-ink-soft" title={p.filename}>{p.filename}</p>
                <p className="text-[11px] text-ink-mute">{p.width}×{p.height} · {formatBytes(p.sizeBytes)}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SettingsTab({ data }: { data: ManagerData }) {
  const router = useRouter();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const { gallery } = data;
  const initial: GalleryFormValues = {
    title: gallery.title,
    clientName: gallery.clientName,
    clientEmail: gallery.clientEmail,
    pin: gallery.pin,
    expiresAt: gallery.expiresAt,
    published: gallery.published,
    downloadPolicy: gallery.downloadPolicy,
    downloadPrice: gallery.downloadPrice,
    watermark: gallery.watermark,
    faceSearch: gallery.faceSearch,
    guestAccess: gallery.guestAccess,
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="card p-6 sm:p-8">
        <GalleryForm key={JSON.stringify(initial)} initial={initial} galleryId={gallery.id} currency={data.currency} />
      </div>
      <div className="space-y-4">
        <div className="card p-5 text-sm text-ink-soft">
          <p className="font-medium text-ink">How downloads work</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li><b>None</b>: clients can view{FEATURES.prints ? " and order prints" : ""} only.</li>
            <li><b>Web size</b>: free 2048px JPEGs.</li>
            <li><b>Full resolution</b>: free untouched originals.</li>
            <li><b>Paid</b>: clients buy each photo; it unlocks on their order page.</li>
          </ul>
          <p className="mt-3">Watermarks only ever apply to on-screen previews. Downloads are always clean.</p>
        </div>
        <div className="card border-red-200 p-5">
          <p className="font-medium text-red-800">Delete gallery</p>
          <p className="mt-1 text-sm text-ink-soft">Removes every photo, favorite, selection and order for this gallery. This can&apos;t be undone.</p>
          <button
            className="btn-danger btn-sm mt-4"
            disabled={deleting}
            onClick={async () => {
              if (prompt(`Type the gallery title to delete it:\n${gallery.title}`) !== gallery.title) return;
              setDeleting(true);
              try {
                await api(`/api/studio/galleries/${gallery.id}`, { method: "DELETE" });
                toast("Gallery deleted", "success");
                router.replace("/studio");
                router.refresh();
              } catch (e) {
                toast((e as Error).message, "error");
                setDeleting(false);
              }
            }}
          >
            {deleting ? "Deleting…" : "Delete gallery"}
          </button>
        </div>
      </div>
    </div>
  );
}

function FavoritesTab({ data }: { data: ManagerData }) {
  const favorited = data.photos.filter((p) => p.favorites > 0).sort((a, b) => b.favorites - a.favorites);
  if (!favorited.length) {
    return (
      <div className="card px-6 py-14 text-center">
        <p className="font-serif text-xl">No favorites yet</p>
        <p className="mt-2 text-sm text-ink-soft">When your client hearts photos, they show up here — most loved first.</p>
      </div>
    );
  }
  return (
    <div>
      <p className="mb-5 text-sm text-ink-soft">
        {plural(favorited.length, "photo")} favorited by {plural(data.favoriteVisitors, "visitor")}.
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {favorited.map((p) => (
          <li key={p.id}>
            <div className="relative aspect-square overflow-hidden rounded-lg bg-paper-deep">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/img/${p.id}/thumb`} alt={p.filename} loading="lazy" className="h-full w-full object-cover" />
              <span className="badge absolute right-2 top-2 gap-1 bg-white/90 text-accent">
                <HeartIcon className="h-3 w-3" filled /> {p.favorites}
              </span>
            </div>
            <p className="mt-1 truncate text-xs text-ink-soft">{p.filename}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SubmissionsTab({ data }: { data: ManagerData }) {
  const byId = new Map(data.photos.map((p) => [p.id, p]));
  const [open, setOpen] = useState<string | null>(data.submissions[0]?.id ?? null);
  if (!data.submissions.length) {
    return (
      <div className="card px-6 py-14 text-center">
        <p className="font-serif text-xl">No selections yet</p>
        <p className="mt-2 text-sm text-ink-soft">Clients can send their favorites to you from the gallery. Each selection lands here.</p>
      </div>
    );
  }
  return (
    <ul className="space-y-4">
      {data.submissions.map((s) => {
        const photos = s.photoIds.map((id) => byId.get(id)).filter(Boolean) as ManagerData["photos"];
        const isOpen = open === s.id;
        return (
          <li key={s.id} className="card">
            <button className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 text-left" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen}>
              <span className="font-medium">{s.name}</span>
              <span className="text-sm text-ink-mute">{s.email}</span>
              <span className="text-sm text-ink-mute" suppressHydrationWarning>{formatDate(s.createdAt, true)}</span>
              <span className="ml-auto badge bg-accent-soft text-accent-deep">{plural(s.photoIds.length, "photo")}</span>
            </button>
            {isOpen && (
              <div className="border-t border-line px-5 py-4">
                {s.message && <p className="mb-4 whitespace-pre-line rounded-lg bg-paper px-4 py-3 text-sm italic text-ink-soft">“{s.message}”</p>}
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                  {photos.map((p) => (
                    <li key={p.id} title={p.filename}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/img/${p.id}/thumb`} alt={p.filename} loading="lazy" className="aspect-square w-full rounded object-cover" />
                      <p className="mt-1 truncate text-[11px] text-ink-mute">{p.filename}</p>
                    </li>
                  ))}
                </ul>
                {photos.length < s.photoIds.length && (
                  <p className="mt-3 text-xs text-ink-mute">{s.photoIds.length - photos.length} selected photo(s) have since been deleted.</p>
                )}
                <button
                  className="btn-ghost btn-sm mt-4"
                  onClick={() => navigator.clipboard.writeText(photos.map((p) => p.filename).join("\n"))}
                >
                  Copy file names
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
