import Link from "next/link";
import { NewGallery } from "@/components/studio/NewGallery";
import { isExpired } from "@/lib/access";
import { requireStudioPage } from "@/lib/auth";
import { db } from "@/lib/db";
import { currency } from "@/lib/env";
import { formatDate, plural } from "@/lib/format";

export const metadata = { title: "Galleries" };
export const dynamic = "force-dynamic";

export default async function StudioHome() {
  const studio = await requireStudioPage();
  const galleries = await db.gallery.findMany({
    where: { studioId: studio.id },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { photos: true, favorites: true, submissions: true } },
      // Only paid orders with prints need the studio to do anything.
      orders: { where: { status: "PAID", items: { some: { kind: "PRINT" } } }, select: { id: true } },
    },
  });

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{studio.name}</p>
          <h1 className="mt-2 font-serif text-4xl tracking-tight">Galleries</h1>
        </div>
        <NewGallery currency={currency()} />
      </div>

      {galleries.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-20 text-center">
          <p className="font-serif text-2xl">No galleries yet</p>
          <p className="mt-2 max-w-sm text-sm text-ink-soft">
            Create a gallery for a shoot, drop in the photos, and send your client the private link.
          </p>
          <div className="mt-6"><NewGallery currency={currency()} /></div>
        </div>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {galleries.map((g) => {
            const expired = isExpired(g);
            const toFulfil = g.orders.length;
            return (
              <li key={g.id}>
                <Link href={`/studio/galleries/${g.id}`} className="group block">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-paper-deep">
                    {g.coverPhotoId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/img/${g.coverPhotoId}/thumb`} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-ink-mute">No photos yet</div>
                    )}
                    <div className="absolute left-3 top-3 flex gap-1.5">
                      {expired ? (
                        <span className="badge bg-white/90 text-ink-soft">Expired</span>
                      ) : g.published ? (
                        <span className="badge bg-white/90 text-emerald-700">● Live</span>
                      ) : (
                        <span className="badge bg-white/90 text-ink-mute">Draft</span>
                      )}
                      {g.pin && <span className="badge bg-white/90 text-ink-soft">PIN</span>}
                      {toFulfil > 0 && <span className="badge bg-accent text-white">{plural(toFulfil, "order")} to fulfil</span>}
                    </div>
                  </div>
                  <div className="mt-3">
                    <h2 className="font-serif text-xl leading-snug group-hover:text-accent">{g.title}</h2>
                    <p className="mt-1 text-xs text-ink-mute">
                      {[g.clientName, plural(g._count.photos, "photo"), g._count.submissions ? plural(g._count.submissions, "selection") : null, formatDate(g.createdAt)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
