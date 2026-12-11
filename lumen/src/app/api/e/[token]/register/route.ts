import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { appUrl } from "@/lib/env";
import { detectFaces, faceEngineAvailable } from "@/lib/faces/engine";
import { matchAgainstGallery } from "@/lib/faces/match";
import { resolveEvent } from "@/lib/guest";
import { HttpError, handle, json } from "@/lib/http";
import { randomToken } from "@/lib/ids";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { guestRegisterSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

const SELFIE_MAX_BYTES = 15 * 1024 * 1024;

type Ctx = { params: { token: string } };

/**
 * A guest registers a selfie from the event QR page. The selfie is analysed
 * in memory and discarded; only its 128-number face template is kept.
 */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const limit = rateLimit(`guest-register:${clientIp(req)}:${params.token}`, 10, 60 * 60 * 1000);
  if (!limit.ok) throw new HttpError(429, "Too many tries from this device. Please wait a while and try again.");

  const event = await resolveEvent(params.token);
  if (!event.ok) throw new HttpError(event.reason === "expired" ? 410 : 404, event.reason === "expired" ? "This gallery has expired." : "This QR code is no longer active.");
  const { gallery } = event;
  if (!(await faceEngineAvailable())) throw new HttpError(503, "Face search is temporarily unavailable. Please try again later.");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Expected a selfie upload.");
  }
  const input = guestRegisterSchema.parse({
    name: form.get("name") ?? "",
    email: form.get("email") ?? "",
    consent: form.get("consent") ?? "",
  });
  const file = form.get("selfie");
  if (!(file instanceof File) || file.size === 0) throw new HttpError(400, "Take a selfie first.");
  if (file.size > SELFIE_MAX_BYTES) throw new HttpError(413, "That photo is too large. Please take a new selfie.");

  let faces;
  try {
    faces = await detectFaces(Buffer.from(await file.arrayBuffer()), { minConfidence: 0.6 });
  } catch {
    throw new HttpError(415, "We couldn't read that photo. Please take a new selfie.");
  }
  if (!faces.length) throw new HttpError(422, "We couldn't see a face. Try again facing the camera, in good light, without sunglasses.");
  const face = faces.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)); // the person holding the phone
  if (face.w < 0.08) throw new HttpError(422, "Your face is too small in that photo. Hold the camera a little closer.");

  const matches = await matchAgainstGallery(gallery.id, face.descriptor);
  const guest = await db.guest.create({
    data: {
      galleryId: gallery.id,
      token: randomToken(24),
      name: input.name,
      email: input.email,
      descriptor: face.descriptor,
      consentAt: new Date(),
      // Matches found now are shown right away; only later ones trigger emails.
      matches: { create: matches.map((m) => ({ photoId: m.photoId, distance: m.distance, notified: true })) },
    },
  });

  if (guest.email) {
    const studio = await db.studio.findUniqueOrThrow({ where: { id: gallery.studioId }, select: { name: true } });
    const n = matches.length;
    void sendEmail({
      to: guest.email,
      subject: n ? `${n} photo${n === 1 ? "" : "s"} of you from ${gallery.title}` : `Your photo link for ${gallery.title}`,
      heading: n ? `We found ${n} photo${n === 1 ? "" : "s"} of you` : "You're all set",
      body: n
        ? [`Here's your private link to your photos from “${gallery.title}” by ${studio.name}.`, "New photos of you will show up there automatically, and we'll email you when they do."]
        : [`We haven't found you in “${gallery.title}” yet. Photos may still be uploading.`, "We'll check every new photo against your selfie and email you when we find you."],
      cta: { label: "Open your photos", url: `${appUrl()}/me/${guest.token}` },
      footer: "Keep this email: the link is private to you. Your selfie was not stored. Open the link to delete your face data at any time.",
    });
  }

  return json({ token: guest.token, matches: matches.length }, { status: 201 });
});
