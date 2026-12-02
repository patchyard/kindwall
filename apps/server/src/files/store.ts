import { createReadStream } from "node:fs";
import { mkdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { fileBlobs, type Db } from "@kindwall/database";
import { eq, inArray, sql } from "drizzle-orm";
import { token } from "../lib/crypto";
import type { Settings } from "../settings";

/** Inclusive byte positions, as in an HTTP Range header. */
export interface ByteRange {
  start: number;
  end: number;
}

/**
 * Where photos, logos and videos live. Keys look like `spaces/<id>/logo-<random>.png`; every
 * read goes through the server, after it has checked the request may see the file.
 */
export interface FileStore {
  readonly driver: "local" | "s3" | "postgres" | "memory";
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  /** Size in bytes, or null when there's no such file. */
  size(key: string): Promise<number | null>;
  read(key: string, range?: ByteRange): Promise<Readable>;
  remove(keys: string[]): Promise<void>;
  /** Throws when the store can't be used (wrong credentials, read-only disk, …). */
  check(): Promise<void>;
}

export function openFileStore(settings: Settings, db: Db): FileStore {
  switch (settings.STORAGE_DRIVER) {
    case "s3":
      return new S3Store(settings);
    case "postgres":
      return new PostgresStore(db);
    default:
      return new DiskStore(settings.storageDir);
  }
}

const KEY = /^[a-z0-9][a-z0-9_.-]*(\/[a-z0-9][a-z0-9_.-]*)*$/i;

function checkKey(key: string): string {
  if (!KEY.test(key) || key.includes("..")) throw new Error(`Refusing file key ${key}`);
  return key;
}

export class DiskStore implements FileStore {
  readonly driver = "local";

  constructor(private readonly root: string) {}

  private file(key: string) {
    return path.join(this.root, checkKey(key));
  }

  async put(key: string, data: Buffer) {
    const target = this.file(key);
    await mkdir(path.dirname(target), { recursive: true });
    const partial = `${target}.${token(6)}.part`;
    await writeFile(partial, data);
    await rename(partial, target);
  }

  async size(key: string) {
    try {
      return (await stat(this.file(key))).size;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async read(key: string, range?: ByteRange) {
    return createReadStream(this.file(key), range ? { start: range.start, end: range.end } : {});
  }

  async remove(keys: string[]) {
    for (const key of keys) {
      try {
        await unlink(this.file(key));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
  }

  async check() {
    await mkdir(this.root, { recursive: true });
    const probe = path.join(this.root, `.write-check-${token(6)}`);
    await writeFile(probe, "ok");
    await unlink(probe);
  }
}

export class MemoryStore implements FileStore {
  readonly driver = "memory";
  readonly files = new Map<string, { data: Buffer; contentType: string }>();

  async put(key: string, data: Buffer, contentType: string) {
    this.files.set(checkKey(key), { data, contentType });
  }

  async size(key: string) {
    return this.files.get(key)?.data.length ?? null;
  }

  async read(key: string, range?: ByteRange) {
    const file = this.files.get(key);
    if (!file) throw new Error(`No file ${key}`);
    return Readable.from([range ? file.data.subarray(range.start, range.end + 1) : file.data]);
  }

  async remove(keys: string[]) {
    for (const key of keys) this.files.delete(key);
  }

  async check() {}
}

/** Keeps files in the database, for hosts whose disk is wiped on restart. */
export class PostgresStore implements FileStore {
  readonly driver = "postgres";

  constructor(private readonly db: Db) {}

  async put(key: string, data: Buffer, contentType: string) {
    await this.db
      .insert(fileBlobs)
      .values({ key: checkKey(key), data, contentType })
      .onConflictDoUpdate({ target: fileBlobs.key, set: { data, contentType } });
  }

  async size(key: string) {
    const [row] = await this.db
      .select({ size: sql<number>`octet_length(${fileBlobs.data})` })
      .from(fileBlobs)
      .where(eq(fileBlobs.key, key));
    return row ? Number(row.size) : null;
  }

  async read(key: string, range?: ByteRange) {
    // Only the requested part leaves the database, so seeking in a video stays cheap.
    const part = range
      ? sql<Buffer>`substring(${fileBlobs.data} from ${range.start + 1} for ${range.end - range.start + 1})`
      : sql<Buffer>`${fileBlobs.data}`;
    const [row] = await this.db
      .select({ data: part.mapWith((value: Buffer) => value) })
      .from(fileBlobs)
      .where(eq(fileBlobs.key, key));
    if (!row) throw new Error(`No file ${key}`);
    return Readable.from([row.data]);
  }

  async remove(keys: string[]) {
    if (keys.length) await this.db.delete(fileBlobs).where(inArray(fileBlobs.key, keys));
  }

  async check() {
    await this.db.execute(sql`select 1 from ${fileBlobs} limit 1`);
  }
}

/** Any S3-compatible store: AWS S3, Cloudflare R2, Backblaze B2, Garage, MinIO, … */
export class S3Store implements FileStore {
  readonly driver = "s3";
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(settings: Settings) {
    this.bucket = settings.S3_BUCKET!;
    this.client = new S3Client({
      region: settings.S3_REGION,
      endpoint: settings.S3_ENDPOINT,
      forcePathStyle: settings.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: settings.S3_ACCESS_KEY_ID!,
        secretAccessKey: settings.S3_SECRET_ACCESS_KEY!,
      },
    });
  }

  async put(key: string, data: Buffer, contentType: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: checkKey(key),
        Body: data,
        ContentType: contentType,
      }),
    );
  }

  async size(key: string) {
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return head.ContentLength ?? null;
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata;
      if (status?.httpStatusCode === 404) return null;
      throw error;
    }
  }

  async read(key: string, range?: ByteRange) {
    const object = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Range: range ? `bytes=${range.start}-${range.end}` : undefined,
      }),
    );
    if (!(object.Body instanceof Readable)) throw new Error(`Unexpected body for ${key}`);
    return object.Body;
  }

  async remove(keys: string[]) {
    for (let i = 0; i < keys.length; i += 1000) {
      await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
        }),
      );
    }
  }

  async check() {
    await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
  }
}
