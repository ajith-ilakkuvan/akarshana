"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/Icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { useUrls } from "./urls";

export function SubmitSelection({ count, onClose }: { count: number; onClose: () => void }) {
  const { api: apiBase } = useUrls();
  const toast = useToast();
  const [v, setV] = useState({ name: "", email: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 backdrop-blur-sm animate-fade sm:items-center sm:p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-2xl bg-paper p-6 shadow-2xl animate-rise sm:rounded-2xl sm:p-8" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Send selection">
        <div className="flex items-start justify-between">
          <div>
            <p className="eyebrow">Proofing</p>
            <h2 className="mt-1 font-serif text-2xl">{sent ? "Selection sent" : "Send your selection"}</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-paper-deep"><CloseIcon /></button>
        </div>
        {sent ? (
          <div className="mt-4 space-y-4 text-sm text-ink-soft">
            <p>Your {count} favorite{count === 1 ? "" : "s"} are with the studio. You can keep changing favorites and send again anytime.</p>
            <button className="btn-primary w-full" onClick={onClose}>Back to the gallery</button>
          </div>
        ) : (
          <form
            className="mt-5 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError(null);
              try {
                await api(`${apiBase}/submit`, { body: v });
                setSent(true);
                toast("Selection sent to the studio", "success");
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <p className="text-sm text-ink-soft">We&apos;ll send your <b>{count} favorite{count === 1 ? "" : "s"}</b> to the studio.</p>
            <input className="input" placeholder="Your name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required aria-label="Your name" autoComplete="name" />
            <input className="input" type="email" placeholder="Email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} required aria-label="Email" autoComplete="email" />
            <textarea className="input min-h-[96px]" placeholder="A note for the studio (optional)" value={v.message} onChange={(e) => setV({ ...v, message: e.target.value })} maxLength={2000} aria-label="Message" />
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button className="btn-accent w-full py-3" disabled={busy || count === 0}>{busy ? "Sending…" : "Send selection"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
