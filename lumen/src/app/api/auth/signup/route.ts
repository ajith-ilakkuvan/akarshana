import bcrypt from "bcryptjs";
import { setSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { randomSlugPart, slugify } from "@/lib/ids";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { signupSchema } from "@/lib/validation";

export const POST = handle(async (req: Request) => {
  if (!rateLimit(`signup:${clientIp(req)}`, 10, 60 * 60 * 1000).ok) {
    throw new HttpError(429, "Too many sign-ups from this network. Try again later.");
  }
  const input = await parseJson(req, signupSchema);
  const existing = await db.studio.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw new HttpError(409, "An account with that email already exists. Try signing in.");

  const studio = await db.studio.create({
    data: {
      email: input.email,
      name: input.name,
      slug: `${slugify(input.name)}-${randomSlugPart(4)}`,
      passwordHash: await bcrypt.hash(input.password, 12),
      watermarkText: `© ${input.name}`,
    },
  });
  await setSession(studio.id);
  return json({ ok: true });
});
