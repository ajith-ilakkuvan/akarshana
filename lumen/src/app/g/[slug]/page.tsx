import type { Metadata } from "next";
import { ClientGallery, type ClientGalleryData } from "@/components/gallery/ClientGallery";
import { PinGate } from "@/components/gallery/PinGate";
import { StatusScreen } from "@/components/StatusScreen";
import { resolveGalleryBySlug } from "@/lib/access";
import { FEATURES } from "@/lib/config";
import { db } from "@/lib/db";
import { currency } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { getVisitorId } from "@/lib/visitor";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const access = await resolveGalleryBySlug(params.slug);
  // Never leak gallery titles to link unfurlers unless the gallery is open.
  return {
    title: access.ok ? access.gallery.title : "Private gallery",
    robots: { index: false, follow: false },
  };
}

export default async function GalleryPage({ params }: Props) {
  const access = await resolveGalleryBySlug(params.slug);

  if (!access.ok) {
    const studio = access.gallery
      ? await db.studio.findUnique({ where: { id: access.gallery.studioId }, select: { name: true } })
      : null;
    if (access.reason === "locked") {
      return <PinGate slug={params.slug} title={access.gallery!.title} studioName={studio?.name ?? ""} />;
    }
    if (access.reason === "expired") {
      return (
        <StatusScreen eyebrow="Gallery closed" title="This gallery has expired" studioName={studio?.name}>
          It was available until {formatDate(access.gallery!.expiresAt)}. Contact your photographer if you need more time — they can reopen it.
        </StatusScreen>
      );
    }
    return (
      <StatusScreen eyebrow="Not available" title="This gallery isn't available" studioName={access.reason === "unpublished" ? studio?.name : undefined}>
        The link may be mistyped, or the gallery hasn&apos;t been published yet. Check the link your photographer sent you.
      </StatusScreen>
    );
  }

  const { gallery, isOwner } = access;
  const visitorId = getVisitorId();
  const [studio, photos, favorites, products] = await Promise.all([
    db.studio.findUniqueOrThrow({ where: { id: gallery.studioId }, select: { name: true } }),
    db.photo.findMany({
      where: { galleryId: gallery.id },
      orderBy: { position: "asc" },
      select: { id: true, filename: true, width: true, height: true },
    }),
    visitorId ? db.favorite.findMany({ where: { galleryId: gallery.id, visitorId }, select: { photoId: true } }) : [],
    FEATURES.prints
      ? db.printProduct.findMany({
          where: { studioId: gallery.studioId, active: true },
          orderBy: { priceCents: "asc" },
          select: { id: true, name: true, priceCents: true },
        })
      : [],
  ]);

  const data: ClientGalleryData = {
    slug: gallery.slug,
    title: gallery.title,
    clientName: gallery.clientName,
    studioName: studio.name,
    coverPhotoId: gallery.coverPhotoId ?? photos[0]?.id ?? null,
    downloadPolicy: gallery.downloadPolicy,
    downloadPrice: gallery.downloadPrice,
    expiresAt: gallery.expiresAt?.toISOString() ?? null,
    currency: currency(),
    photos,
    favoriteIds: favorites.map((f) => f.photoId),
    products,
    urls: { api: `/api/g/${gallery.slug}`, img: "/api/img" },
    guest: null,
    previewMode: isOwner && (!gallery.published || !!gallery.pin),
    unpublishedPreview: isOwner && !gallery.published,
  };
  return <ClientGallery data={data} />;
}
