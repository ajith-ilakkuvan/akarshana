import { cookies } from "next/headers";
import { COOKIE } from "./config";
import { HttpError } from "./http";

const VALID = /^[A-Za-z0-9_-]{16,64}$/;

export function getVisitorId(): string | null {
  const v = cookies().get(COOKIE.visitor)?.value;
  return v && VALID.test(v) ? v : null;
}

export function requireVisitorId(): string {
  const v = getVisitorId();
  if (!v) throw new HttpError(400, "Your browser blocked cookies. Enable cookies to use favorites.");
  return v;
}
