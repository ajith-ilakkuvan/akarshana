import { randomBytes } from "crypto";

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

export function randomSlugPart(len = 6): string {
  const buf = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[buf[i]! % ALPHABET.length];
  return out;
}

export function slugify(input: string): string {
  return (
    input
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "gallery"
  );
}
