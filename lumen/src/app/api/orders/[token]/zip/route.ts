import { zipResponse } from "@/lib/downloads";
import { handle } from "@/lib/http";
import { paidOrderForToken } from "@/lib/orders";

export const runtime = "nodejs";
export const maxDuration = 300;

type Ctx = { params: { token: string } };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const order = await paidOrderForToken(params.token);
  const seen = new Set<string>();
  const photos = order.items.flatMap((i) => (seen.has(i.photoId) ? [] : (seen.add(i.photoId), [i.photo])));
  return zipResponse(photos, "full", `${order.gallery.title} - order.zip`);
});
