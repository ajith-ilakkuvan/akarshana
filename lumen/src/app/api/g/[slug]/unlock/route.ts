import { createPinCookie, isExpired, pinMatches } from "@/lib/access";
import { db } from "@/lib/db";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { pinSchema } from "@/lib/validation";

type Ctx = { params: { slug: string } };

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const limit = rateLimit(`pin:${clientIp(req)}:${params.slug}`, 8, 10 * 60 * 1000);
  if (!limit.ok) {
    throw new HttpError(429, `Too many attempts. Try again in ${Math.ceil(limit.retryAfter / 60)} minute(s).`);
  }
  const { pin } = await parseJson(req, pinSchema);
  const gallery = await db.gallery.findUnique({ where: { slug: params.slug } });
  if (!gallery || !gallery.published) throw new HttpError(404, "Gallery not found.");
  if (isExpired(gallery)) throw new HttpError(410, "This gallery has expired.");
  if (!pinMatches(gallery, pin)) throw new HttpError(401, "That PIN isn't right. Check with your photographer.");
  await createPinCookie(gallery);
  return json({ ok: true });
});
