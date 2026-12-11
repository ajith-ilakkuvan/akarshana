import sharp from "sharp";
import { resolveEvent } from "@/lib/guest";
import { errorJson } from "@/lib/http";
import { keys, storage } from "@/lib/storage";

export const runtime = "nodejs";

/**
 * Tiny, heavily blurred cover for the QR landing page's backdrop. Gives the
 * page atmosphere without showing any photo to people who only have the QR.
 */
export async function GET(_req: Request, { params }: { params: { token: string } }) {
  const event = await resolveEvent(params.token);
  if (!event.ok || !event.gallery.coverPhotoId) return errorJson(404, "Not found");
  try {
    const thumb = await storage().get(keys.thumb(event.gallery.id, event.gallery.coverPhotoId));
    const body = await sharp(thumb).resize(48).blur(4).jpeg({ quality: 60 }).toBuffer();
    return new Response(new Uint8Array(body), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" } });
  } catch {
    return errorJson(404, "Not found");
  }
}
