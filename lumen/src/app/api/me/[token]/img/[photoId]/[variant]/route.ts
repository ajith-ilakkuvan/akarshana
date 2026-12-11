import { scopedImage } from "@/lib/clientActions";
import { requireGuest } from "@/lib/guest";
import { handle } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: { token: string; photoId: string; variant: string } };

/** Previews for a guest link: only photos inside the guest's scope. */
export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const { scope } = await requireGuest(params.token);
  return scopedImage(scope, params.photoId, params.variant);
});
