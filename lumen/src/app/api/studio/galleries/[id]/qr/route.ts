import QRCode from "qrcode";
import { requireStudioApi } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { HttpError, contentDisposition, handle } from "@/lib/http";
import { slugify } from "@/lib/ids";

export const runtime = "nodejs";

/** The event QR code as a print-ready PNG (or SVG with ?format=svg). Studio only. */
export const GET = handle(async (req: Request, { params }: { params: { id: string } }) => {
  const studioId = await requireStudioApi();
  const g = await db.gallery.findFirst({ where: { id: params.id, studioId }, select: { title: true, guestToken: true, faceSearch: true } });
  if (!g) throw new HttpError(404, "Gallery not found.");
  if (!g.faceSearch || !g.guestToken) throw new HttpError(409, "Turn on guest face search first.");
  const url = `${appUrl()}/e/${g.guestToken}`;
  const name = `${slugify(g.title) || "gallery"}-qr`;
  const opts = { errorCorrectionLevel: "M" as const, margin: 2, color: { dark: "#1B1A18", light: "#FFFFFF" } };
  const headers = { "Cache-Control": "private, no-store" };

  if (new URL(req.url).searchParams.get("format") === "svg") {
    const svg = await QRCode.toString(url, { ...opts, type: "svg" });
    return new Response(svg, { headers: { ...headers, "Content-Type": "image/svg+xml", "Content-Disposition": contentDisposition(`${name}.svg`, "attachment") } });
  }
  const png = await QRCode.toBuffer(url, { ...opts, type: "png", width: 1200 });
  return new Response(new Uint8Array(png), { headers: { ...headers, "Content-Type": "image/png", "Content-Disposition": contentDisposition(`${name}.png`, "attachment") } });
});
