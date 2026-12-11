import type { Metadata } from "next";
import { ClientGallery, type ClientGalleryData } from "@/components/gallery/ClientGallery";
import { StatusScreen } from "@/components/StatusScreen";
import { FEATURES } from "@/lib/config";
import { db } from "@/lib/db";
import { currency } from "@/lib/env";
import { resolveGuest } from "@/lib/guest";
import { getVisitorId } from "@/lib/visitor";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your photos", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** A guest's private face-search results: their matches, or the whole gallery if the studio allows. */
export default async function GuestPage({ params }: { params: { token: string } }) {
  const r = await resolveGuest(params.token);
  if (!r.ok) {
    return r.reason === "expired" ? (
      <StatusScreen eyebrow="Gallery closed" title="This gallery has expired">
        Your face data was deleted when it closed. Contact the photographer if you still need your photos.
      </StatusScreen>
    ) : (
      <StatusScreen eyebrow="Your photos" title="This link isn't available">
        It may have been deleted, or the photographer turned off face search for this gallery.
      </StatusScreen>
    );
  }

  const { guest, gallery, matchIds, scope } = r;
  const visitorId = getVisitorId();
  const [studio, photos, favorites, products] = await Promise.all([
    db.studio.findUniqueOrThrow({ where: { id: gallery.studioId }, select: { name: true } }),
    db.photo.findMany({
      where: { galleryId: gallery.id, ...(scope.photoIds ? { id: { in: matchIds } } : {}) },
      orderBy: { position: "asc" },
      select: { id: true, filename: true, width: true, height: true },
    }),
    visitorId ? db.favorite.findMany({ where: { galleryId: gallery.id, visitorId }, select: { photoId: true } }) : [],
    FEATURES.prints
      ? db.printProduct.findMany({ where: { studioId: gallery.studioId, active: true }, orderBy: { priceCents: "asc" }, select: { id: true, name: true, priceCents: true } })
      : [],
    db.guest.update({ where: { id: guest.id }, data: { lastViewedAt: new Date() } }),
  ]);
  const visible = new Set(photos.map((p) => p.id));

  const data: ClientGalleryData = {
    slug: gallery.slug,
    title: gallery.title,
    clientName: gallery.clientName,
    studioName: studio.name,
    // The cover must be a photo this guest may see.
    coverPhotoId: gallery.coverPhotoId && visible.has(gallery.coverPhotoId) && !scope.photoIds ? gallery.coverPhotoId : (matchIds[0] ?? null),
    downloadPolicy: gallery.downloadPolicy,
    downloadPrice: gallery.downloadPrice,
    expiresAt: gallery.expiresAt?.toISOString() ?? null,
    currency: currency(),
    photos,
    favoriteIds: favorites.map((f) => f.photoId).filter((id) => visible.has(id)),
    products,
    urls: { api: `/api/me/${params.token}`, img: `/api/me/${params.token}/img` },
    guest: {
      token: params.token,
      name: guest.name,
      hasEmail: !!guest.email,
      matchIds,
      fullGallery: !scope.photoIds,
      retakeHref: gallery.guestToken ? `/e/${gallery.guestToken}` : null,
    },
    previewMode: false,
    unpublishedPreview: false,
  };
  return <ClientGallery data={data} />;
}
