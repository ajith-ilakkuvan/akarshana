import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { enableFaceSearch } from "@/lib/faces/worker";
import { HttpError, handle, json } from "@/lib/http";

/** Re-queue photos whose face scan failed. */
export const POST = handle(async (_req: Request, { params }: { params: { id: string } }) => {
  const studioId = await requireStudioApi();
  const g = await db.gallery.findFirst({ where: { id: params.id, studioId }, select: { id: true, faceSearch: true } });
  if (!g) throw new HttpError(404, "Gallery not found.");
  if (!g.faceSearch) throw new HttpError(409, "Turn on guest face search first.");
  await enableFaceSearch(g.id);
  return json({ ok: true });
});
