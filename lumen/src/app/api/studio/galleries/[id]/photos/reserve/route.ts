import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, handle, json, parseJson } from "@/lib/http";

type Ctx = { params: { id: string } };

/**
 * Reserve a block of positions before a batch upload, so photos keep the
 * order they were picked in even though three upload in parallel.
 */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const studioId = await requireStudioApi();
  const { count } = await parseJson(req, z.object({ count: z.number().int().min(1).max(5000) }));
  const owned = await db.gallery.findFirst({ where: { id: params.id, studioId }, select: { id: true } });
  if (!owned) throw new HttpError(404, "Gallery not found.");
  const { photoSeq } = await db.gallery.update({
    where: { id: params.id },
    data: { photoSeq: { increment: count } },
    select: { photoSeq: true },
  });
  return json({ start: photoSeq - count });
});
