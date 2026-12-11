import { Readable } from "stream";
import { ZipArchive } from "archiver";
import type { Photo } from "@prisma/client";
import { VARIANTS } from "./config";
import { contentDisposition, withExtension } from "./http";
import { derive } from "./images";
import { keys, storage } from "./storage";

export type DownloadMode = "web" | "full";

/** Single-photo download response: the clean original or a 2048px JPEG. */
export async function photoDownloadResponse(photo: Photo, mode: DownloadMode): Promise<Response> {
  const key = keys.original(photo.galleryId, photo.id);
  if (mode === "full") {
    const stream = await storage().stream(key);
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      headers: {
        "Content-Type": photo.mime,
        "Content-Length": String(photo.sizeBytes),
        "Content-Disposition": contentDisposition(photo.filename),
        "Cache-Control": "private, no-store",
      },
    });
  }
  const web = await derive(await storage().get(key), VARIANTS.web.size, VARIANTS.web.quality);
  return new Response(new Uint8Array(web), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(web.length),
      "Content-Disposition": contentDisposition(withExtension(photo.filename, "-web.jpg")),
      "Cache-Control": "private, no-store",
    },
  });
}

function uniqueName(name: string, used: Set<string>): string {
  let candidate = name;
  let n = 1;
  while (used.has(candidate.toLowerCase())) {
    const i = name.lastIndexOf(".");
    candidate = i > 0 ? `${name.slice(0, i)} (${n})${name.slice(i)}` : `${name} (${n})`;
    n++;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Stream a zip of photos. Entries are fetched one at a time so a large
 * gallery never opens hundreds of storage connections or buffers in memory.
 */
export function zipResponse(photos: Photo[], mode: DownloadMode, zipName: string): Response {
  const archive = new ZipArchive({ store: true }); // JPEGs don't compress; storing is faster
  const used = new Set<string>();

  let aborted = false;
  let current: Readable | null = null;
  archive.once("close", () => {
    aborted = true;
    current?.destroy(); // client went away: release the storage stream
  });

  (async () => {
    try {
      for (const photo of photos) {
        if (aborted) return;
        const key = keys.original(photo.galleryId, photo.id);
        if (mode === "full") {
          const stream = await storage().stream(key);
          current = stream;
          await new Promise<void>((resolve, reject) => {
            stream.once("close", resolve); // fires after end, or after destroy on abort
            stream.once("error", reject);
            archive.append(stream, { name: uniqueName(photo.filename, used) });
          });
        } else {
          const web = await derive(await storage().get(key), VARIANTS.web.size, VARIANTS.web.quality);
          archive.append(web, { name: uniqueName(withExtension(photo.filename, "-web.jpg"), used) });
        }
      }
      await archive.finalize();
    } catch (e) {
      if (!aborted) console.error("zip failed", e);
      archive.destroy();
    }
  })();

  return new Response(Readable.toWeb(archive) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": contentDisposition(zipName),
      "Cache-Control": "private, no-store",
    },
  });
}
