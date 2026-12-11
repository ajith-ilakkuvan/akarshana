import type { Metadata } from "next";
import { SelfieForm } from "@/components/guest/SelfieForm";
import { StatusScreen } from "@/components/StatusScreen";
import { db } from "@/lib/db";
import { emailEnabled } from "@/lib/email";
import { faceEngineAvailable } from "@/lib/faces/engine";
import { resolveEvent } from "@/lib/guest";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Find your photos", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Where the event QR code points: consent + selfie → private results link. */
export default async function EventPage({ params }: { params: { token: string } }) {
  const event = await resolveEvent(params.token);
  if (!event.ok) {
    return event.reason === "expired" ? (
      <StatusScreen eyebrow="Gallery closed" title="This gallery has expired">Contact the photographer if you still need your photos.</StatusScreen>
    ) : (
      <StatusScreen eyebrow="Find your photos" title="This QR code isn't active">It may have been replaced. Ask the photographer for the current one.</StatusScreen>
    );
  }
  const { gallery } = event;
  if (!(await faceEngineAvailable())) {
    return <StatusScreen eyebrow="Find your photos" title="Face search is unavailable right now">Please try again later, or ask the photographer for the gallery link.</StatusScreen>;
  }
  const [studio, count] = await Promise.all([
    db.studio.findUniqueOrThrow({ where: { id: gallery.studioId }, select: { name: true } }),
    db.photo.count({ where: { galleryId: gallery.id } }),
  ]);

  return (
    <main className="min-h-screen">
      <div className="relative overflow-hidden bg-ink text-paper">
        {gallery.coverPhotoId && (
          // The cover is shown through the event link only as a blurred backdrop.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/e/${params.token}/cover`} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
        )}
        <div className="relative mx-auto max-w-lg px-6 pb-10 pt-14 text-center">
          <p className="eyebrow text-paper/70">{studio.name}</p>
          <h1 className="mt-3 font-serif text-4xl leading-tight tracking-tight sm:text-5xl">{gallery.title}</h1>
          <p className="mt-4 text-[15px] text-paper/80">
            Take a quick selfie and we&apos;ll find every photo you&apos;re in{count ? ` among ${count} photographs` : ""}.
          </p>
        </div>
      </div>
      <div className="mx-auto max-w-lg px-5 py-8">
        <SelfieForm eventToken={params.token} studioName={studio.name} emailOn={emailEnabled()} />
      </div>
    </main>
  );
}
