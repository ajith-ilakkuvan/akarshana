"use client";

import { useState } from "react";
import { EMPTY_GALLERY, GalleryForm } from "./GalleryForm";

export function NewGallery({ currency, startOpen = false }: { currency: string; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  if (!open) {
    return (
      <button className="btn-primary" onClick={() => setOpen(true)}>
        <span aria-hidden className="text-lg leading-none">+</span> New gallery
      </button>
    );
  }
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-[8vh] backdrop-blur-sm animate-fade" onClick={() => setOpen(false)}>
      <div className="card w-full max-w-xl p-6 shadow-xl sm:p-8 animate-rise" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="New gallery">
        <h2 className="mb-6 font-serif text-2xl">New gallery</h2>
        <GalleryForm initial={EMPTY_GALLERY} currency={currency} onDone={() => setOpen(false)} />
      </div>
    </div>
  );
}
