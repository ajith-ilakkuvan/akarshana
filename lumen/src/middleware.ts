import { NextResponse, type NextRequest } from "next/server";

const VISITOR_COOKIE = "lumen_vid";
const VALID = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * Clients have no accounts: a random visitor id cookie identifies their
 * favorites. Issue one on gallery pages and gallery APIs when missing, and
 * expose it to the same request so the first page render already has it.
 */
export function middleware(req: NextRequest) {
  const existing = req.cookies.get(VISITOR_COOKIE)?.value;
  if (existing && VALID.test(existing)) return NextResponse.next();

  const id = crypto.randomUUID().replace(/-/g, "");
  const headers = new Headers(req.headers);
  const cookieHeader = headers.get("cookie");
  headers.set("cookie", `${cookieHeader ? cookieHeader + "; " : ""}${VISITOR_COOKIE}=${id}`);

  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(VISITOR_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}

export const config = {
  matcher: ["/g/:path*", "/api/g/:path*", "/me/:path*", "/api/me/:path*"],
};
