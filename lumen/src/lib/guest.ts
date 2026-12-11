import type { Gallery, Guest } from "@prisma/client";
import { isExpired } from "./access";
import type { ClientScope } from "./clientActions";
import { db } from "./db";
import { HttpError } from "./http";

/**
 * Guest face-search access. Two unguessable tokens:
 *  - gallery.guestToken: the event QR code. Anyone with it can register a
 *    selfie. It never grants photo access by itself.
 *  - guest.token: one guest's private results link.
 * Both stop working when the gallery is unpublished, expires, or face search
 * is turned off. The gallery PIN is not asked for: the QR code is the key.
 */

export type GalleryGate = { ok: true; gallery: Gallery } | { ok: false; reason: "not_found" | "expired" };

function gate(gallery: Gallery | null): GalleryGate {
  if (!gallery || !gallery.published || !gallery.faceSearch) return { ok: false, reason: "not_found" };
  if (isExpired(gallery)) return { ok: false, reason: "expired" };
  return { ok: true, gallery };
}

export async function resolveEvent(eventToken: string): Promise<GalleryGate> {
  return gate(await db.gallery.findUnique({ where: { guestToken: eventToken } }));
}

export type GuestAccessResult =
  | { ok: true; guest: Guest; gallery: Gallery; matchIds: string[]; scope: ClientScope }
  | { ok: false; reason: "not_found" | "expired"; gallery: Gallery | null };

export async function resolveGuest(token: string): Promise<GuestAccessResult> {
  const guest = await db.guest.findUnique({
    where: { token },
    include: { gallery: true, matches: { select: { photoId: true }, orderBy: { photo: { position: "asc" } } } },
  });
  if (!guest) return { ok: false, reason: "not_found", gallery: null };
  const g = gate(guest.gallery);
  if (!g.ok) return { ok: false, reason: g.reason, gallery: guest.gallery };
  const matchIds = guest.matches.map((m) => m.photoId);
  const mine = new Set(matchIds);
  const { gallery, matches: _m, ...rest } = guest;
  return {
    ok: true,
    guest: rest,
    gallery,
    matchIds,
    scope: { gallery, isOwner: false, photoIds: gallery.guestAccess === "FULL_GALLERY" ? null : mine, mine },
  };
}

export async function requireGuest(token: string) {
  const r = await resolveGuest(token);
  if (!r.ok) throw new HttpError(r.reason === "expired" ? 410 : 404, r.reason === "expired" ? "This gallery has expired." : "This link is no longer available.");
  return r;
}
