import { db } from "@/lib/db";
import { HttpError, handle, json } from "@/lib/http";

type Ctx = { params: { token: string } };

/** "Delete my face data": removes the guest, their template and matches. */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const res = await db.guest.deleteMany({ where: { token: params.token } });
  if (!res.count) throw new HttpError(404, "This link is no longer available.");
  return json({ ok: true });
});
