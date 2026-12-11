import { createReadStream } from "fs";
import { mkdir, readFile, rm, writeFile, stat } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { env } from "./env";

/**
 * Object storage behind one small interface. Keys look like
 *   galleries/<galleryId>/<photoId>/original
 *   galleries/<galleryId>/<photoId>/preview.jpg
 *   galleries/<galleryId>/<photoId>/thumb.jpg
 * Nothing in storage is ever public: every read goes through an access-checked route.
 */
export interface Storage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  stream(key: string): Promise<Readable>;
  deletePrefix(prefix: string): Promise<void>;
}

export const keys = {
  galleryPrefix: (galleryId: string) => `galleries/${galleryId}/`,
  photoPrefix: (galleryId: string, photoId: string) => `galleries/${galleryId}/${photoId}/`,
  original: (galleryId: string, photoId: string) => `galleries/${galleryId}/${photoId}/original`,
  preview: (galleryId: string, photoId: string) => `galleries/${galleryId}/${photoId}/preview.jpg`,
  thumb: (galleryId: string, photoId: string) => `galleries/${galleryId}/${photoId}/thumb.jpg`,
};

class LocalStorage implements Storage {
  private root: string;
  constructor(dir: string) {
    this.root = path.resolve(process.cwd(), dir);
  }
  private file(key: string): string {
    const p = path.resolve(this.root, key);
    if (p !== this.root && !p.startsWith(this.root + path.sep)) throw new Error("Invalid storage key");
    return p;
  }
  async put(key: string, body: Buffer) {
    const p = this.file(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
  }
  async get(key: string) {
    return readFile(this.file(key));
  }
  async stream(key: string) {
    const p = this.file(key);
    await stat(p); // throw early if missing
    return createReadStream(p);
  }
  async deletePrefix(prefix: string) {
    await rm(this.file(prefix), { recursive: true, force: true });
  }
}

class S3Storage implements Storage {
  private client: S3Client;
  private bucket: string;
  constructor() {
    const bucket = env("S3_BUCKET");
    if (!bucket) throw new Error("S3_BUCKET is not set (or use STORAGE_DRIVER=local).");
    this.bucket = bucket;
    const accessKeyId = env("S3_ACCESS_KEY_ID");
    const secretAccessKey = env("S3_SECRET_ACCESS_KEY");
    this.client = new S3Client({
      region: env("S3_REGION") ?? "us-east-1",
      endpoint: env("S3_ENDPOINT"),
      forcePathStyle: env("S3_FORCE_PATH_STYLE") === "true",
      credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
    });
  }
  async put(key: string, body: Buffer, contentType: string) {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }
  async stream(key: string) {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!res.Body) throw new Error(`Empty object: ${key}`);
    return res.Body as Readable;
  }
  async get(key: string) {
    const s = await this.stream(key);
    const chunks: Buffer[] = [];
    for await (const c of s) chunks.push(Buffer.from(c as Uint8Array));
    return Buffer.concat(chunks);
  }
  async deletePrefix(prefix: string) {
    let token: string | undefined;
    do {
      const list = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, ContinuationToken: token }),
      );
      const objects = (list.Contents ?? []).flatMap((o) => (o.Key ? [{ Key: o.Key }] : []));
      if (objects.length) {
        await this.client.send(
          new DeleteObjectsCommand({ Bucket: this.bucket, Delete: { Objects: objects, Quiet: true } }),
        );
      }
      token = list.IsTruncated ? list.NextContinuationToken : undefined;
    } while (token);
  }
}

const g = globalThis as unknown as { lumenStorage?: Storage };

export function storage(): Storage {
  if (!g.lumenStorage) {
    const driver = (env("STORAGE_DRIVER") ?? "s3").toLowerCase();
    g.lumenStorage = driver === "local" ? new LocalStorage(env("STORAGE_LOCAL_DIR") ?? "./storage") : new S3Storage();
  }
  return g.lumenStorage;
}
