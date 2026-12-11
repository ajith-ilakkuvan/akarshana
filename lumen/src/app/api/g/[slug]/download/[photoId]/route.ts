import { requireGallerySlug } from "@/lib/access";
import { downloadPhoto } from "@/lib/clientActions";
import { handle } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: { slug: string; photoId: string } };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const a = await requireGallerySlug(params.slug);
  return downloadPhoto({ ...a, photoIds: null }, params.photoId);
});
