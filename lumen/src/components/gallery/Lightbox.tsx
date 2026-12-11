"use client";

import { useEffect, useRef, useState } from "react";
import { BagIcon, ChevronIcon, CloseIcon, DownloadIcon, HeartIcon } from "@/components/Icons";
import { FEATURES } from "@/lib/config";
import type { GalleryPhoto } from "./ClientGallery";
import { useUrls } from "./urls";

const BUY_LABEL = FEATURES.prints ? "Buy or order prints" : "Buy download";

export function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
  favorites,
  onFavorite,
  onBuy,
  downloadHref,
  paused = false,
}: {
  photos: GalleryPhoto[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  favorites: Set<string>;
  onFavorite: (id: string) => void;
  onBuy?: (p: GalleryPhoto) => void;
  downloadHref?: (p: GalleryPhoto) => string;
  /** True while a dialog sits on top, so its keys don't move the lightbox. */
  paused?: boolean;
}) {
  const { img } = useUrls();
  const photo = photos[index]!;
  const fav = favorites.has(photo.id);
  const [loaded, setLoaded] = useState<string | null>(null);
  const touchX = useRef<number | null>(null);
  const prev = () => onIndex((index - 1 + photos.length) % photos.length);
  const next = () => onIndex((index + 1) % photos.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || paused) return;
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
      else if (e.key.toLowerCase() === "f") onFavorite(photo.id);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  });

  // Preload neighbours so arrowing through feels instant.
  useEffect(() => {
    for (const i of [index + 1, index - 1]) {
      const p = photos[(i + photos.length) % photos.length];
      if (p) new Image().src = img(p.id, "preview");
    }
  }, [index, photos]);

  const btn = "rounded-full p-2.5 text-white/80 transition hover:bg-white/10 hover:text-white";

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0f0e0d] text-white animate-fade"
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} of ${photos.length}`}
      onTouchStart={(e) => (touchX.current = e.touches[0]!.clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0]!.clientX - touchX.current;
        if (Math.abs(dx) > 50) (dx > 0 ? prev : next)();
        touchX.current = null;
      }}
    >
      <div className="flex items-center gap-2 px-3 py-3 sm:px-5">
        <span className="min-w-0 flex-1 truncate text-sm text-white/60">
          <span className="tabular-nums">{index + 1} / {photos.length}</span>
          <span className="ml-3 hidden sm:inline">{photo.filename}</span>
        </span>
        <button className={`${btn} ${fav ? "text-[#e88a6b]" : ""}`} onClick={() => onFavorite(photo.id)} aria-pressed={fav} aria-label={fav ? "Remove from favorites" : "Add to favorites"} title="Favorite (F)">
          <HeartIcon filled={fav} />
        </button>
        {downloadHref && (
          <a className={btn} href={downloadHref(photo)} aria-label="Download" title="Download"><DownloadIcon /></a>
        )}
        {onBuy && (
          <button className={btn} onClick={() => onBuy(photo)} aria-label={BUY_LABEL} title={BUY_LABEL}><BagIcon /></button>
        )}
        <button className={btn} onClick={onClose} aria-label="Close" title="Close (Esc)"><CloseIcon /></button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16 sm:pb-8">
        {loaded !== photo.id && <div className="absolute h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white/70" aria-hidden />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={photo.id}
          src={img(photo.id, "preview")}
          alt={photo.filename}
          onLoad={() => setLoaded(photo.id)}
          onContextMenu={(e) => e.preventDefault()}
          draggable={false}
          className={`max-h-full max-w-full select-none object-contain transition-opacity duration-300 ${loaded === photo.id ? "opacity-100" : "opacity-0"}`}
        />
        {photos.length > 1 && (
          <>
            <button onClick={prev} aria-label="Previous photo" className="absolute left-1 top-1/2 hidden -translate-y-1/2 rounded-full p-3 text-white/60 hover:bg-white/10 hover:text-white sm:block">
              <ChevronIcon dir="left" className="h-7 w-7" />
            </button>
            <button onClick={next} aria-label="Next photo" className="absolute right-1 top-1/2 hidden -translate-y-1/2 rounded-full p-3 text-white/60 hover:bg-white/10 hover:text-white sm:block">
              <ChevronIcon className="h-7 w-7" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
