import { db } from "../db";
import { faceDistance, faceThreshold } from "./engine";

/** Best distance per photo for one face template, keeping only matches. */
export async function matchAgainstGallery(galleryId: string, descriptor: number[]) {
  const faces = await db.face.findMany({ where: { galleryId }, select: { photoId: true, descriptor: true } });
  const limit = faceThreshold();
  const best = new Map<string, number>();
  for (const f of faces) {
    const d = faceDistance(descriptor, f.descriptor);
    if (d <= limit && d < (best.get(f.photoId) ?? Infinity)) best.set(f.photoId, d);
  }
  return Array.from(best, ([photoId, distance]) => ({ photoId, distance }));
}
