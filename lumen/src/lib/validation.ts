import { z } from "zod";

const trimmed = (max: number) => z.string().trim().max(max);

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")).pipe(z.string().max(200));

export const signupSchema = z.object({
  name: trimmed(80).min(2, "Studio name is too short"),
  email: emailSchema,
  password: z.string().min(8, "Use at least 8 characters").max(200),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(200),
});

export const downloadPolicySchema = z.enum(["NONE", "WEB", "FULL", "PAID"]);

const optionalEmail = z.union([z.literal(""), emailSchema]);

/** "YYYY-MM-DD" → end of that day (UTC), or null. */
const expirySchema = z
  .union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")])
  .optional()
  .transform((v) => (v ? new Date(`${v}T23:59:59.999Z`) : v === undefined ? undefined : null));

export const galleryCreateSchema = z.object({
  title: trimmed(120).min(1, "Give the gallery a title"),
  clientName: trimmed(120).default(""),
  clientEmail: optionalEmail.default(""),
  pin: z
    .union([z.literal(""), z.null(), z.string().trim().regex(/^[A-Za-z0-9]{4,12}$/, "PIN must be 4–12 letters or digits")])
    .optional()
    .transform((v) => (v ? v : null)),
  downloadPolicy: downloadPolicySchema.default("WEB"),
  downloadPrice: z.number().int().min(0).max(1_000_000).default(0),
  watermark: z.boolean().default(false),
  published: z.boolean().default(false),
  expiresAt: expirySchema,
  faceSearch: z.boolean().default(false),
  guestAccess: z.enum(["MATCHES_ONLY", "FULL_GALLERY"]).default("MATCHES_ONLY"),
});

export const galleryUpdateSchema = z
  .object({
    title: trimmed(120).min(1, "Give the gallery a title"),
    clientName: trimmed(120),
    clientEmail: optionalEmail,
    pin: z
      .union([z.literal(""), z.null(), z.string().trim().regex(/^[A-Za-z0-9]{4,12}$/, "PIN must be 4–12 letters or digits")])
      .transform((v) => (v ? v : null)),
    downloadPolicy: downloadPolicySchema,
    downloadPrice: z.number().int().min(0).max(1_000_000),
    watermark: z.boolean(),
    published: z.boolean(),
    expiresAt: expirySchema,
    coverPhotoId: z.string().max(40).nullable(),
    faceSearch: z.boolean(),
    guestAccess: z.enum(["MATCHES_ONLY", "FULL_GALLERY"]),
  })
  .partial();

export const productSchema = z.object({
  name: trimmed(80).min(1, "Name the product"),
  priceCents: z.number().int().min(0).max(1_000_000),
  active: z.boolean().default(true),
});

export const productUpdateSchema = productSchema.partial();

export const settingsSchema = z.object({
  name: trimmed(80).min(2, "Studio name is too short"),
  watermarkText: trimmed(60),
});

export const pinSchema = z.object({ pin: z.string().trim().min(1, "Enter the PIN").max(20) });

export const favoriteSchema = z.object({ photoId: z.string().min(1).max(40) });

export const submissionSchema = z.object({
  name: trimmed(120).min(1, "Enter your name"),
  email: emailSchema,
  message: trimmed(2000).default(""),
});

export const cartItemSchema = z.object({
  photoId: z.string().min(1).max(40),
  kind: z.enum(["DOWNLOAD", "PRINT"]),
  productId: z.string().max(40).optional(),
  quantity: z.number().int().min(1).max(99).default(1),
});

export const guestRegisterSchema = z.object({
  name: trimmed(120).default(""),
  email: z.union([z.literal(""), emailSchema]).default(""),
  consent: z.literal("yes", { message: "Please agree to the face search notice to continue." }),
});

export const checkoutSchema = z.object({
  name: trimmed(120).min(1, "Enter your name"),
  email: emailSchema,
  items: z.array(cartItemSchema).min(1, "Your cart is empty").max(200),
});

