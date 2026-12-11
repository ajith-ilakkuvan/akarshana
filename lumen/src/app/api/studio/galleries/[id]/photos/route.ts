import { requireStudioApi } from "@/lib/auth";
import { UPLOAD_MAX_BYTES } from "@/lib/config";
import { db } from "@/lib/db";
import { HttpError, cleanFilename, handle, json } from "@/lib/http";
import { kickFaceWorker } from "@/lib/faces/worker";
import { processUpload, storePhoto } from "@/lib/images";
import { keys, storage } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 120;

type Ctx = { params: { id: string } };

/** One file per request (the uploader runs three of these in parallel). */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const studioId = await requireStudioApi();
  const gallery = await db.gallery.findFirst({ where: { id: params.id, studioId }, select: { id: true, coverPhotoId: true, faceSearch: true } });
  if (!gallery) throw new HttpError(404, "Gallery not found.");

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > UPLOAD_MAX_BYTES + 1024 * 1024) throw new HttpError(413, "Files must be 80 MB or smaller.");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Expected a multipart upload.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No file in the upload.");
  if (file.size === 0) throw new HttpError(400, "That file is empty.");
  if (file.size > UPLOAD_MAX_BYTES) throw new HttpError(413, "Files must be 80 MB or smaller.");

  // The uploader reserves positions for a batch (see ./reserve) and sends one
  // per file; otherwise take the next free position.
  const hinted = Number(form.get("position"));
  const position =
    Number.isInteger(hinted) && hinted >= 0 && hinted < 2_000_000_000
      ? hinted
      : (await db.gallery.update({ where: { id: gallery.id }, data: { photoSeq: { increment: 1 } }, select: { photoSeq: true } }))
          .photoSeq - 1;

  const original = Buffer.from(await file.arrayBuffer());
  const processed = await processUpload(original); // sniffs the real format; rejects non-images

  const photo = await db.photo.create({
    data: {
      galleryId: gallery.id,
      filename: cleanFilename(file.name),
      mime: processed.mime,
      width: processed.width,
      height: processed.height,
      sizeBytes: original.length,
      position,
      // Queued only after the files are stored (see below), so the face
      // worker never picks up a photo whose preview isn't there yet.
    },
  });
  try {
    await storePhoto(gallery.id, photo.id, original, processed);
  } catch (e) {
    await db.photo.delete({ where: { id: photo.id } }).catch(() => {});
    await storage().deletePrefix(keys.photoPrefix(gallery.id, photo.id)).catch(() => {});
    throw e;
  }
  if (gallery.faceSearch) {
    await db.photo.update({ where: { id: photo.id }, data: { faceStatus: "PENDING", faceAt: new Date() } });
    kickFaceWorker();
  }
  if (!gallery.coverPhotoId) {
    await db.gallery.updateMany({ where: { id: gallery.id, coverPhotoId: null }, data: { coverPhotoId: photo.id } });
  }
  return json(
    { id: photo.id, filename: photo.filename, width: photo.width, height: photo.height },
    { status: 201 },
  );
});
