import bcrypt from "bcryptjs";
import { setSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, handle, json, parseJson } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { loginSchema } from "@/lib/validation";

// Compared against when the email is unknown, so timing doesn't reveal accounts.
const DUMMY_HASH = bcrypt.hashSync("lumen-timing-equaliser", 12);

export const POST = handle(async (req: Request) => {
  const input = await parseJson(req, loginSchema);
  const ip = clientIp(req);
  const byIp = rateLimit(`login:ip:${ip}`, 20, 15 * 60 * 1000);
  const byEmail = rateLimit(`login:email:${input.email}`, 8, 15 * 60 * 1000);
  if (!byIp.ok || !byEmail.ok) {
    throw new HttpError(429, "Too many attempts. Wait a few minutes and try again.");
  }
  const studio = await db.studio.findUnique({ where: { email: input.email } });
  const ok = await bcrypt.compare(input.password, studio?.passwordHash ?? DUMMY_HASH);
  if (!studio || !ok) throw new HttpError(401, "Email or password is incorrect.");
  await setSession(studio.id);
  return json({ ok: true });
});
