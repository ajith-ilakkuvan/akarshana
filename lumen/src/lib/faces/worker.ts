import { db } from "../db";
import { sendEmail } from "../email";
import { appUrl } from "../env";
import { keys, storage } from "../storage";
import { detectFaces, faceDistance, faceEngineAvailable, faceThreshold } from "./engine";

/**
 * Background face indexing, in-process.
 *
 * Photos in face-search galleries are queued (faceStatus = PENDING) on upload
 * or when face search is switched on. The worker claims one photo at a time
 * with SELECT … FOR UPDATE SKIP LOCKED, so several server instances can run
 * it safely. For each photo it stores the faces it finds, checks them against
 * the gallery's registered guests, and records new matches. Once a gallery's
 * queue is empty, guests with new matches get one email.
 *
 * For heavy use, run the same loop in a separate process (see README).
 */

const STALE_MS = 10 * 60 * 1000; // PROCESSING longer than this = crashed, retry
const NOTIFY_SETTLE_MS = 60 * 1000; // wait for a burst of uploads to finish before emailing

type State = { running: boolean; again: boolean; timer: NodeJS.Timeout | null };
const g = globalThis as unknown as { lumenFaceWorker?: State };
const state: State = (g.lumenFaceWorker ??= { running: false, again: false, timer: null });

/** Ask the worker to run. Cheap and safe to call often. */
export function kickFaceWorker() {
  if (state.running) {
    state.again = true;
    return;
  }
  state.running = true;
  void run().finally(() => {
    state.running = false;
    if (state.again) {
      state.again = false;
      kickFaceWorker();
    }
  });
}

function later(ms: number) {
  if (state.timer) return;
  state.timer = setTimeout(() => {
    state.timer = null;
    kickFaceWorker();
  }, ms);
  state.timer.unref?.();
}

async function run() {
  try {
    await db.photo.updateMany({
      where: { faceStatus: "PROCESSING", faceAt: { lt: new Date(Date.now() - STALE_MS) } },
      data: { faceStatus: "PENDING" },
    });
    const pending = await db.photo.count({ where: { faceStatus: "PENDING" } });
    if (pending && !(await faceEngineAvailable())) return; // leave queued; nothing we can do here
    for (;;) {
      const claimed = await claim();
      if (!claimed) break;
      await indexPhoto(claimed.id, claimed.galleryId);
    }
    await notifyGuests();
    await purgeExpired();
  } catch (e) {
    console.error("[faces] worker error:", e);
    later(30_000);
  }
}

async function claim(): Promise<{ id: string; galleryId: string } | null> {
  const rows = await db.$queryRaw<{ id: string; galleryId: string }[]>`
    UPDATE "Photo" SET "faceStatus" = 'PROCESSING'::"FaceStatus", "faceAt" = now()
    WHERE id = (
      SELECT p.id FROM "Photo" p JOIN "Gallery" g ON g.id = p."galleryId"
      WHERE p."faceStatus" = 'PENDING'::"FaceStatus" AND g."faceSearch" = true
        AND (g."expiresAt" IS NULL OR g."expiresAt" > now())
      ORDER BY p."createdAt" ASC
      LIMIT 1
      FOR UPDATE OF p SKIP LOCKED
    )
    RETURNING id, "galleryId"`;
  return rows[0] ?? null;
}

async function indexPhoto(photoId: string, galleryId: string) {
  try {
    const preview = await storage().get(keys.preview(galleryId, photoId));
    const faces = await detectFaces(preview);
    const guests = await db.guest.findMany({ where: { galleryId }, select: { id: true, descriptor: true } });
    const limit = faceThreshold();
    const matches: { guestId: string; photoId: string; distance: number }[] = [];
    for (const guest of guests) {
      let best = Infinity;
      for (const f of faces) best = Math.min(best, faceDistance(guest.descriptor, f.descriptor));
      if (best <= limit) matches.push({ guestId: guest.id, photoId, distance: best });
    }

    await db.$transaction(async (tx) => {
      // Face search may have been switched off while we worked: store nothing then.
      const gallery = await tx.gallery.findUnique({ where: { id: galleryId }, select: { faceSearch: true } });
      if (!gallery?.faceSearch) return;
      await tx.face.deleteMany({ where: { photoId } });
      if (faces.length) {
        await tx.face.createMany({ data: faces.map((f) => ({ ...f, galleryId, photoId })) });
      }
      if (matches.length) await tx.guestMatch.createMany({ data: matches, skipDuplicates: true });
      await tx.photo.update({ where: { id: photoId }, data: { faceStatus: "DONE", faceAt: new Date() } });
    });
  } catch (e) {
    console.error(`[faces] photo ${photoId} failed:`, (e as Error).message);
    await db.photo.updateMany({ where: { id: photoId }, data: { faceStatus: "FAILED", faceAt: new Date() } }).catch(() => {});
  }
}

/** One email per guest per burst of uploads, once their gallery is fully scanned. */
async function notifyGuests() {
  const pending = await db.guestMatch.findMany({
    where: { notified: false, guest: { email: { not: "" } } },
    select: { guestId: true, createdAt: true, guest: { select: { galleryId: true } } },
  });
  if (!pending.length) return;

  const byGuest = new Map<string, { galleryId: string; newest: number; count: number }>();
  for (const m of pending) {
    const e = byGuest.get(m.guestId) ?? { galleryId: m.guest.galleryId, newest: 0, count: 0 };
    e.newest = Math.max(e.newest, m.createdAt.getTime());
    e.count++;
    byGuest.set(m.guestId, e);
  }

  let waiting = false;
  for (const [guestId, info] of Array.from(byGuest)) {
    const busy = await db.photo.count({ where: { galleryId: info.galleryId, faceStatus: { in: ["PENDING", "PROCESSING"] } } });
    if (busy || Date.now() - info.newest < NOTIFY_SETTLE_MS) {
      waiting = true;
      continue;
    }
    const guest = await db.guest.findUnique({
      where: { id: guestId },
      include: { gallery: { select: { title: true, published: true, expiresAt: true, studio: { select: { name: true } } } } },
    });
    if (!guest) continue;
    // Mark first so a slow or failing mail server can't cause repeat emails.
    await db.guestMatch.updateMany({ where: { guestId, notified: false }, data: { notified: true } });
    if (!guest.gallery.published || (guest.gallery.expiresAt && guest.gallery.expiresAt < new Date())) continue;
    await sendEmail({
      to: guest.email,
      subject: `${info.count} new photo${info.count === 1 ? "" : "s"} of you from ${guest.gallery.title}`,
      heading: `We found ${info.count} more photo${info.count === 1 ? "" : "s"} of you`,
      body: [
        `${guest.gallery.studio.name} just added photos to “${guest.gallery.title}”, and ${info.count === 1 ? "one of them looks" : "some of them look"} like you.`,
      ],
      cta: { label: "See your photos", url: `${appUrl()}/me/${guest.token}` },
      footer: "You're getting this because you registered a selfie for this gallery. Open the link to delete your face data at any time.",
    });
  }
  if (waiting) later(NOTIFY_SETTLE_MS + 5_000);
}

/** Face data is kept only while the gallery is open. */
async function purgeExpired() {
  const now = new Date();
  await db.guest.deleteMany({ where: { gallery: { expiresAt: { lt: now } } } });
  const faces = await db.face.deleteMany({ where: { gallery: { expiresAt: { lt: now } } } });
  if (faces.count) {
    // Re-scan if the studio extends the gallery later.
    await db.photo.updateMany({
      where: { gallery: { expiresAt: { lt: now } }, faceStatus: "DONE" },
      data: { faceStatus: "PENDING", faceAt: now },
    });
  }
}

/** Studio switched face search on: queue every photo not yet scanned. */
export async function enableFaceSearch(galleryId: string) {
  await db.photo.updateMany({
    where: { galleryId, faceStatus: { in: ["NONE", "FAILED"] } },
    data: { faceStatus: "PENDING", faceAt: new Date() },
  });
  kickFaceWorker();
}

/** Studio switched face search off: erase all face data for the gallery. */
export async function disableFaceSearch(galleryId: string) {
  await db.$transaction([
    db.guest.deleteMany({ where: { galleryId } }),
    db.face.deleteMany({ where: { galleryId } }),
    db.photo.updateMany({ where: { galleryId }, data: { faceStatus: "NONE", faceAt: new Date() } }),
  ]);
}
