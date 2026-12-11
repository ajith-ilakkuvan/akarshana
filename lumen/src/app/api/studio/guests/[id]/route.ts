import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, handle, json } from "@/lib/http";

/** Remove a guest and their face template (e.g. on request by email). */
export const DELETE = handle(async (_req: Request, { params }: { params: { id: string } }) => {
  const studioId = await requireStudioApi();
  const { count } = await db.guest.deleteMany({ where: { id: params.id, gallery: { studioId } } });
  if (!count) throw new HttpError(404, "Guest not found.");
  return json({ ok: true });
});
