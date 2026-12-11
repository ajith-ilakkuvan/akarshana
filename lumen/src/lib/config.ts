/** Product name, in one place so the app is easy to rename. */
export const APP_NAME = "Lumen";

export const UPLOAD_MAX_BYTES = 80 * 1024 * 1024;
export const UPLOAD_CONCURRENCY = 3;
export const ACCEPTED_MIME = ["image/jpeg", "image/png", "image/webp", "image/tiff"] as const;

export const VARIANTS = {
  preview: { size: 1800, quality: 82 },
  thumb: { size: 600, quality: 76 },
  web: { size: 2048, quality: 88 },
} as const;

export const COOKIE = {
  session: "lumen_session",
  visitor: "lumen_vid",
  pinPrefix: "lumen_pin_",
} as const;
