import { requireGallerySlug } from "@/lib/access";
import { toggleFavorite } from "@/lib/clientActions";
import { handle } from "@/lib/http";

type Ctx = { params: { slug: string } };

/** Toggle a favorite for this visitor. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const a = await requireGallerySlug(params.slug);
  return toggleFavorite({ ...a, photoIds: null }, req);
});
