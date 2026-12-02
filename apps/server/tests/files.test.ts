import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Readable } from "node:stream";
import { afterAll, describe, expect, it } from "vitest";
import { openDatabase } from "@kindwall/database";
import { DiskStore, MemoryStore, PostgresStore, type FileStore } from "../src/files/store";
import { TEST_DATABASE_URL } from "./database-url";

async function bytes(stream: Readable) {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer));
  return Buffer.concat(chunks);
}

const database = openDatabase(TEST_DATABASE_URL, { maxConnections: 2 });
afterAll(() => database.close());

const stores: Array<[string, () => FileStore]> = [
  ["disk", () => new DiskStore(mkdtempSync(path.join(tmpdir(), "kindwall-files-")))],
  ["postgres", () => new PostgresStore(database.db)],
  ["memory", () => new MemoryStore()],
];

describe.each(stores)("%s storage", (_name, open) => {
  it("stores, measures, reads ranges and removes files", async () => {
    const files = open();
    await files.check();
    const data = Buffer.from("0123456789abcdef");
    const key = `testimonials/space-1/video-${Math.random().toString(36).slice(2)}.webm`;
    await files.put(key, data, "video/webm");
    expect(await files.size(key)).toBe(16);
    expect((await bytes(await files.read(key))).toString()).toBe("0123456789abcdef");
    expect((await bytes(await files.read(key, { start: 10, end: 15 }))).toString()).toBe("abcdef");
    await files.put(key, Buffer.from("replaced"), "video/webm");
    expect(await files.size(key)).toBe(8);
    await files.remove([key, "never/existed.png"]);
    expect(await files.size(key)).toBeNull();
  });

  it("refuses keys that could escape their folder", async () => {
    const files = open();
    await expect(files.put("../outside.png", Buffer.from("x"), "image/png")).rejects.toThrow(
      /Refusing/,
    );
    await expect(files.put("/absolute.png", Buffer.from("x"), "image/png")).rejects.toThrow(
      /Refusing/,
    );
  });
});
