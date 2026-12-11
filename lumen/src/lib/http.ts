import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function errorJson(status: number, error: string, headers?: Record<string, string>) {
  return NextResponse.json({ error }, { status, headers });
}

/** Wraps a route handler so thrown HttpErrors / ZodErrors become JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return errorJson(e.status, e.message);
      if (e instanceof ZodError) {
        const first = e.issues[0];
        const where = first?.path.length ? `${first.path.join(".")}: ` : "";
        return errorJson(400, `${where}${first?.message ?? "Invalid input"}`);
      }
      console.error(e);
      return errorJson(500, "Something went wrong. Please try again.");
    }
  };
}

export async function parseJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Expected a JSON body");
  }
  return schema.parse(body);
}

/** Make an uploaded filename safe to store and display. */
export function cleanFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "photo";
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>|:*?]/g, "").trim().slice(0, 180);
  return cleaned || "photo";
}

/** Content-Disposition header with an ASCII fallback plus RFC 5987 UTF-8 name. */
export function contentDisposition(filename: string, type: "attachment" | "inline" = "attachment"): string {
  const safe = cleanFilename(filename);
  const ascii = safe.replace(/[^\x20-\x7e]/g, "_").replace(/[\\"%;]/g, "_");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}

/** Replace a filename's extension, e.g. for derived JPEG downloads. */
export function withExtension(filename: string, ext: string): string {
  const i = filename.lastIndexOf(".");
  return (i > 0 ? filename.slice(0, i) : filename) + ext;
}
