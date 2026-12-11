"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LockIcon } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import { api } from "@/lib/api";

export function PinGate({ slug, title, studioName }: { slug: string; title: string; studioName: string }) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-16">
      <div className="animate-rise w-full max-w-sm text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-line bg-paper-card text-ink-soft">
          <LockIcon className="h-6 w-6" />
        </span>
        <p className="eyebrow mt-8">{studioName}</p>
        <h1 className="mt-3 font-serif text-4xl leading-tight tracking-tight">{title}</h1>
        <p className="mt-3 text-sm text-ink-soft">This gallery is private. Enter the PIN your photographer gave you.</p>
        <form
          className="mt-8 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await api(`/api/g/${slug}/unlock`, { body: { pin } });
              router.refresh();
            } catch (err) {
              setError((err as Error).message);
              setBusy(false);
            }
          }}
        >
          <input
            className="input py-3 text-center font-mono text-lg tracking-[0.4em]"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="••••"
            autoFocus
            autoComplete="off"
            inputMode="text"
            maxLength={12}
            aria-label="Gallery PIN"
          />
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button className="btn-primary w-full py-3" disabled={busy || !pin.trim()}>{busy ? "Checking…" : "View gallery"}</button>
        </form>
      </div>
      <div className="mt-20 opacity-50"><Logo /></div>
    </main>
  );
}
