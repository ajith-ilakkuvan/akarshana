"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BagIcon, DownloadIcon, HeartIcon } from "@/components/Icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { FEATURES } from "@/lib/config";
import { formatDate } from "@/lib/format";
import { CartDrawer, useCart, type CartItem } from "./Cart";
import { BuyPanel } from "./BuyPanel";
import { justify } from "./justify";
import { Lightbox } from "./Lightbox";
import { SubmitSelection } from "./SubmitSelection";
import { UrlsProvider, useUrls, type GalleryUrls } from "./urls";

const BUY_LABEL = FEATURES.prints ? "Buy or order prints" : "Buy download";

export type GalleryPhoto = { id: string; filename: string; width: number; height: number };
export type Product = { id: string; name: string; priceCents: number };

export type ClientGalleryData = {
  slug: string;
  title: string;
  clientName: string;
  studioName: string;
  coverPhotoId: string | null;
  downloadPolicy: "NONE" | "WEB" | "FULL" | "PAID";
  downloadPrice: number;
  expiresAt: string | null;
  currency: string;
  photos: GalleryPhoto[];
  favoriteIds: string[];
  products: Product[];
  previewMode: boolean;
  unpublishedPreview: boolean;
  urls: GalleryUrls;
  /** Set when viewed through a guest's face-search link. */
  guest: null | {
    token: string;
    name: string;
    hasEmail: boolean;
    matchIds: string[];
    /** Guest may browse every photo, not only their matches. */
    fullGallery: boolean;
    retakeHref: string | null;
  };
};

type Filter = "mine" | "all" | "favorites";

export function ClientGallery({ data }: { data: ClientGalleryData }) {
  return (
    <UrlsProvider value={data.urls}>
      <GalleryView data={data} />
    </UrlsProvider>
  );
}

function GalleryView({ data }: { data: ClientGalleryData }) {
  const toast = useToast();
  const { api: apiBase } = useUrls();
  const guest = data.guest;
  const params = useSearchParams();
  const [favorites, setFavorites] = useState(() => new Set(data.favoriteIds));
  const [filter, setFilter] = useState<Filter>(guest ? "mine" : "all");
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [buyFor, setBuyFor] = useState<GalleryPhoto | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const cart = useCart(guest ? `guest:${guest.token}` : data.slug);
  const matchSet = useMemo(() => new Set(guest?.matchIds ?? []), [guest]);

  const freeDownload = data.downloadPolicy === "WEB" || data.downloadPolicy === "FULL";
  const canBuy = data.downloadPolicy === "PAID" || data.products.length > 0;
  const visible = useMemo(
    () =>
      filter === "favorites"
        ? data.photos.filter((p) => favorites.has(p.id))
        : filter === "mine"
          ? data.photos.filter((p) => matchSet.has(p.id))
          : data.photos,
    [filter, favorites, data.photos, matchSet],
  );

  useEffect(() => {
    if (params.get("checkout") === "cancelled") toast("Checkout cancelled — your cart is saved.");
  }, [params, toast]);

  const toggleFavorite = useCallback(
    async (photoId: string) => {
      const was = favorites.has(photoId);
      setFavorites((s) => {
        const n = new Set(s);
        if (was) n.delete(photoId);
        else n.add(photoId);
        return n;
      });
      try {
        const res = await api<{ favorited: boolean }>(`${apiBase}/favorites`, { body: { photoId } });
        setFavorites((s) => {
          const n = new Set(s);
          if (res.favorited) n.add(photoId);
          else n.delete(photoId);
          return n;
        });
      } catch (e) {
        setFavorites((s) => {
          const n = new Set(s);
          if (was) n.add(photoId);
          else n.delete(photoId);
          return n;
        });
        toast((e as Error).message, "error");
      }
    },
    [favorites, apiBase, toast],
  );

  const addToCart = (items: CartItem[]) => {
    cart.add(items);
    setBuyFor(null);
    toast(`Added to your cart`, "success");
  };

  const photoById = useMemo(() => new Map(data.photos.map((p) => [p.id, p])), [data.photos]);
  const cover = data.coverPhotoId ? photoById.get(data.coverPhotoId) : undefined;
  const policyNote =
    data.downloadPolicy === "WEB"
      ? "Free web-size downloads"
      : data.downloadPolicy === "FULL"
        ? "Free full-resolution downloads"
        : data.downloadPolicy === "PAID"
          ? "Downloads available to purchase"
          : null;

  return (
    <div className="min-h-screen">
      {data.previewMode && (
        <div className="bg-ink px-4 py-2 text-center text-xs text-paper">
          Studio preview{data.unpublishedPreview ? " — this gallery is not published, clients can't see it yet" : " — you're signed in, so the PIN is skipped"}. Watermarks are hidden for you.
        </div>
      )}

      <Hero data={data} cover={cover} count={data.photos.length} matches={guest ? matchSet.size : null} />

      <div className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-2 px-4 py-3 sm:px-8">
          <div className="flex rounded-full bg-paper-deep p-1 text-sm" role="tablist">
            {guest && (
              <button role="tab" aria-selected={filter === "mine"} onClick={() => setFilter("mine")} className={`rounded-full px-4 py-1.5 transition ${filter === "mine" ? "bg-white shadow-sm" : "text-ink-soft"}`}>
                Your photos <span className="text-ink-mute">{matchSet.size}</span>
              </button>
            )}
            {(!guest || guest.fullGallery) && (
              <button role="tab" aria-selected={filter === "all"} onClick={() => setFilter("all")} className={`rounded-full px-4 py-1.5 transition ${filter === "all" ? "bg-white shadow-sm" : "text-ink-soft"}`}>
                All <span className="text-ink-mute">{data.photos.length}</span>
              </button>
            )}
            <button role="tab" aria-selected={filter === "favorites"} onClick={() => setFilter("favorites")} className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 transition ${filter === "favorites" ? "bg-white shadow-sm" : "text-ink-soft"}`}>
              <HeartIcon className="h-3.5 w-3.5 text-accent" filled={favorites.size > 0} /> Favorites <span className="text-ink-mute">{favorites.size}</span>
            </button>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {favorites.size > 0 && (
              <button className="btn-ghost btn-sm" onClick={() => setSubmitOpen(true)}>Send selection</button>
            )}
            {freeDownload && visible.length > 0 && (
              <a
                className="btn-ghost btn-sm"
                href={`${apiBase}/zip?scope=${filter === "favorites" ? "favorites" : filter === "mine" ? "mine" : "all"}`}
                onClick={(e) => {
                  if (filter === "favorites" && favorites.size === 0) {
                    e.preventDefault();
                    toast("Favorite some photos first");
                  } else toast("Preparing your download…");
                }}
              >
                <DownloadIcon className="h-4 w-4" /> {filter === "favorites" ? "Download favorites" : filter === "mine" ? "Download your photos" : "Download all"}
              </a>
            )}
            {canBuy && (
              <button className="btn-primary btn-sm" onClick={() => setCartOpen(true)} aria-label={`Cart, ${cart.count} items`}>
                <BagIcon className="h-4 w-4" /> Cart{cart.count > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px]">{cart.count}</span>}
              </button>
            )}
          </div>
        </div>
      </div>

      <main id="photos" className="mx-auto max-w-[1600px] px-2 py-6 sm:px-8 sm:py-10">
        {data.photos.length === 0 ? (
          <Empty title="Photos are on their way" body="Your photographer hasn't added any photos yet. Check back soon." />
        ) : visible.length === 0 && filter === "mine" && guest ? (
          <NoMatches hasEmail={guest.hasEmail} retakeHref={guest.retakeHref} canBrowse={guest.fullGallery} onBrowse={() => setFilter("all")} />
        ) : visible.length === 0 ? (
          <Empty title="No favorites yet" body="Tap the heart on any photo to save it here, then send your selection to the studio." />
        ) : (
          <Grid
            photos={visible}
            favorites={favorites}
            onOpen={(i) => setLightbox(i)}
            onFavorite={toggleFavorite}
            onBuy={canBuy ? setBuyFor : undefined}
            downloadHref={freeDownload ? (p) => `${apiBase}/download/${p.id}` : undefined}
          />
        )}
        {policyNote && data.photos.length > 0 && <p className="mt-10 text-center text-xs text-ink-mute">{policyNote}</p>}
      </main>

      <footer className="border-t border-line py-10 text-center">
        <p className="font-serif text-lg">{data.studioName}</p>
        {data.expiresAt && <p className="mt-1 text-xs text-ink-mute">Available until {formatDate(data.expiresAt)}</p>}
        {guest && <ForgetMe token={guest.token} />}
      </footer>

      {lightbox !== null && visible[lightbox] && (
        <Lightbox
          photos={visible}
          index={lightbox}
          onIndex={setLightbox}
          onClose={() => setLightbox(null)}
          favorites={favorites}
          onFavorite={toggleFavorite}
          onBuy={canBuy ? (p) => setBuyFor(p) : undefined}
          downloadHref={freeDownload ? (p) => `${apiBase}/download/${p.id}` : undefined}
          paused={!!buyFor || cartOpen || submitOpen}
        />
      )}
      {buyFor && (
        <BuyPanel
          photo={buyFor}
          products={data.products}
          downloadPrice={data.downloadPolicy === "PAID" ? data.downloadPrice : null}
          currency={data.currency}
          inCartDownload={cart.items.some((i) => i.kind === "DOWNLOAD" && i.photoId === buyFor.id)}
          onClose={() => setBuyFor(null)}
          onAdd={addToCart}
        />
      )}
      {cartOpen && (
        <CartDrawer
          cart={cart}
          photoById={photoById}
          products={data.products}
          downloadPrice={data.downloadPrice}
          currency={data.currency}
          onClose={() => setCartOpen(false)}
        />
      )}
      {submitOpen && <SubmitSelection count={favorites.size} onClose={() => setSubmitOpen(false)} />}
    </div>
  );
}

function Hero({ data, cover, count, matches }: { data: ClientGalleryData; cover?: GalleryPhoto; count: number; matches: number | null }) {
  const [loaded, setLoaded] = useState(false);
  const { img } = useUrls();
  return (
    <header className="relative flex min-h-[72vh] items-end overflow-hidden bg-ink text-paper sm:min-h-[86vh]">
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={img(cover.id, "preview")}
          alt=""
          ref={(el) => {
            if (el?.complete) setLoaded(true);
          }}
          onLoad={() => setLoaded(true)}
          className={`img-fade absolute inset-0 h-full w-full object-cover ${loaded ? "loaded" : ""}`}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/10" />
      <div className="relative mx-auto w-full max-w-[1600px] px-6 pb-12 sm:px-12 sm:pb-16">
        <p className="eyebrow animate-rise text-paper/80">{data.studioName}</p>
        <h1 className="animate-rise mt-4 max-w-4xl font-serif text-5xl leading-[1.02] tracking-tight sm:text-7xl">{data.title}</h1>
        <div className="animate-rise mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-paper/80">
          {matches !== null ? (
            <span className="text-paper">
              {data.guest?.name ? `${data.guest.name.split(" ")[0]}, w` : "W"}e found {matches} photo{matches === 1 ? "" : "s"} of you
            </span>
          ) : (
            <>
              {data.clientName && <span>For {data.clientName}</span>}
              <span>{count} photograph{count === 1 ? "" : "s"}</span>
            </>
          )}
          <a href="#photos" className="rounded-full border border-paper/40 px-4 py-1.5 text-paper transition hover:bg-paper hover:text-ink">View gallery ↓</a>
        </div>
      </div>
    </header>
  );
}

function NoMatches({
  hasEmail,
  retakeHref,
  canBrowse,
  onBrowse,
}: {
  hasEmail: boolean;
  retakeHref: string | null;
  canBrowse: boolean;
  onBrowse: () => void;
}) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <p className="font-serif text-3xl">We haven&apos;t found you yet</p>
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">
        Photos may still be uploading or being scanned. New photos are checked against your selfie automatically
        {hasEmail ? ", and we'll email you when we find you." : ". Keep this link to check back."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {retakeHref && <a className="btn-ghost btn-sm" href={retakeHref}>Try another selfie</a>}
        {canBrowse && <button className="btn-primary btn-sm" onClick={onBrowse}>Browse all photos</button>}
      </div>
      <p className="mt-6 text-xs text-ink-mute">Tip: a well-lit, front-facing selfie without sunglasses works best.</p>
    </div>
  );
}

function ForgetMe({ token }: { token: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="mt-6 text-xs text-ink-mute underline-offset-4 hover:text-ink hover:underline"
      disabled={busy}
      onClick={async () => {
        if (!confirm("Delete your face data and this link? You won't be able to open these results again.")) return;
        setBusy(true);
        try {
          await api(`/api/me/${token}`, { method: "DELETE" });
          window.location.href = "/me/deleted";
        } catch (e) {
          toast((e as Error).message, "error");
          setBusy(false);
        }
      }}
    >
      Delete my face data
    </button>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <p className="font-serif text-3xl">{title}</p>
      <p className="mt-3 text-sm text-ink-soft">{body}</p>
    </div>
  );
}

function Grid({
  photos,
  favorites,
  onOpen,
  onFavorite,
  onBuy,
  downloadHref,
}: {
  photos: GalleryPhoto[];
  favorites: Set<string>;
  onOpen: (i: number) => void;
  onFavorite: (id: string) => void;
  onBuy?: (p: GalleryPhoto) => void;
  downloadHref?: (p: GalleryPhoto) => string;
}) {
  const { img } = useUrls();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [dpr, setDpr] = useState(1);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setDpr(Math.min(2, window.devicePixelRatio || 1));
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const gap = width < 640 ? 4 : 10;
  const target = width < 640 ? 170 : width < 1100 ? 240 : 300;
  const rows = useMemo(() => justify(photos, width, target, gap), [photos, width, target, gap]);
  const indexById = useMemo(() => new Map(photos.map((p, i) => [p.id, i])), [photos]);

  return (
    <div ref={ref} className="w-full">
      {width > 0 &&
        rows.map((row, r) => (
          <div key={r} className="flex" style={{ gap, marginBottom: gap }}>
            {row.items.map((item) => {
              const p = item as GalleryPhoto & { w: number; h: number };
              const fav = favorites.has(p.id);
              // Thumbs are 600px on the long edge; use the preview when a tile needs more pixels.
              const variant = Math.max(p.w, p.h) * dpr > 640 ? "preview" : "thumb";
              return (
                <figure key={p.id} className="group relative shrink-0 overflow-hidden bg-paper-deep" style={{ width: p.w, height: p.h }}>
                  <button className="block h-full w-full" onClick={() => onOpen(indexById.get(p.id)!)} aria-label={`Open ${p.filename}`}>
                    <Img src={img(p.id, variant)} alt={p.filename} />
                  </button>
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 transition group-hover:opacity-100" />
                  <div className="absolute bottom-2 right-2 flex gap-1.5">
                    {downloadHref && (
                      <a href={downloadHref(p)} aria-label="Download" title="Download" className="rounded-full bg-white/90 p-2 text-ink opacity-0 shadow-sm transition hover:bg-white group-hover:opacity-100 focus:opacity-100">
                        <DownloadIcon className="h-4 w-4" />
                      </a>
                    )}
                    {onBuy && (
                      <button onClick={() => onBuy(p)} aria-label={BUY_LABEL} title={BUY_LABEL} className="rounded-full bg-white/90 p-2 text-ink opacity-0 shadow-sm transition hover:bg-white group-hover:opacity-100 focus:opacity-100">
                        <BagIcon className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      onClick={() => onFavorite(p.id)}
                      aria-pressed={fav}
                      aria-label={fav ? "Remove from favorites" : "Add to favorites"}
                      className={`rounded-full p-2 shadow-sm transition ${fav ? "bg-white text-accent opacity-100" : "bg-white/90 text-ink opacity-0 hover:text-accent group-hover:opacity-100 focus:opacity-100 max-sm:opacity-70"}`}
                    >
                      <HeartIcon className="h-4 w-4" filled={fav} />
                    </button>
                  </div>
                </figure>
              );
            })}
          </div>
        ))}
    </div>
  );
}

function Img({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      ref={(el) => {
        if (el?.complete && el.naturalWidth) setLoaded(true);
      }}
      onLoad={() => setLoaded(true)}
      onContextMenu={(e) => e.preventDefault()}
      className={`img-fade h-full w-full object-cover ${loaded ? "loaded" : ""}`}
    />
  );
}
