import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE } from "./config";
import { db } from "./db";
import { isProduction, sessionSecret } from "./env";
import { HttpError } from "./http";

const SESSION_DAYS = 30;

export async function createSessionToken(studioId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(studioId)
    .setAudience("studio-session")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(sessionSecret());
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProduction,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

export async function setSession(studioId: string) {
  cookies().set(COOKIE.session, await createSessionToken(studioId), sessionCookieOptions());
}

export function clearSession() {
  cookies().set(COOKIE.session, "", { ...sessionCookieOptions(), maxAge: 0 });
}

/** Returns the signed-in studio id, or null. Never throws on a bad cookie. */
export async function getStudioId(): Promise<string | null> {
  const token = cookies().get(COOKIE.session)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { audience: "studio-session" });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function getStudio() {
  const id = await getStudioId();
  if (!id) return null;
  return db.studio.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, slug: true, watermarkText: true },
  });
}

/** For pages: redirect to /login when signed out. */
export async function requireStudioPage() {
  const studio = await getStudio();
  if (!studio) redirect("/login");
  return studio;
}

/** For API routes: 401 when signed out. */
export async function requireStudioApi(): Promise<string> {
  const id = await getStudioId();
  if (!id) throw new HttpError(401, "Please sign in.");
  const exists = await db.studio.findUnique({ where: { id }, select: { id: true } });
  if (!exists) throw new HttpError(401, "Please sign in.");
  return id;
}
