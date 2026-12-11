import { freeDownload, requireGallerySlug } from "@/lib/access";
import { db } from "@/lib/db";
import { photoDownloadResponse } from "@/lib/downloads";
import { HttpError, handle } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: { slug: string; photoId: string } };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const { gallery, isOwner } = await requireGallerySlug(params.slug);
  const mode = freeDownload(gallery.downloadPolicy, isOwner);
  if (mode === "none") {
    throw new HttpError(403, gallery.downloadPolicy === "PAID" ? "Purchase this photo to download it." : "Downloads are turned off for this gallery.");
  }
  const photo = await db.photo.findFirst({ where: { id: params.photoId, galleryId: gallery.id } });
  if (!photo) throw new HttpError(404, "Photo not found.");
  return photoDownloadResponse(photo, mode);
});
