import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, handle, json } from "@/lib/http";
import { randomToken } from "@/lib/ids";

/**
 * Replace the event QR link. The old QR code stops accepting new selfies.
 * Guests who already registered keep their private links.
 */
export const POST = handle(async (_req: Request, { params }: { params: { id: string } }) => {
  const studioId = await requireStudioApi();
  const g = await db.gallery.findFirst({ where: { id: params.id, studioId }, select: { id: true, faceSearch: true } });
  if (!g) throw new HttpError(404, "Gallery not found.");
  if (!g.faceSearch) throw new HttpError(409, "Turn on guest face search first.");
  await db.gallery.update({ where: { id: g.id }, data: { guestToken: randomToken(18) } });
  return json({ ok: true });
});
