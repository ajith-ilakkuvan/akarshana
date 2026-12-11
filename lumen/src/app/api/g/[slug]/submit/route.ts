import { requireGallerySlug } from "@/lib/access";
import { submitSelection } from "@/lib/clientActions";
import { handle } from "@/lib/http";

type Ctx = { params: { slug: string } };

/** Send this visitor's current favorites to the studio as a selection. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const a = await requireGallerySlug(params.slug);
  return submitSelection({ ...a, photoIds: null }, req);
});
