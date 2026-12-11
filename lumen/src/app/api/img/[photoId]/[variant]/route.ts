import { checkAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { errorJson } from "@/lib/http";
import { watermark } from "@/lib/images";
import { keys, storage } from "@/lib/storage";

export const runtime = "nodejs";

type Ctx = { params: { photoId: string; variant: string } };

/**
 * Serves thumb and preview derivatives only (never originals), after the
 * same access check as the gallery page. Watermarked on the fly for clients
 * when the gallery has watermarking on; the owning studio sees clean images.
 */
export async function GET(req: Request, { params }: Ctx) {
  const variant = params.variant;
  if (variant !== "thumb" && variant !== "preview") return errorJson(404, "Unknown variant");

  const photo = await db.photo.findUnique({
    where: { id: params.photoId },
    include: { gallery: { include: { studio: { select: { watermarkText: true, name: true } } } } },
  });
  if (!photo) return errorJson(404, "Not found");
  const { studio, ...gallery } = photo.gallery;
  let access = await checkAccess(gallery);
  let bought = false;
  if (variant === "thumb" && !(access.ok && access.isOwner)) {
    // A buyer's order page shows clean thumbs of photos they paid for, even
    // after the gallery is locked or expired.
    const token = new URL(req.url).searchParams.get("order");
    if (token) {
      const item = await db.orderItem.findFirst({
        where: { photoId: photo.id, order: { token, status: { in: ["PAID", "FULFILLED"] } } },
        select: { id: true },
      });
      if (item) {
        access = { ok: true, gallery, isOwner: false };
        bought = true;
      }
    }
  }
  if (!access.ok) return errorJson(access.reason === "locked" ? 401 : 404, "Not available");

  try {
    const key = variant === "thumb" ? keys.thumb(photo.galleryId, photo.id) : keys.preview(photo.galleryId, photo.id);
    let body = await storage().get(key);
    const marked = gallery.watermark && !access.isOwner && !bought;
    if (marked) body = await watermark(body, studio.watermarkText || `© ${studio.name}`);
    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(body.length),
        // Private: access depends on cookies. Short so PIN/publish changes apply quickly.
        "Cache-Control": "private, max-age=600",
        Vary: "Cookie",
      },
    });
  } catch (e) {
    console.error("image read failed", e);
    return errorJson(404, "Image missing");
  }
}
