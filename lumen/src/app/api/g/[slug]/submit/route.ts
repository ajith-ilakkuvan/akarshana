import { requireGallerySlug } from "@/lib/access";
import { db } from "@/lib/db";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { submissionSchema } from "@/lib/validation";
import { requireVisitorId } from "@/lib/visitor";

type Ctx = { params: { slug: string } };

/** Send this visitor's current favorites to the studio as a selection. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  if (!rateLimit(`submit:${clientIp(req)}`, 20, 60 * 60 * 1000).ok) {
    throw new HttpError(429, "Too many submissions. Try again later.");
  }
  const { gallery } = await requireGallerySlug(params.slug);
  const visitorId = requireVisitorId();
  const input = await parseJson(req, submissionSchema);
  const favorites = await db.favorite.findMany({
    where: { galleryId: gallery.id, visitorId },
    orderBy: { photo: { position: "asc" } },
    select: { photoId: true },
  });
  if (!favorites.length) throw new HttpError(400, "Favorite at least one photo before sending a selection.");
  await db.submission.create({
    data: { ...input, galleryId: gallery.id, visitorId, photoIds: favorites.map((f) => f.photoId) },
  });
  return json({ ok: true, count: favorites.length }, { status: 201 });
});
