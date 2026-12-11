import { createHash, timingSafeEqual } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { DownloadPolicy, Gallery } from "@prisma/client";
import { getStudioId } from "./auth";
import { COOKIE } from "./config";
import { db } from "./db";
import { isProduction, sessionSecret } from "./env";
import { HttpError } from "./http";

/**
 * Every client-facing image, download and gallery API goes through
 * `resolveGalleryAccess`. Checks, in order:
 *   1. gallery exists
 *   2. the signed-in studio owns it  → full access (preview of unpublished, etc.)
 *   3. published
 *   4. not expired
 *   5. PIN cookie valid (when a PIN is set)
 */
export type DenyReason = "not_found" | "unpublished" | "expired" | "locked";

export type GalleryAccess =
  | { ok: true; gallery: Gallery; isOwner: boolean }
  | { ok: false; reason: DenyReason; gallery: Gallery | null };

export function isExpired(g: Pick<Gallery, "expiresAt">, now = new Date()): boolean {
  return !!g.expiresAt && g.expiresAt.getTime() <= now.getTime();
}

/** Fingerprint of the current PIN so changing it invalidates old unlock cookies. */
function pinFingerprint(g: Pick<Gallery, "id" | "pin">): string {
  return createHash("sha256").update(`${g.id}:${g.pin ?? ""}`).digest("base64url").slice(0, 16);
}

export function pinCookieName(galleryId: string) {
  return `${COOKIE.pinPrefix}${galleryId}`;
}

export async function createPinCookie(g: Pick<Gallery, "id" | "pin">) {
  const token = await new SignJWT({ fp: pinFingerprint(g) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(g.id)
    .setAudience("gallery-pin")
    .setExpirationTime("30d")
    .sign(sessionSecret());
  cookies().set(pinCookieName(g.id), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
}

async function hasValidPinCookie(g: Pick<Gallery, "id" | "pin">): Promise<boolean> {
  const token = cookies().get(pinCookieName(g.id))?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { audience: "gallery-pin", subject: g.id });
    return payload.fp === pinFingerprint(g);
  } catch {
    return false;
  }
}

export function pinMatches(g: Pick<Gallery, "pin">, attempt: string): boolean {
  if (!g.pin) return true;
  const a = createHash("sha256").update(g.pin).digest();
  const b = createHash("sha256").update(attempt.trim()).digest();
  return timingSafeEqual(a, b);
}

export async function checkAccess(gallery: Gallery | null): Promise<GalleryAccess> {
  if (!gallery) return { ok: false, reason: "not_found", gallery: null };
  const studioId = await getStudioId();
  if (studioId && studioId === gallery.studioId) return { ok: true, gallery, isOwner: true };
  if (!gallery.published) return { ok: false, reason: "unpublished", gallery };
  if (isExpired(gallery)) return { ok: false, reason: "expired", gallery };
  if (gallery.pin && !(await hasValidPinCookie(gallery))) return { ok: false, reason: "locked", gallery };
  return { ok: true, gallery, isOwner: false };
}

export async function resolveGalleryBySlug(slug: string): Promise<GalleryAccess> {
  const gallery = await db.gallery.findUnique({ where: { slug } });
  return checkAccess(gallery);
}

export async function resolveGalleryById(id: string): Promise<GalleryAccess> {
  const gallery = await db.gallery.findUnique({ where: { id } });
  return checkAccess(gallery);
}

const DENY_STATUS: Record<DenyReason, number> = { not_found: 404, unpublished: 404, expired: 410, locked: 401 };
const DENY_MESSAGE: Record<DenyReason, string> = {
  not_found: "Gallery not found.",
  unpublished: "Gallery not found.",
  expired: "This gallery has expired.",
  locked: "Enter the gallery PIN first.",
};

/** For API routes: throw the right HTTP error unless access is granted. */
export async function requireGallerySlug(slug: string) {
  const a = await resolveGalleryBySlug(slug);
  if (!a.ok) throw new HttpError(DENY_STATUS[a.reason], DENY_MESSAGE[a.reason]);
  return a;
}

export async function requireGalleryId(id: string) {
  const a = await resolveGalleryById(id);
  if (!a.ok) throw new HttpError(DENY_STATUS[a.reason], DENY_MESSAGE[a.reason]);
  return a;
}

/** What a client may download for free under a gallery's policy. */
export type FreeDownload = "none" | "web" | "full";

export function freeDownload(policy: DownloadPolicy, isOwner: boolean): FreeDownload {
  if (isOwner) return "full";
  if (policy === "FULL") return "full";
  if (policy === "WEB") return "web";
  return "none"; // NONE, and PAID (bought copies come from the order page)
}
