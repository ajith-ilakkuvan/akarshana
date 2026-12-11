import { photoDownloadResponse } from "@/lib/downloads";
import { HttpError, handle } from "@/lib/http";
import { paidOrderForToken } from "@/lib/orders";

export const runtime = "nodejs";

type Ctx = { params: { token: string; photoId: string } };

/** Full-resolution, clean download of a photo bought in this (paid) order. */
export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const order = await paidOrderForToken(params.token);
  const item = order.items.find((i) => i.photoId === params.photoId);
  if (!item) throw new HttpError(404, "That photo is not part of this order.");
  return photoDownloadResponse(item.photo, "full");
});
