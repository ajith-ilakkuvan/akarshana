// archiver 8 ships without type definitions; this covers the part Lumen uses.
declare module "archiver" {
  import { Transform } from "stream";
  export interface EntryData {
    name: string;
    date?: Date | string;
  }
  export class ZipArchive extends Transform {
    constructor(options?: { zlib?: { level?: number }; store?: boolean });
    append(source: NodeJS.ReadableStream | Buffer | string, data: EntryData): this;
    finalize(): Promise<void>;
    abort(): this;
    pointer(): number;
  }
}
