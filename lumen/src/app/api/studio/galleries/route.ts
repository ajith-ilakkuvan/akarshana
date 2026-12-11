import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { handle, json, parseJson } from "@/lib/http";
import { randomSlugPart, randomToken, slugify } from "@/lib/ids";
import { galleryCreateSchema } from "@/lib/validation";

export const POST = handle(async (req: Request) => {
  const studioId = await requireStudioApi();
  const input = await parseJson(req, galleryCreateSchema);
  const gallery = await db.gallery.create({
    data: {
      ...input,
      expiresAt: input.expiresAt ?? null,
      studioId,
      // The random suffix makes share links unguessable from the title alone.
      slug: `${slugify(input.title).slice(0, 32)}-${randomSlugPart(8)}`,
      guestToken: input.faceSearch ? randomToken(18) : null,
    },
    select: { id: true, slug: true },
  });
  return json(gallery, { status: 201 });
});
