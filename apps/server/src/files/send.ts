import type { FastifyReply, FastifyRequest } from "fastify";
import { notFound } from "../http/errors";
import type { ByteRange, FileStore } from "./store";

/**
 * Parses a single `Range: bytes=…` header. Returns null for no range (send everything) and
 * "unsatisfiable" for a range outside the file.
 */
export function parseRange(
  header: string | undefined,
  size: number,
): ByteRange | "unsatisfiable" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return null;
  let start: number;
  let end: number;
  if (!match[1]) {
    // bytes=-500: the last 500 bytes.
    const suffix = Number(match[2]);
    if (suffix === 0) return "unsatisfiable";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  }
  if (start >= size || start > end) return "unsatisfiable";
  return { start, end };
}

/**
 * Streams a stored file. Public files (approved testimonials' media, logos) may be loaded by
 * any site; private ones are for signed-in members only. Either way the browser is told to
 * treat the bytes as nothing but the stated media type.
 */
export async function sendFile(
  request: FastifyRequest,
  reply: FastifyReply,
  files: FileStore,
  file: { key: string | null; mimeType: string | null },
  access: "public" | "private",
) {
  if (!file.key || !file.mimeType) throw notFound("That file");
  const size = await files.size(file.key);
  if (size === null) throw notFound("That file");

  reply
    .header("Content-Type", file.mimeType)
    .header("Accept-Ranges", "bytes")
    .header("X-Content-Type-Options", "nosniff")
    .header("Content-Security-Policy", "default-src 'none'; sandbox")
    .header(
      "Cache-Control",
      // Keys change whenever a file is replaced, so public copies can be cached for long.
      access === "public" ? "public, max-age=86400" : "private, max-age=300",
    );
  if (access === "public") {
    reply
      .header("Access-Control-Allow-Origin", "*")
      .header("Cross-Origin-Resource-Policy", "cross-origin");
  }

  const range = parseRange(request.headers.range, size);
  if (range === "unsatisfiable") {
    return reply.status(416).header("Content-Range", `bytes */${size}`).send();
  }
  if (range) {
    reply
      .status(206)
      .header("Content-Range", `bytes ${range.start}-${range.end}/${size}`)
      .header("Content-Length", range.end - range.start + 1);
    return reply.send(await files.read(file.key, range));
  }
  reply.header("Content-Length", size);
  return reply.send(await files.read(file.key));
}
