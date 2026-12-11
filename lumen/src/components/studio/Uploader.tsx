"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { UploadIcon } from "@/components/Icons";
import { useToast } from "@/components/Toast";
import { ACCEPTED_MIME, UPLOAD_CONCURRENCY, UPLOAD_MAX_BYTES } from "@/lib/config";
import { api } from "@/lib/api";
import { formatBytes } from "@/lib/format";

type Item = {
  key: string;
  file: File;
  position?: number;
  progress: number; // 0..1
  status: "queued" | "uploading" | "processing" | "done" | "error";
  error?: string;
};

const ACCEPT_EXT = /\.(jpe?g|png|webp|tiff?)$/i;

function uploadOne(url: string, file: File, position: number | undefined, onProgress: (p: number) => void): Promise<void> {
  // XHR rather than fetch: fetch can't report upload progress.
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `Upload failed (${xhr.status})`;
      try {
        msg = (JSON.parse(xhr.responseText) as { error?: string }).error ?? msg;
      } catch {}
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error("Network error"));
    const form = new FormData();
    form.append("file", file, file.name);
    if (position !== undefined) form.append("position", String(position));
    xhr.send(form);
  });
}

export function Uploader({ galleryId, compact = false }: { galleryId: string; compact?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState<Item[]>([]);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const queue = useRef<Item[]>([]);
  const active = useRef(0);
  const doneSinceRefresh = useRef(0);

  const patch = (key: string, p: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i)));

  const pump = useCallback(() => {
    while (active.current < UPLOAD_CONCURRENCY && queue.current.length) {
      const item = queue.current.shift()!;
      active.current++;
      patch(item.key, { status: "uploading" });
      uploadOne(`/api/studio/galleries/${galleryId}/photos`, item.file, item.position, (p) =>
        patch(item.key, { progress: p, status: p >= 1 ? "processing" : "uploading" }),
      )
        .then(() => {
          patch(item.key, { status: "done", progress: 1 });
          doneSinceRefresh.current++;
        })
        .catch((e: Error) => patch(item.key, { status: "error", error: e.message }))
        .finally(() => {
          active.current--;
          if (active.current === 0 && queue.current.length === 0) {
            if (doneSinceRefresh.current) {
              toast(`Uploaded ${doneSinceRefresh.current} photo${doneSinceRefresh.current === 1 ? "" : "s"}`, "success");
              doneSinceRefresh.current = 0;
            }
            router.refresh();
          }
          pump();
        });
    }
  }, [galleryId, router, toast]);

  async function addFiles(files: FileList | File[]) {
    const next: Item[] = [];
    const sorted = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const file of sorted) {
      const key = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`;
      const typeOk = (ACCEPTED_MIME as readonly string[]).includes(file.type) || ACCEPT_EXT.test(file.name);
      if (!typeOk) next.push({ key, file, progress: 0, status: "error", error: "Not a JPEG, PNG, WebP or TIFF" });
      else if (file.size > UPLOAD_MAX_BYTES) next.push({ key, file, progress: 0, status: "error", error: "Larger than 80 MB" });
      else next.push({ key, file, progress: 0, status: "queued" });
    }
    const valid = next.filter((i) => i.status === "queued");
    setItems((list) => [...list.filter((i) => i.status !== "done"), ...next]);
    if (valid.length) {
      try {
        const { start } = await api<{ start: number }>(`/api/studio/galleries/${galleryId}/photos/reserve`, { body: { count: valid.length } });
        valid.forEach((item, i) => (item.position = start + i));
      } catch {
        // Not fatal: the server assigns positions in arrival order instead.
      }
    }
    queue.current.push(...valid);
    pump();
  }

  const pending = items.filter((i) => i.status === "queued" || i.status === "uploading" || i.status === "processing").length;
  const failed = items.filter((i) => i.status === "error").length;

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition ${
          compact ? "px-4 py-6" : "px-6 py-14"
        } ${drag ? "border-accent bg-accent-soft/50" : "border-line bg-paper-card hover:border-ink/30"}`}
      >
        <UploadIcon className="h-7 w-7 text-ink-mute" />
        <p className="mt-3 font-medium">{drag ? "Drop to upload" : "Drag photos here, or click to choose"}</p>
        <p className="mt-1 text-xs text-ink-mute">JPEG, PNG, WebP or TIFF · up to 80 MB each · {UPLOAD_CONCURRENCY} at a time</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/tiff,.jpg,.jpeg,.png,.webp,.tif,.tiff"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {items.length > 0 && (
        <div className="mt-4 rounded-xl border border-line bg-white/60">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5 text-xs text-ink-soft">
            <span>
              {pending > 0 ? `Uploading… ${pending} remaining` : "Uploads finished"}
              {failed > 0 && <span className="ml-2 text-red-700">{failed} failed</span>}
            </span>
            {pending === 0 && (
              <button className="text-ink-mute hover:text-ink" onClick={() => setItems([])}>Clear</button>
            )}
          </div>
          <ul className="max-h-72 divide-y divide-line overflow-y-auto">
            {items.map((i) => (
              <li key={i.key} className="flex items-center gap-3 px-4 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{i.file.name}</span>
                <span className="hidden w-16 text-right text-xs text-ink-mute sm:block">{formatBytes(i.file.size)}</span>
                <span className="w-36">
                  {i.status === "error" ? (
                    <span className="block truncate text-xs text-red-700" title={i.error}>{i.error}</span>
                  ) : i.status === "done" ? (
                    <span className="text-xs text-emerald-700">✓ Done</span>
                  ) : i.status === "processing" ? (
                    <span className="text-xs text-ink-soft">Processing…</span>
                  ) : (
                    <span className="block h-1.5 overflow-hidden rounded-full bg-line">
                      <span className="block h-full rounded-full bg-accent transition-all" style={{ width: `${Math.round(i.progress * 100)}%` }} />
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
