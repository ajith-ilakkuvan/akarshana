import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { productUpdateSchema } from "@/lib/validation";

type Ctx = { params: { id: string } };

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const studioId = await requireStudioApi();
  const input = await parseJson(req, productUpdateSchema);
  const res = await db.printProduct.updateMany({ where: { id: params.id, studioId }, data: input });
  if (!res.count) throw new HttpError(404, "Product not found.");
  return json({ ok: true });
});

/** Past orders keep their label and price snapshot, so deleting is safe. */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const studioId = await requireStudioApi();
  const res = await db.printProduct.deleteMany({ where: { id: params.id, studioId } });
  if (!res.count) throw new HttpError(404, "Product not found.");
  return json({ ok: true });
});
