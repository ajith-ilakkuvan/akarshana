import { downloadPhoto } from "@/lib/clientActions";
import { requireGuest } from "@/lib/guest";
import { handle } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: { token: string; photoId: string } };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const { scope } = await requireGuest(params.token);
  return downloadPhoto(scope, params.photoId);
});
