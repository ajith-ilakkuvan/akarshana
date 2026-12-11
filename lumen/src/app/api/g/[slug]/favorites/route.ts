import { requireGallerySlug } from "@/lib/access";
import { db } from "@/lib/db";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { favoriteSchema } from "@/lib/validation";
import { requireVisitorId } from "@/lib/visitor";

type Ctx = { params: { slug: string } };

/** Toggle a favorite for this visitor. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const { gallery } = await requireGallerySlug(params.slug);
  const visitorId = requireVisitorId();
  const { photoId } = await parseJson(req, favoriteSchema);
  const photo = await db.photo.findFirst({ where: { id: photoId, galleryId: gallery.id }, select: { id: true } });
  if (!photo) throw new HttpError(404, "Photo not found.");

  const existing = await db.favorite.findUnique({ where: { photoId_visitorId: { photoId, visitorId } } });
  if (existing) {
    await db.favorite.delete({ where: { id: existing.id } });
    return json({ favorited: false });
  }
  await db.favorite.upsert({
    where: { photoId_visitorId: { photoId, visitorId } },
    create: { photoId, visitorId, galleryId: gallery.id },
    update: {},
  });
  return json({ favorited: true });
});
