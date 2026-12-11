/**
 * Seeds a demo studio (demo@lumen.test / demo1234) with print products and two
 * galleries of generated sample photos, processed by the real image pipeline.
 * Safe to re-run: the demo studio and its stored files are recreated.
 */
import { existsSync } from "fs";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";

if (existsSync(".env")) process.loadEnvFile(".env");

const db = new PrismaClient();

const EMAIL = "demo@lumen.test";
const PASSWORD = "demo1234";

type Palette = { sky: [string, string]; sun: string; hills: [string, string, string] };

const PALETTES: Palette[] = [
  { sky: ["#f6d5b8", "#e9a17a"], sun: "#fff3e0", hills: ["#b9785c", "#8a4f3c", "#4f2c22"] },
  { sky: ["#cfe0ea", "#8fb3c9"], sun: "#ffffff", hills: ["#7d9aa8", "#56707e", "#2f434e"] },
  { sky: ["#f3e6c8", "#d9b77c"], sun: "#fffaf0", hills: ["#a69062", "#7b6a45", "#463b25"] },
  { sky: ["#e9d6e3", "#b993b0"], sun: "#fff6fb", hills: ["#8d6a86", "#654a60", "#3a2938"] },
  { sky: ["#dfe8d8", "#a7bf9b"], sun: "#fbfff5", hills: ["#7f9a72", "#58704f", "#2f3f2a"] },
  { sky: ["#1f2a44", "#4b4f7a"], sun: "#f5e6c4", hills: ["#2a2f4a", "#1c2035", "#0f1220"] },
  { sky: ["#fbe3d2", "#f0b49a"], sun: "#fffdf8", hills: ["#d08f78", "#a26554", "#5e3830"] },
];

function landscapeSvg(w: number, h: number, p: Palette, seed: number): string {
  const rnd = mulberry32(seed);
  const hill = (base: number, amp: number) => {
    const pts: string[] = [`M0 ${h}`];
    const steps = 7;
    for (let i = 0; i <= steps; i++) {
      const x = (w / steps) * i;
      const y = h * base - amp * h * (0.5 + 0.5 * Math.sin(i * 1.3 + rnd() * 3));
      pts.push(`${i === 0 ? "L" : "S"}${x - w / steps / 2} ${y} ${x} ${y}`);
    }
    pts.push(`L${w} ${h} Z`);
    return pts.join(" ");
  };
  const sunX = w * (0.25 + rnd() * 0.5);
  const sunY = h * (0.25 + rnd() * 0.2);
  const sunR = Math.min(w, h) * (0.07 + rnd() * 0.05);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.sky[0]}"/><stop offset="1" stop-color="${p.sky[1]}"/>
    </linearGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="${p.sun}" stop-opacity="0.9"/><stop offset="1" stop-color="${p.sun}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#sky)"/>
  <circle cx="${sunX}" cy="${sunY}" r="${sunR * 4}" fill="url(#glow)"/>
  <circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="${p.sun}"/>
  <path d="${hill(0.72, 0.16)}" fill="${p.hills[0]}"/>
  <path d="${hill(0.84, 0.14)}" fill="${p.hills[1]}"/>
  <path d="${hill(0.95, 0.1)}" fill="${p.hills[2]}"/>
</svg>`;
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function sampleJpeg(i: number): Promise<{ buf: Buffer; w: number; h: number }> {
  const shapes: [number, number][] = [
    [2400, 1600],
    [1600, 2400],
    [2400, 1600],
    [2400, 1350],
    [1800, 2400],
    [2400, 2400],
  ];
  const [w, h] = shapes[i % shapes.length]!;
  const svg = landscapeSvg(w, h, PALETTES[i % PALETTES.length]!, 1000 + i * 7);
  const buf = await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
  return { buf, w, h };
}

async function main() {
  // Imported after .env is loaded so storage picks up STORAGE_DRIVER etc.
  const { processUpload, storePhoto } = await import("../src/lib/images");
  const { keys, storage } = await import("../src/lib/storage");

  const existing = await db.studio.findUnique({ where: { email: EMAIL }, include: { galleries: { select: { id: true } } } });
  if (existing) {
    for (const g of existing.galleries) await storage().deletePrefix(keys.galleryPrefix(g.id));
    // Orders first: their items guard purchased photos (see the gallery DELETE route).
    await db.$transaction([
      db.order.deleteMany({ where: { gallery: { studioId: existing.id } } }),
      db.studio.delete({ where: { id: existing.id } }),
    ]);
    console.log("Removed previous demo studio");
  }

  const studio = await db.studio.create({
    data: {
      email: EMAIL,
      passwordHash: await bcrypt.hash(PASSWORD, 12),
      name: "Northlight Studio",
      slug: "northlight-demo",
      watermarkText: "© Northlight Studio",
      products: {
        create: [
          { name: '5×7" print', priceCents: 1200 },
          { name: '8×10" fine art print', priceCents: 2500 },
          { name: '11×14" print', priceCents: 4500 },
          { name: '16×20" gallery canvas', priceCents: 14900 },
        ],
      },
    },
  });

  const galleries = [
    {
      title: "Aria & Dev — Wedding",
      slug: "aria-dev-wedding-demo",
      clientName: "Aria Shah",
      clientEmail: "aria@example.com",
      pin: "1234",
      downloadPolicy: "PAID" as const,
      downloadPrice: 800,
      watermark: true,
      count: 14,
    },
    {
      title: "Hollis Family — Autumn Session",
      slug: "hollis-family-demo",
      clientName: "The Hollis family",
      clientEmail: "hollis@example.com",
      pin: null,
      downloadPolicy: "WEB" as const,
      downloadPrice: 0,
      watermark: false,
      count: 8,
    },
  ];

  let n = 0;
  for (const def of galleries) {
    const { count, ...data } = def;
    const gallery = await db.gallery.create({
      data: {
        ...data,
        studioId: studio.id,
        published: true,
        expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      },
    });
    for (let i = 0; i < count; i++) {
      const { buf } = await sampleJpeg(n++);
      const processed = await processUpload(buf);
      const photo = await db.photo.create({
        data: {
          galleryId: gallery.id,
          filename: `${data.slug.split("-")[0]!.toUpperCase()}_${String(i + 1).padStart(4, "0")}.jpg`,
          mime: processed.mime,
          width: processed.width,
          height: processed.height,
          sizeBytes: buf.length,
          position: i,
        },
      });
      await storePhoto(gallery.id, photo.id, buf, processed);
      if (i === 0) await db.gallery.update({ where: { id: gallery.id }, data: { coverPhotoId: photo.id } });
    }
    await db.gallery.update({ where: { id: gallery.id }, data: { photoSeq: count } });
    console.log(`Created gallery "${def.title}" with ${count} photos → /g/${gallery.slug}${def.pin ? ` (PIN ${def.pin})` : ""}`);
  }

  console.log(`\nDemo studio ready: ${EMAIL} / ${PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
