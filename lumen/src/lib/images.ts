import sharp, { type Metadata } from "sharp";
import { VARIANTS } from "./config";
import { HttpError } from "./http";
import { keys, storage } from "./storage";

sharp.cache(false);

const FORMAT_MIME: Record<string, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  tiff: "image/tiff",
};

export type ProcessedUpload = {
  mime: string;
  width: number;
  height: number;
  preview: Buffer;
  thumb: Buffer;
};

/**
 * Sniff the real format with sharp (never trust extension or declared mime),
 * then build the preview and thumb derivatives after applying EXIF rotation.
 */
export async function processUpload(input: Buffer): Promise<ProcessedUpload> {
  let meta: Metadata;
  try {
    meta = await sharp(input, { failOn: "error" }).metadata();
  } catch {
    throw new HttpError(415, "That file is not a readable image.");
  }
  const mime = meta.format ? FORMAT_MIME[meta.format] : undefined;
  if (!mime) throw new HttpError(415, "Only JPEG, PNG, WebP and TIFF images are accepted.");
  if (!meta.width || !meta.height) throw new HttpError(415, "Could not read the image dimensions.");

  // EXIF orientations 5-8 swap width and height once rotated.
  const swap = (meta.orientation ?? 1) >= 5;
  const width = swap ? meta.height : meta.width;
  const height = swap ? meta.width : meta.height;

  const [preview, thumb] = await Promise.all([
    derive(input, VARIANTS.preview.size, VARIANTS.preview.quality),
    derive(input, VARIANTS.thumb.size, VARIANTS.thumb.quality),
  ]);
  return { mime, width, height, preview, thumb };
}

/** Resize to fit a square of `size` (long edge), auto-rotate, flatten, JPEG. */
export function derive(input: Buffer, size: number, quality: number): Promise<Buffer> {
  return sharp(input, { failOn: "error" })
    .rotate()
    .resize(size, size, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality, progressive: true, chromaSubsampling: quality >= 85 ? "4:4:4" : "4:2:0" })
    .toBuffer();
}

/** Store the untouched original plus both derivatives. */
export async function storePhoto(galleryId: string, photoId: string, original: Buffer, p: ProcessedUpload) {
  const s = storage();
  await Promise.all([
    s.put(keys.original(galleryId, photoId), original, p.mime),
    s.put(keys.preview(galleryId, photoId), p.preview, "image/jpeg"),
    s.put(keys.thumb(galleryId, photoId), p.thumb, "image/jpeg"),
  ]);
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
}

/**
 * Composite a tiled, rotated, semi-transparent text watermark over a JPEG.
 * Applied on the fly to preview and thumb responses only.
 */
export async function watermark(jpeg: Buffer, text: string): Promise<Buffer> {
  const label = text.trim().slice(0, 60);
  if (!label) return jpeg;
  const img = sharp(jpeg);
  const { width = 0, height = 0 } = await img.metadata();
  if (!width || !height) return jpeg;

  const fontSize = Math.max(14, Math.round(Math.max(width, height) / 30));
  // Generous estimate of rendered text width so the tile never clips it.
  const textW = Math.round(label.length * fontSize * 0.72 + fontSize);
  const tileW = Math.round(textW * 1.45);
  const tileH = Math.round(fontSize * 3.6);
  const shadow = Math.max(1, Math.round(fontSize / 18));
  const t = escapeXml(label);
  const font = `font-family="Inter, DejaVu Sans, Helvetica, Arial, sans-serif" font-size="${fontSize}" font-weight="600" letter-spacing="${Math.round(fontSize * 0.06)}"`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs>
    <pattern id="wm" width="${tileW}" height="${tileH}" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
      <text x="${shadow}" y="${fontSize * 1.5 + shadow}" ${font} fill="#000000" fill-opacity="0.16">${t}</text>
      <text x="0" y="${fontSize * 1.5}" ${font} fill="#ffffff" fill-opacity="0.42">${t}</text>
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#wm)"/>
</svg>`;

  return img
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 82, progressive: true })
    .toBuffer();
}
