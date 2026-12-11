import { requireGallerySlug } from "@/lib/access";
import { zipDownload } from "@/lib/clientActions";
import { handle } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 300;

type Ctx = { params: { slug: string } };

/** GET ?scope=all|favorites — streamed zip, policy enforced server-side. */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const a = await requireGallerySlug(params.slug);
  return zipDownload({ ...a, photoIds: null }, req);
});
