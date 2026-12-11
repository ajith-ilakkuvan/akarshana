import { freeDownload, requireGallerySlug } from "@/lib/access";
import { db } from "@/lib/db";
import { zipResponse } from "@/lib/downloads";
import { HttpError, handle } from "@/lib/http";
import { getVisitorId } from "@/lib/visitor";

export const runtime = "nodejs";
export const maxDuration = 300;

type Ctx = { params: { slug: string } };

/** GET ?scope=all|favorites — streamed zip, policy enforced server-side. */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const { gallery, isOwner } = await requireGallerySlug(params.slug);
  const mode = freeDownload(gallery.downloadPolicy, isOwner);
  if (mode === "none") throw new HttpError(403, "Downloads are not available for this gallery.");

  const scope = new URL(req.url).searchParams.get("scope") === "favorites" ? "favorites" : "all";
  let photos;
  if (scope === "favorites") {
    const visitorId = getVisitorId();
    if (!visitorId) throw new HttpError(400, "No favorites yet.");
    photos = await db.photo.findMany({
      where: { galleryId: gallery.id, favorites: { some: { visitorId } } },
      orderBy: { position: "asc" },
    });
  } else {
    photos = await db.photo.findMany({ where: { galleryId: gallery.id }, orderBy: { position: "asc" } });
  }
  if (!photos.length) throw new HttpError(404, scope === "favorites" ? "You haven't favorited any photos yet." : "This gallery is empty.");
  const name = `${gallery.title}${scope === "favorites" ? " - favorites" : ""}.zip`;
  return zipResponse(photos, mode, name);
});
