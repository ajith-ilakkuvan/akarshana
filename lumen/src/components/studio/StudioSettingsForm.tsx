"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";

export function StudioSettingsForm({ initial, email }: { initial: { name: string; watermarkText: string }; email: string }) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await api("/api/studio/settings", { method: "PATCH", body: v });
          toast("Settings saved", "success");
          router.refresh();
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <label className="label" htmlFor="s-name">Studio name</label>
        <input id="s-name" className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={80} required />
      </div>
      <div>
        <label className="label" htmlFor="s-wm">Watermark text</label>
        <input id="s-wm" className="input" value={v.watermarkText} onChange={(e) => setV({ ...v, watermarkText: e.target.value })} maxLength={60} placeholder={`© ${v.name}`} />
        <p className="mt-1.5 text-xs text-ink-mute">Tiled across previews in galleries with watermarking on. Leave empty to use “© {v.name || "Studio name"}”.</p>
      </div>
      <div>
        <p className="label">Sign-in email</p>
        <p className="text-sm text-ink-soft">{email}</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end">
        <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}
