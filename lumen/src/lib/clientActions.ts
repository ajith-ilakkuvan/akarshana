import type { Gallery } from "@prisma/client";
import { freeDownload } from "./access";
import { db } from "./db";
import { photoDownloadResponse, zipResponse } from "./downloads";
import { HttpError, json, parseJson } from "./http";
import { watermark } from "./images";
import { createOrder, startCheckout } from "./orders";
import { clientIp, rateLimit } from "./rateLimit";
import { keys, storage } from "./storage";
import { checkoutSchema, favoriteSchema, submissionSchema } from "./validation";
import { getVisitorId, requireVisitorId } from "./visitor";

/**
 * What one visitor may do in one gallery. Built by an access check:
 *  - share link (/api/g/<slug>): every photo (photoIds = null)
 *  - guest face-search link (/api/me/<token>): every photo, or only the
 *    guest's matches, depending on the gallery's guestAccess setting
 * Every action below re-checks that a photo is inside the scope.
 */
export type ClientScope = {
  gallery: Gallery;
  isOwner: boolean;
  photoIds: Set<string> | null;
  /** Photos this visitor appears in (guest links only), for "mine" zips. */
  mine?: Set<string>;
};

function inScope(scope: ClientScope, photoId: string) {
  return scope.photoIds === null || scope.photoIds.has(photoId);
}

async function scopedPhoto(scope: ClientScope, photoId: string) {
  if (!inScope(scope, photoId)) throw new HttpError(404, "Photo not found.");
  const photo = await db.photo.findFirst({ where: { id: photoId, galleryId: scope.gallery.id } });
  if (!photo) throw new HttpError(404, "Photo not found.");
  return photo;
}

function scopeWhere(scope: ClientScope) {
  return { galleryId: scope.gallery.id, ...(scope.photoIds ? { id: { in: Array.from(scope.photoIds) } } : {}) };
}

export async function toggleFavorite(scope: ClientScope, req: Request) {
  const visitorId = requireVisitorId();
  const { photoId } = await parseJson(req, favoriteSchema);
  await scopedPhoto(scope, photoId);
  const existing = await db.favorite.findUnique({ where: { photoId_visitorId: { photoId, visitorId } } });
  if (existing) {
    await db.favorite.delete({ where: { id: existing.id } });
    return json({ favorited: false });
  }
  await db.favorite.upsert({
    where: { photoId_visitorId: { photoId, visitorId } },
    create: { photoId, visitorId, galleryId: scope.gallery.id },
    update: {},
  });
  return json({ favorited: true });
}

export async function submitSelection(scope: ClientScope, req: Request) {
  if (!rateLimit(`submit:${clientIp(req)}`, 20, 60 * 60 * 1000).ok) {
    throw new HttpError(429, "Too many submissions. Try again later.");
  }
  const visitorId = requireVisitorId();
  const input = await parseJson(req, submissionSchema);
  const favorites = await db.favorite.findMany({
    where: { galleryId: scope.gallery.id, visitorId },
    orderBy: { photo: { position: "asc" } },
    select: { photoId: true },
  });
  const photoIds = favorites.map((f) => f.photoId).filter((id) => inScope(scope, id));
  if (!photoIds.length) throw new HttpError(400, "Favorite at least one photo before sending a selection.");
  await db.submission.create({ data: { ...input, galleryId: scope.gallery.id, visitorId, photoIds } });
  return json({ ok: true, count: photoIds.length }, { status: 201 });
}

export async function downloadPhoto(scope: ClientScope, photoId: string) {
  const { gallery, isOwner } = scope;
  const mode = freeDownload(gallery.downloadPolicy, isOwner);
  if (mode === "none") {
    throw new HttpError(403, gallery.downloadPolicy === "PAID" ? "Purchase this photo to download it." : "Downloads are turned off for this gallery.");
  }
  return photoDownloadResponse(await scopedPhoto(scope, photoId), mode);
}

/** GET ?scope=all|favorites|mine */
export async function zipDownload(scope: ClientScope, req: Request) {
  const { gallery, isOwner } = scope;
  const mode = freeDownload(gallery.downloadPolicy, isOwner);
  if (mode === "none") throw new HttpError(403, "Downloads are not available for this gallery.");

  const which = new URL(req.url).searchParams.get("scope");
  const where = scopeWhere(scope);
  let photos;
  let suffix = "";
  if (which === "favorites") {
    const visitorId = getVisitorId();
    if (!visitorId) throw new HttpError(400, "No favorites yet.");
    photos = await db.photo.findMany({ where: { ...where, favorites: { some: { visitorId } } }, orderBy: { position: "asc" } });
    suffix = " - favorites";
  } else if (which === "mine" && scope.mine) {
    photos = await db.photo.findMany({ where: { galleryId: gallery.id, id: { in: Array.from(scope.mine) } }, orderBy: { position: "asc" } });
    suffix = " - your photos";
  } else {
    photos = await db.photo.findMany({ where, orderBy: { position: "asc" } });
  }
  if (!photos.length) throw new HttpError(404, which === "favorites" ? "You haven't favorited any photos yet." : "There are no photos to download yet.");
  return zipResponse(photos, mode, `${gallery.title}${suffix}.zip`);
}

export async function checkout(scope: ClientScope, req: Request) {
  if (!rateLimit(`checkout:${clientIp(req)}`, 30, 60 * 60 * 1000).ok) {
    throw new HttpError(429, "Too many checkout attempts. Try again later.");
  }
  const input = await parseJson(req, checkoutSchema);
  for (const item of input.items) if (!inScope(scope, item.photoId)) throw new HttpError(400, "A photo in your cart is no longer available.");
  const order = await createOrder(scope.gallery, input);
  const url = await startCheckout(order, scope.gallery);
  return json({ url, orderToken: order.token });
}

/** thumb / preview for a scoped visitor, watermarked per gallery settings. */
export async function scopedImage(scope: ClientScope, photoId: string, variant: string) {
  if (variant !== "thumb" && variant !== "preview") throw new HttpError(404, "Unknown variant");
  const photo = await scopedPhoto(scope, photoId);
  const key = variant === "thumb" ? keys.thumb(photo.galleryId, photo.id) : keys.preview(photo.galleryId, photo.id);
  let body = await storage().get(key);
  if (scope.gallery.watermark && !scope.isOwner) {
    const studio = await db.studio.findUniqueOrThrow({ where: { id: scope.gallery.studioId }, select: { watermarkText: true, name: true } });
    body = await watermark(body, studio.watermarkText || `© ${studio.name}`);
  }
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(body.length),
      "Cache-Control": "private, max-age=600",
    },
  });
}
