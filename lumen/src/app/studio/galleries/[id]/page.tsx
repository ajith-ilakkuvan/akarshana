import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { GalleryManager, type ManagerData } from "@/components/studio/GalleryManager";
import { isExpired } from "@/lib/access";
import { requireStudioPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { faceEngineAvailable } from "@/lib/faces/engine";
import { appUrl, currency } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function GalleryPage({ params }: { params: { id: string } }) {
  const studio = await requireStudioPage();
  const g = await db.gallery.findFirst({
    where: { id: params.id, studioId: studio.id },
    include: {
      photos: { orderBy: { position: "asc" }, include: { _count: { select: { favorites: true, orderItems: true } } } },
      submissions: { orderBy: { createdAt: "desc" } },
      orders: { orderBy: { createdAt: "desc" }, include: { items: true } },
    },
  });
  if (!g) notFound();

  const [visitors, scan, guests, faces, engineOk] = await Promise.all([
    db.favorite.groupBy({ by: ["visitorId"], where: { galleryId: g.id } }),
    db.photo.groupBy({ by: ["faceStatus"], where: { galleryId: g.id }, _count: true }),
    db.guest.findMany({
      where: { galleryId: g.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, email: true, createdAt: true, lastViewedAt: true, _count: { select: { matches: true } } },
    }),
    db.face.count({ where: { galleryId: g.id } }),
    g.faceSearch ? faceEngineAvailable() : Promise.resolve(true),
  ]);
  const eventUrl = g.faceSearch && g.guestToken ? `${appUrl()}/e/${g.guestToken}` : null;

  const data: ManagerData = {
    gallery: {
      id: g.id,
      title: g.title,
      slug: g.slug,
      clientName: g.clientName,
      clientEmail: g.clientEmail,
      pin: g.pin ?? "",
      expiresAt: g.expiresAt ? g.expiresAt.toISOString().slice(0, 10) : "",
      expired: isExpired(g),
      published: g.published,
      downloadPolicy: g.downloadPolicy,
      downloadPrice: g.downloadPrice,
      watermark: g.watermark,
      coverPhotoId: g.coverPhotoId,
      faceSearch: g.faceSearch,
      guestAccess: g.guestAccess,
    },
    shareUrl: `${appUrl()}/g/${g.slug}`,
    currency: currency(),
    photos: g.photos.map((p) => ({
      id: p.id,
      filename: p.filename,
      width: p.width,
      height: p.height,
      sizeBytes: p.sizeBytes,
      favorites: p._count.favorites,
      ordered: p._count.orderItems > 0,
    })),
    favoriteVisitors: visitors.length,
    submissions: g.submissions.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      message: s.message,
      photoIds: s.photoIds,
      createdAt: s.createdAt.toISOString(),
    })),
    orders: g.orders.map((o) => ({
      id: o.id,
      token: o.token,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      status: o.status,
      totalCents: o.totalCents,
      currency: o.currency,
      createdAt: o.createdAt.toISOString(),
      galleryTitle: g.title,
      galleryId: g.id,
      items: o.items.map((i) => ({ id: i.id, label: i.label, kind: i.kind, quantity: i.quantity, unitCents: i.unitCents, photoId: i.photoId })),
    })),
    guests: {
      enabled: g.faceSearch,
      eventUrl,
      qrSvg: eventUrl ? await QRCode.toString(eventUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#1B1A18", light: "#FFFFFF" } }) : null,
      engineAvailable: engineOk,
      scan: Object.fromEntries(scan.map((s) => [s.faceStatus, s._count])),
      faces,
      list: guests.map((x) => ({
        id: x.id,
        name: x.name,
        email: x.email,
        matches: x._count.matches,
        createdAt: x.createdAt.toISOString(),
        lastViewedAt: x.lastViewedAt?.toISOString() ?? null,
      })),
    },
  };

  return <GalleryManager data={data} />;
}
