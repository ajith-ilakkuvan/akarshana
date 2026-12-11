import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { keys, storage } from "@/lib/storage";
import { galleryUpdateSchema } from "@/lib/validation";

type Ctx = { params: { id: string } };

async function ownGallery(studioId: string, id: string) {
  const g = await db.gallery.findFirst({ where: { id, studioId }, select: { id: true } });
  if (!g) throw new HttpError(404, "Gallery not found.");
  return g;
}

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const studioId = await requireStudioApi();
  await ownGallery(studioId, params.id);
  const input = await parseJson(req, galleryUpdateSchema);
  if (input.coverPhotoId) {
    const photo = await db.photo.findFirst({ where: { id: input.coverPhotoId, galleryId: params.id } });
    if (!photo) throw new HttpError(400, "That photo is not in this gallery.");
  }
  const updated = await db.gallery.update({ where: { id: params.id }, data: input });
  return json({ ok: true, slug: updated.slug });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const studioId = await requireStudioApi();
  await ownGallery(studioId, params.id);
  // Orders go first: their items guard purchased photos from a photo-only delete.
  await db.$transaction([
    db.order.deleteMany({ where: { galleryId: params.id } }),
    db.gallery.delete({ where: { id: params.id } }),
  ]);
  await storage().deletePrefix(keys.galleryPrefix(params.id));
  return json({ ok: true });
});
