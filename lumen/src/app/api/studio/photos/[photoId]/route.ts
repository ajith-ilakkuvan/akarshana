import { Prisma } from "@prisma/client";
import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, handle, json } from "@/lib/http";
import { keys, storage } from "@/lib/storage";

type Ctx = { params: { photoId: string } };

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const studioId = await requireStudioApi();
  const photo = await db.photo.findFirst({
    where: { id: params.photoId, gallery: { studioId } },
    select: { id: true, galleryId: true, gallery: { select: { coverPhotoId: true } } },
  });
  if (!photo) throw new HttpError(404, "Photo not found.");
  try {
    await db.photo.delete({ where: { id: photo.id } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      throw new HttpError(409, "This photo is part of an order, so it can't be deleted.");
    }
    throw e;
  }
  if (photo.gallery.coverPhotoId === photo.id) {
    const next = await db.photo.findFirst({ where: { galleryId: photo.galleryId }, orderBy: { position: "asc" } });
    await db.gallery.update({ where: { id: photo.galleryId }, data: { coverPhotoId: next?.id ?? null } });
  }
  await storage().deletePrefix(keys.photoPrefix(photo.galleryId, photo.id));
  return json({ ok: true });
});
