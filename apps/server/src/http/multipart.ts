import type { FastifyRequest } from "fastify";
import { invalid, tooLarge } from "./errors";

export interface Upload {
  data: Buffer;
  filename: string;
}

export interface MultipartBody {
  fields: Record<string, string>;
  files: Record<string, Upload>;
}

/**
 * Reads a multipart form into memory. `fileLimits` names the file fields accepted and the
 * largest size of each; other files are refused.
 */
export async function readMultipart(
  request: FastifyRequest,
  fileLimits: Record<string, { maxBytes: number; tooLarge: string }>,
): Promise<MultipartBody> {
  if (!request.isMultipart()) throw invalid("Send the form as multipart/form-data.");
  const body: MultipartBody = { fields: {}, files: {} };
  for await (const part of request.parts()) {
    if (part.type === "field") {
      if (typeof part.value === "string") body.fields[part.fieldname] = part.value;
      continue;
    }
    const limit = fileLimits[part.fieldname];
    if (!limit) {
      part.file.resume();
      throw invalid(`Unexpected file "${part.fieldname}".`);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of part.file) {
      size += (chunk as Buffer).length;
      if (size > limit.maxBytes) {
        part.file.resume();
        throw tooLarge(part.fieldname, limit.tooLarge);
      }
      chunks.push(chunk as Buffer);
    }
    if (size > 0)
      body.files[part.fieldname] = { data: Buffer.concat(chunks), filename: part.filename };
  }
  return body;
}
