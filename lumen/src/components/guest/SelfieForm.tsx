"use client";

import { useEffect, useRef, useState } from "react";

/** Downscale on the phone before upload: faster on event Wi-Fi, same accuracy. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    return blob ?? file;
  } catch {
    return file; // older browsers: send the original
  }
}

export function SelfieForm({ eventToken, studioName, emailOn }: { eventToken: string; studioName: string; emailOn: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function pick(f: File | undefined) {
    if (!f) return;
    setError(null);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setError("Take a selfie first.");
    if (!consent) return setError("Please agree to the notice below to continue.");
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("selfie", await shrink(file), "selfie.jpg");
      form.append("name", name);
      form.append("email", email);
      form.append("consent", "yes");
      const res = await fetch(`/api/e/${eventToken}/register`, { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!res.ok || !data.token) throw new Error(data.error ?? `Something went wrong (${res.status})`);
      window.location.href = `/me/${data.token}`;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`relative flex h-56 w-56 items-center justify-center overflow-hidden rounded-full border-2 transition ${
            preview ? "border-accent" : "border-dashed border-line bg-paper-card hover:border-ink/30"
          }`}
          aria-label={preview ? "Retake selfie" : "Take a selfie"}
        >
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Your selfie" className="h-full w-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-3 px-6 text-center text-sm text-ink-soft">
              <svg viewBox="0 0 24 24" className="h-10 w-10 text-ink-mute" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden>
                <path strokeLinejoin="round" d="M4 8.5A1.5 1.5 0 015.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5v-9z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
              <span className="font-medium text-ink">Take a selfie</span>
              <span className="text-xs">Face the camera in good light</span>
            </span>
          )}
        </button>
        {preview && (
          <button type="button" className="mt-3 text-sm text-ink-mute underline-offset-4 hover:text-ink hover:underline" onClick={() => inputRef.current?.click()}>
            Retake
          </button>
        )}
        {/* capture="user" opens the front camera on phones; desktops get a file picker. */}
        <input ref={inputRef} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </div>

      <div className="space-y-3">
        <div>
          <label className="label" htmlFor="gname">Your name <span className="normal-case tracking-normal text-ink-mute">(optional)</span></label>
          <input id="gname" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} />
        </div>
        <div>
          <label className="label" htmlFor="gemail">Email <span className="normal-case tracking-normal text-ink-mute">(recommended)</span></label>
          <input id="gemail" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
          <p className="mt-1.5 text-xs text-ink-mute">
            {emailOn ? "We'll email your private link, and let you know when new photos of you are added." : "Keeps your private link safe. Save the link on the next page too."}
          </p>
        </div>
      </div>

      <label className="flex cursor-pointer gap-3 rounded-xl border border-line bg-paper-card p-4 text-xs leading-relaxed text-ink-soft">
        <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[#A4472A]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          I agree that {studioName} may use my selfie to find photos of me in this gallery. My selfie is not stored. A face template (a list of numbers, not an
          image) is kept only to match new photos, until the gallery closes or I delete it from my results page.
        </span>
      </label>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <button className="btn-accent w-full py-3.5 text-[15px]" disabled={busy || !file}>
        {busy ? "Finding your photos…" : "Find my photos"}
      </button>
    </form>
  );
}
