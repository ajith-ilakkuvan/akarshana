# Lumen

Photo delivery and sales for photo studios. Studios upload a shoot into a gallery and share a private link. Clients view, favorite, send a selection back, download, and buy downloads.

> **Prints are switched off for now.** `FEATURES.prints` in `src/lib/config.ts` is `false`. The price list, print options and print fulfilment are hidden, and checkout rejects print items. The data model and code are still there; set the flag to `true` to bring them back.

The product name lives in one place, `APP_NAME` in `src/lib/config.ts`.

## Setup

Requirements: Node 20.12+ (Node 22 recommended) and Docker with Compose v2.

```bash
cp .env.example .env          # then set SESSION_SECRET (openssl rand -base64 48)
npm install
npm run services:up           # Postgres 16 + MinIO + bucket init, waits until healthy
npm run db:push               # create the tables
npm run db:seed               # demo studio + 2 galleries of generated photos
npm run dev                   # http://localhost:3000
```

Demo login: **demo@lumen.test / demo1234**.

The seed creates two galleries:

- `/g/aria-dev-wedding-demo`: PIN `1234`, watermarked, paid downloads.
- `/g/hollis-family-demo`: no PIN, free web-size downloads.

**Without Docker:** set `STORAGE_DRIVER=local` (files go to `./storage`) and point `DATABASE_URL` at any Postgres 14+.

Other scripts: `npm run typecheck`, `npm run build`, `npm start`, `npm run services:down`.

### Trying the full flow

1. Sign up at `/signup` and create a gallery. Set a PIN, pick **Paid** downloads and turn on **Published**.
2. Drag photos onto the upload area. They upload three at a time, each with its own progress bar.
3. Copy the share link and open it in a private window. Enter the PIN, heart a few photos, then choose **Send selection**.
4. Open a photo, choose the bag icon (**Buy download**), add it to the cart, open **Cart** and check out.
5. With no Stripe key, you land on the built-in **test checkout**. Choose **Pay (test)** to get to `/order/<token>`, where you can download the full-resolution original.
6. Back in the studio, the gallery's **Selections** and **Orders** tabs (and `/studio/orders`) show what came in.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `SESSION_SECRET` | yes | At least 32 characters. Signs studio sessions and gallery-PIN cookies. The server refuses to start without it. |
| `DATABASE_URL` | yes | Postgres connection string. |
| `APP_URL` | yes | Public base URL, used for share links and Stripe redirect URLs. |
| `STORAGE_DRIVER` | | `s3` (default) or `local`. |
| `STORAGE_LOCAL_DIR` | | Folder for `local` storage. Default `./storage`. |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | for `s3` | Any S3-compatible store. Leave `S3_ENDPOINT` empty for AWS. For R2 use `https://<account>.r2.cloudflarestorage.com` and region `auto`. |
| `CURRENCY` | | ISO code for all prices. Default `usd`. |
| `STRIPE_SECRET_KEY` | | Turns on Stripe Checkout. Leave it empty to use the test checkout. |
| `STRIPE_WEBHOOK_SECRET` | with Stripe | Signing secret for `POST /api/stripe/webhook`. |
| `ALLOW_MOCK_CHECKOUT` | | The test checkout is disabled in production builds unless this is `true`. |

### Stripe

Create a webhook endpoint for `https://<your-host>/api/stripe/webhook` with these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` and `checkout.session.expired`.

To test locally, run:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copy the `whsec_…` value it prints into `STRIPE_WEBHOOK_SECRET`.

## Architecture

```
src/
  app/                    pages (App Router) and API route handlers
    g/[slug]              client gallery
    order/[token]         buyer's order page
    checkout/mock/[id]    test checkout (no Stripe key)
    studio/…              studio dashboard
    api/…                 all reads and writes; there are no server actions
  components/             UI (studio/, gallery/)
  lib/
    access.ts             THE access check for galleries, PIN cookies and download policy
    auth.ts               studio sessions (JWT cookie)
    storage.ts            local / S3 driver behind one interface
    images.ts             sniffing, derivatives, watermark
    downloads.ts          single downloads and streamed zips
    orders.ts             cart → order (server-side prices), Stripe / mock checkout
  middleware.ts           issues the anonymous visitor-id cookie on /g/* and /api/g/*
prisma/schema.prisma, prisma/seed.ts
```

### What is stored where

- **Postgres** holds everything except image bytes: studios, galleries, photo metadata (filename, mime, width, height, size, position), favorites, submissions, products and orders. Order items keep a snapshot of their label and unit price, so later price-list edits don't change past orders.
- **Object storage** (S3 bucket or `./storage`) holds three objects per photo:
  - `galleries/<galleryId>/<photoId>/original`: the uploaded file, byte for byte. It is never re-encoded.
  - `galleries/<galleryId>/<photoId>/preview.jpg`: 1800px long edge, JPEG q82.
  - `galleries/<galleryId>/<photoId>/thumb.jpg`: 600px long edge, JPEG q76.

  Both derivatives are made with sharp after EXIF rotation and have metadata stripped.

  The bucket is private. Nothing in it has a public URL, and there are no presigned URLs.
- **Computed on the fly:**
  - Watermarks are composited onto preview and thumb responses for clients.
  - Web-size downloads are 2048px JPEGs made from the original.
  - Zips are streamed with archiver, one entry at a time.
- **Browser:** the cart sits in `localStorage` per gallery. It holds only ids and quantities; the server ignores any price the client sends.

### How access checks work

Every image, download and gallery API goes through `lib/access.ts → checkAccess()`, which runs these checks in order:

1. The gallery exists.
2. If the signed-in studio owns it, access is granted. Owners see clean images and can preview unpublished or PIN-protected galleries.
3. The gallery is **published**.
4. The gallery is **not expired**. `expiresAt` is the end of the chosen day, UTC.
5. If a PIN is set, the request carries a valid **PIN cookie**. This is an HS256 JWT bound to the gallery id and a fingerprint of the current PIN, so changing the PIN locks everyone out again.

On top of that:

- **Image route** (`GET /api/img/:photoId/:variant`): only `thumb` and `preview` exist, so originals can never be fetched through it. Clients get a watermark when the gallery has watermarking on. A buyer's order page can show clean thumbnails of photos in their own paid order through `?order=<token>`.
- **Gallery downloads** (single photo and zip): the download policy is enforced on the server.
  - `NONE`: 403.
  - `WEB`: a 2048px JPEG.
  - `FULL`: the original.
  - `PAID`: 403. Purchased photos are only served from the order route.
- **Order downloads** (`/api/orders/:token/…`): need the unguessable 192-bit order token and an order in status `PAID` or `FULFILLED`. The photo must be in that order. Any photo in a paid order, print or download, can be downloaded at full resolution.
- **Studio APIs:** every query is scoped by `studioId`, so another studio's ids return 404.
- **Orders:** an order becomes `PAID` only through a signature-verified Stripe webhook, or through the test checkout when Stripe is not configured. The test checkout also requires the order token. Returning to the success URL changes nothing. Studios can only move orders to `FULFILLED` or `CANCELLED`.

### Other security notes

- **Studio sessions:** an HS256 JWT in an `httpOnly`, `sameSite=lax` cookie that is `secure` in production. Passwords are hashed with bcrypt (cost 12).
- **Rate limits:** in-memory, per process.

  | What | Limit |
  | --- | --- |
  | PIN attempts | 8 per 10 min per IP and gallery |
  | Login | 20 per 15 min per IP, and 8 per 15 min per email |
  | Signup | 10 per hour per IP |
  | Checkout | 30 per hour per IP |
  | Selection submits | 20 per hour per IP |
- **Validation:** every input is checked with zod.
- **Uploads:** checked by decoding the image with sharp. The extension and the declared mime type are ignored. Uploads larger than 80 MB are rejected.
- **Filenames:** cleaned on upload. `Content-Disposition` uses an ASCII fallback plus an RFC 5987 UTF-8 name.
- **Secrets:** read only in server modules, through `lib/env.ts`. Client components import only `lib/api.ts`, `lib/format.ts`, `lib/money.ts` and `lib/config.ts`.
- **Response headers:** `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and `Permissions-Policy`. Gallery and order pages are `noindex`.

## Decisions made along the way

- **Next.js 14.2.35** is the last 14.x release, as the brief asked. `npm audit` still lists advisories for Next < 16. The app avoids the affected features: the `next/image` optimizer (`images.unoptimized`), rewrites, i18n, server actions and the Edge runtime for app code. Upgrading to Next 15/16 is the first roadmap item.
- **MinIO image:** upstream MinIO stopped publishing container images in 2025, and `minio/minio` and `minio/mc` no longer exist on Docker Hub. `docker-compose.yml` therefore uses `chainguard/minio`, a maintained build of the same server, and creates the bucket with the official `amazon/aws-cli` image.
- **sharp 0.35 and archiver 8**, rather than older majors, for the libvips and other security fixes. archiver 8 is ESM-only and its dependency `readdir-glob` has an `exports` map that webpack rejects. Because of that, archiver runs as a server external and has a small local type declaration in `src/types/archiver.d.ts`.
- **zod 4**, which fixes a memory-exhaustion advisory in zod 3.
- **PINs** are stored in plain text so the studio can see and resend them. They are gallery passcodes, not account passwords.
- **Prints are off for now** (`FEATURES.prints = false`). With prints off, paid orders are complete as soon as they are paid, so **Mark fulfilled** only appears on orders that contain print items. When prints are on, buying a print of a photo also unlocks that photo's full-resolution download on the order page.
- **Purchased photos can't be deleted on their own,** so buyers keep their downloads. Deleting the whole gallery deletes its orders too, as the brief's cascade rule requires.
- **Photo order:** the uploader sorts each batch by filename and reserves a block of positions (`Gallery.photoSeq`). Photos keep that order even though three upload in parallel.
- **Studio owners** see clean, unwatermarked images and can open their own unpublished or PIN-protected galleries. A banner marks it as a preview.
- **The test checkout** is on whenever `STRIPE_SECRET_KEY` is empty in development. In production it is off unless `ALLOW_MOCK_CHECKOUT=true`.
- **Watermark font:** the watermark is drawn by librsvg using the system fonts (Inter, DejaVu Sans, then generic sans-serif). Production containers need at least one of these installed. On Debian, `fonts-dejavu-core` is enough.
- **Expiry dates** are stored as the end of the chosen day, UTC.

## Roadmap (out of scope for the MVP)

- Upgrade to Next.js 15/16.
- Direct-to-S3 presigned uploads, with derivative processing in a background worker.
- CDN delivery and precomputed watermarked derivatives, with cache invalidation on settings change.
- Turn the print store back on (`FEATURES.prints`), then add print-lab API integration for automatic fulfilment.
- Custom domains and per-studio branding (logo, colours, fonts).
- Email notifications: share links, selections received, order receipts.
- Team seats and roles.
- Subscription billing for studios.
- Razorpay support.
- Face grouping / "find my photos".
- Video.
- Smaller items:
  - Drag-to-reorder photos.
  - Shared rate limiting (Redis) for multi-instance deployments.
  - Email verification and password reset.
