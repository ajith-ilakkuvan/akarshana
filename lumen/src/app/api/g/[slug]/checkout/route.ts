import { requireGallerySlug } from "@/lib/access";
import { checkout } from "@/lib/clientActions";
import { handle } from "@/lib/http";

type Ctx = { params: { slug: string } };

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const a = await requireGallerySlug(params.slug);
  return checkout({ ...a, photoIds: null }, req);
});
